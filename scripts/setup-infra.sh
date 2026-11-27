#!/bin/bash
# 로컬 테스트 환경의 Docker 부분(DB, Redis, 가짜 S3)을 켜고, 준비될 때까지 기다린 뒤,
# 사진 업로드 허용 설정(CORS)을 넣는다. 몇 번 실행해도 괜찮다.
# 대상 코드(marubase, maruruuu)는 수정하지 않는다.
set -e
cd "$(dirname "$0")/.."   # 항상 maru-e2e 폴더 기준으로 실행

echo "1) DB(PostgreSQL)와 Redis 켜기"
docker compose -f marubase/docker-compose.local.yml up -d mysql redis

echo "2) LocalStack(가짜 S3) 켜기 - 4.14.0 고정 (latest는 인증 토큰이 필요함: E-01)"
if docker ps -a --format '{{.Names}}' | grep -qx maru.local.localstack; then
  docker start maru.local.localstack > /dev/null
else
  docker run -d --name maru.local.localstack -p 4566:4566 \
    -e SERVICES=s3 -e AWS_ACCESS_KEY_ID=test -e AWS_SECRET_ACCESS_KEY=test -e TZ=Asia/Seoul \
    -v "$PWD/marubase/init-s3.sh:/etc/localstack/init/ready.d/init-s3.sh" \
    localstack/localstack:4.14.0 > /dev/null
fi

echo "3) 준비될 때까지 기다리기 (서버를 먼저 켜면 DB 연결에 실패함)"
wait_for() {
  local name="$1"; shift
  for i in $(seq 1 60); do
    if "$@" > /dev/null 2>&1; then echo "   ✓ $name 준비됨"; return 0; fi
    sleep 2
  done
  echo "   ✗ $name 이(가) 2분 안에 준비되지 않았어요. Docker Desktop이 켜져 있는지 확인하세요."
  exit 1
}
wait_for "DB" docker exec maru.local.db pg_isready -U bamdoliro
wait_for "Redis" sh -c "docker exec maru.local.redis redis-cli -a bamdoliro --no-auth-warning ping | grep -q PONG"
wait_for "S3 버킷" docker exec maru.local.localstack awslocal s3api head-bucket --bucket maru-s3-test-bucket

echo "4) 사진 업로드 허용 설정(CORS) 넣기 (LocalStack은 재시작하면 이 설정을 잊어버림: E-07)"
docker exec maru.local.localstack awslocal s3api put-bucket-cors --bucket maru-s3-test-bucket \
  --cors-configuration '{"CORSRules":[{"AllowedOrigins":["http://localhost:3000","http://localhost:3001"],"AllowedMethods":["GET","PUT","POST","HEAD"],"AllowedHeaders":["*"],"ExposeHeaders":["ETag"],"MaxAgeSeconds":3000}]}'
echo "   ✓ CORS 설정됨"

echo ""
echo "완료! 이제 서버(탭 1)와 화면 2개(탭 3, 4)를 켜세요. 명령은 README에 있어요."
