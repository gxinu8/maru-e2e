# maru-e2e

마루 입학 전형 시스템을 대상으로 한 Chromium 기반 E2E 테스트 과제 저장소입니다.

- 과제 안내: [Gomdoliro-Clan/full-stack-e2e](https://github.com/Gomdoliro-Clan/full-stack-e2e)
- 진행 상태: 서버 실행 완료, 화면 실행 준비 중

## 테스트 대상

| 구분 | 저장소 | 테스트한 판(커밋) |
| --- | --- | --- |
| 서버 | [Bamdoliro/marubase](https://github.com/Bamdoliro/marubase) | `fc2e327a` (2026-10-23) |
| 화면 | [Bamdoliro/maruruuu](https://github.com/Bamdoliro/maruruuu) | `b9d60675` (2026-11-04) |

화면 저장소는 동아리 멘토에게 현재 사용 중인 저장소(v2)를 확인하고 정했습니다.

## 테스트 환경 원칙

1. 대상 저장소(marubase, maruruuu)의 파일은 수정하지 않습니다. 필요한 설정은 이 저장소의 파일로 덮어씁니다.
2. 실제 서비스에 연결하지 않습니다. 모든 주소는 `localhost`, 모든 키는 로컬 테스트용 가짜 값입니다.
3. 테스트 데이터는 Docker 안의 로컬 DB에만 넣습니다.

## 준비물

| 도구 | 버전 | 이 버전을 쓰는 이유 |
| --- | --- | --- |
| Git | 2.50.1 | |
| Docker | 29.4.0 | DB, Redis, LocalStack 실행 |
| Java | 21 (Temurin) | marubase의 `build.gradle`이 Java 21을 요구 |
| Node.js | 22.23.4 | maruruuu의 CI 설정이 Node.js 22를 사용 |
| pnpm | 9.0.0 | maruruuu의 `package.json`에 지정 |

## 설치와 실행

### 1. 대상 저장소 내려받기

```bash
git clone https://github.com/gxinu8/maru-e2e.git
cd maru-e2e
git clone https://github.com/Bamdoliro/marubase.git
git clone https://github.com/Bamdoliro/maruruuu.git
git -C marubase checkout fc2e327a
git -C maruruuu checkout b9d60675
```

대상 저장소는 이 저장소에 포함하지 않습니다(`.gitignore`).

### 2. DB와 Redis 실행

```bash
docker compose -f marubase/docker-compose.local.yml up -d mysql redis
```

`mysql`이라는 이름의 서비스는 실제로 PostgreSQL 15입니다.

### 3. LocalStack(S3) 실행

```bash
docker run -d \
  --name maru.local.localstack \
  -p 4566:4566 \
  -e SERVICES=s3 \
  -e AWS_ACCESS_KEY_ID=test \
  -e AWS_SECRET_ACCESS_KEY=test \
  -e TZ=Asia/Seoul \
  -v "$PWD/marubase/init-s3.sh:/etc/localstack/init/ready.d/init-s3.sh" \
  localstack/localstack:4.14.0
```

`docker logs maru.local.localstack`에 `make_bucket: maru-s3-test-bucket`과 `Ready.`가 보이면 준비 완료입니다.

**버전을 4.14.0으로 고정한 이유:** marubase의 설정은 `localstack/localstack:latest`를 사용하지만, 2026년 3월 23일부터 최신 이미지는 LocalStack 계정의 인증 토큰이 있어야 실행됩니다. 누구나 가입 없이 재현할 수 있도록 토큰이 필요 없는 마지막 버전으로 고정했습니다.

컴퓨터를 다시 켠 뒤에는 `docker start maru.local.db maru.local.redis maru.local.localstack`으로 다시 켭니다.

### 4. 서버 환경 변수

`backend.local.env`에 로컬 실행용 값을 정리했습니다. 모두 로컬 테스트용 가짜 값입니다.

| 설정 | 값 | 이유 |
| --- | --- | --- |
| `SPRING_CLOUD_AWS_S3_ENDPOINT` | `http://localhost:4566` | `.env.example`에 없지만 코드(`S3Config`)가 읽음. 없으면 실제 AWS로 연결 |
| `SPRING_JPA_HIBERNATE_DDL_AUTO` | `update` | 원본 설정 `validate`는 테이블이 이미 있어야 하지만, 저장소에 테이블 생성 SQL이 없음 |
| `MESSAGE_API_DOMAIN` | `http://localhost:9999` | 문자 발송 도구가 `http(s)://` 형식을 요구. 실제 문자 서비스로 요청이 나가지 않도록 존재하지 않는 로컬 주소 사용 |
| `MESSAGE_*`, `NEIS_KEY` | 가짜 값 | 문자 인증, 학교 검색 기능은 동작하지 않음 |

### 5. 서버 실행

```bash
set -a; source backend.local.env; set +a
export JAVA_HOME=$(/usr/libexec/java_home -v 21)
cd marubase
./gradlew bootRun
```

`Started MaruApplication`이 보이면 실행 완료입니다. 다른 터미널에서 확인합니다.

```bash
curl -i http://localhost:8080/notices
```

`HTTP/1.1 200`과 `{"code":"OK","message":"ok","dataList":[]}`가 나오면 정상입니다. 서버를 끌 때는 서버 터미널에서 `Control + C`를 누릅니다.

### 6. 화면 실행

작성 예정

## 자주 겪는 문제

### `pnpm --version`에서 `requires at least Node.js` 오류

컴퓨터에 pnpm이 여러 개 설치되어 있으면 다른 버전이 먼저 실행될 수 있습니다. `which -a pnpm`의 첫 줄이 fnm 경로인지 확인하고, 아니면 `rehash` 후 다시 확인합니다.

### 서버 실행 시 `Schema-validation: missing table`

빈 DB에서 `ddl-auto: validate`로 실행하면 발생합니다. `backend.local.env`의 `SPRING_JPA_HIBERNATE_DDL_AUTO=update`가 읽혔는지 `echo $SPRING_JPA_HIBERNATE_DDL_AUTO`로 확인합니다.

### 서버 실행 시 `Expected URL scheme 'http' or 'https'`

`MESSAGE_API_DOMAIN`에 `http://` 또는 `https://`가 없으면 발생합니다.
