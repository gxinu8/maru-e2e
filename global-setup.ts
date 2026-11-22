import { execSync } from 'node:child_process';

// 전체 테스트를 시작하기 전에 한 번 실행되는 준비 단계
export default async function globalSetup() {
  // 로그인 횟수 제한(같은 번호 10분에 10회) 기록을 지운다.
  // 지우지 않으면 테스트를 여러 번 돌릴 때 로그인이 거절된다.
  execSync(
    `docker exec maru.local.redis sh -c "redis-cli -a bamdoliro --no-auth-warning --scan --pattern 'rate-limit:*' | xargs -r redis-cli -a bamdoliro --no-auth-warning DEL"`,
  );
}
