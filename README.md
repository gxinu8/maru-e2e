# maru-e2e

마루(부산소프트웨어마이스터고 입학 전형 시스템)의 Chromium E2E 테스트 저장소.
마루 동아리 풀스택 지원 과제로 작성했다. 서버와 화면을 로컬에서 실행하고, Playwright로 지원자·관리자의 실제 사용 흐름을 검증한다.

## 1. 대상과 범위

| 대상 | 저장소 | 고정 커밋 |
|---|---|---|
| 서버 | [Bamdoliro/marubase](https://github.com/Bamdoliro/marubase) | `fc2e327a` |
| 화면 (지원자 `apps/user`, 관리자 `apps/admin`) | [Bamdoliro/maruruuu](https://github.com/Bamdoliro/maruruuu) | `b9d60675` |

- 도구: Playwright 1.65.1, Chromium (Desktop Chrome, Pixel 7)
- 테스트: 49개 (준비 5개 + 검증 44개)

| 파일 | 개수 | 내용 |
|---|---|---|
| `tests/data.setup.ts` | 2 | 테스트 계정 3개 생성, 입학 일정이 없으면 생성 |
| `tests/auth.setup.ts` | 3 | 지원자·관리자·제출 전용 계정의 로그인 상태 저장 |
| `tests/smoke.spec.ts` | 1 | 메인 화면 표시 |
| `tests/auth.spec.ts` | 4 | 로그인 성공·실패·Enter 제출, 느린 응답 중 중복 클릭 |
| `tests/access.spec.ts` | 5 | 비로그인·지원자 계정의 직접 URL 접근, 관리자 권한 |
| `tests/form.spec.ts` | 27 | 원서 1~6단계, 제출, 관리자 목록·상세, 임시 저장 실패, 새로고침·뒤로가기 |
| `tests/keyboard.spec.ts` | 2 | 키보드만으로 로그인, 포커스 표시 |
| `tests/responsive.spec.ts` | 2 | 너비 735px에서 내용 잘림 |
| `tests/mobile.spec.ts` | 3 | 휴대폰 결과 확인 전용 화면 |

모든 테스트는 Console 오류와 실패한 요청(4xx·5xx)을 자동으로 기록한다 (`tests/fixtures.ts`).

## 2. 원칙

- 대상 코드(`marubase`, `maruruuu`)는 수정하지 않는다.
- 실제 서비스에 연결하지 않는다. 모든 주소는 `localhost`, 키는 가짜 값이다. 문자 발송 주소는 `http://localhost:9999`(존재하지 않는 주소)이고, 카카오 주소 검색은 테스트에서 가짜 스크립트로 대체한다.
- 테스트 데이터는 로컬 Docker(PostgreSQL, Redis, LocalStack)에만 만든다.
- 로그인 토큰이 담긴 `.auth/`는 커밋하지 않는다 (`.gitignore`).

## 3. 요구 사항

macOS에서 아래 버전으로 확인했다.

| 도구 | 버전 | 확인 명령 |
|---|---|---|
| Docker Desktop | Docker 29.4.0 | `docker --version` |
| Java | 21 | `/usr/libexec/java_home -v 21` |
| Node.js | 22.23.4 | `node --version` |
| pnpm | 9.0.0 (maruruuu가 요구) | `pnpm --version` |

## 4. 설치

```bash
git clone https://github.com/gxinu8/maru-e2e.git
cd maru-e2e

git clone https://github.com/Bamdoliro/marubase.git
git clone https://github.com/Bamdoliro/maruruuu.git
(cd marubase && git checkout fc2e327a)
(cd maruruuu && git checkout b9d60675)

(cd maruruuu && pnpm install)
npm install
npx playwright install chromium
```

서버 설정은 `backend.local.env`에 있다. 모두 로컬용 가짜 값이다.

| 설정 | 값 | 이유 |
|---|---|---|
| `DB_*`, `REDIS_*` | `localhost`, `bamdoliro` | marubase의 `docker-compose.local.yml`과 동일 |
| `SPRING_CLOUD_AWS_S3_ENDPOINT` | `http://localhost:4566` | S3 대신 LocalStack 사용 |
| `MESSAGE_API_DOMAIN` | `http://localhost:9999` | 문자가 실제로 발송되지 않도록 |
| `NEIS_KEY` | `dummy-neis-key` | 학교 검색은 로컬에서 동작하지 않음 (9절) |
| `SPRING_JPA_HIBERNATE_DDL_AUTO` | `update` | 빈 DB에 표 자동 생성 (로컬 전용) |

## 5. 실행

서버와 화면 2개는 각각 별도 터미널에서 실행한 채로 둔다. DB가 준비되기 전에 서버를 켜면 연결에 실패하므로 아래 순서를 지킨다.

1. Docker Desktop을 실행한다.
2. DB·Redis·LocalStack 실행. 준비될 때까지 기다린 뒤 LocalStack에 CORS를 설정한다.
   ```bash
   cd ~/maru-e2e
   ./scripts/setup-infra.sh
   ```
3. 서버 실행. `Started MaruApplication`이 출력되면 준비 완료.
   ```bash
   cd ~/maru-e2e && mkdir -p logs && set -a && source backend.local.env && set +a && export JAVA_HOME=$(/usr/libexec/java_home -v 21) && cd marubase && ./gradlew bootRun 2>&1 | tee ../logs/bootrun.log
   ```
4. 지원자 화면 실행 (`http://localhost:3000`).
   ```bash
   cd ~/maru-e2e/maruruuu/apps/user && NEXT_PUBLIC_BASE_URL=http://localhost:8080 pnpm dev
   ```
5. 관리자 화면 실행 (`http://localhost:3001`).
   ```bash
   cd ~/maru-e2e/maruruuu/apps/admin && NEXT_PUBLIC_BASE_URL=http://localhost:8080 pnpm dev -p 3001
   ```
6. 테스트 실행. 약 2분 소요, `49 passed`가 정상.
   ```bash
   cd ~/maru-e2e
   npx playwright test
   ```

종료할 때는 서버와 화면 터미널에서 `Ctrl + C`를 누른다. 터미널만 닫으면 프로세스가 남아 다음 실행 때 포트 충돌이 날 수 있다.

## 6. 테스트 데이터와 초기화

### 테스트 계정

`tests/data.setup.ts`가 자동으로 만든다.

| 회원 번호 | 전화번호 | 비밀번호 | 역할 | 용도 |
|---|---|---|---|---|
| 1 | 01000000002 | Test1234! | 지원자 | 로그인, 원서 1~6단계 (제출하지 않음) |
| 2 | 01000000099 | Admin1234! | 관리자 | 관리자 화면 |
| 3 | 01000000004 | Test1234! | 지원자 | 원서 제출, 관리자 확인, 키보드·모바일 |

- 서버가 전화번호와 이름을 암호화해 저장하므로 DB에서는 회원 번호로 계정을 구분한다. 그래서 위 순서로 만들어야 한다. 계정이 0개면 생성하고, 3개면 건너뛰고, 그 외에는 실행을 멈춘다.
- 문자 인증은 보낼 수 없으므로 Redis에 인증 완료 기록을 넣은 뒤 가입 API를 호출한다.
- 입학 일정(원서 접수 2026-11-01 ~ 2026-12-31)도 없을 때만 만든다. 관리자 화면으로는 첫 일정을 만들 수 없어서(F-06) 관리자로 로그인한 브라우저에서 일정 생성 API를 직접 호출한다.

### 자동 초기화

| 데이터 | 위치 | 초기화 시점 |
|---|---|---|
| 로그인 횟수 제한 기록 (`rate-limit:*`) | Redis | 실행 시작 시 (`global-setup.ts`) |
| 임시 저장 원서 (`formDraft:<전화번호>`) | Redis | 원서 테스트 시작 시 |
| 제출된 원서 (회원 3번만) | PostgreSQL | 제출·관리자 테스트 시작 시 (`resetSubmission`) |
| CORS 설정 | LocalStack | `setup-infra.sh` 실행 시 |

반복 실행이나 파일 단독 실행에서도 같은 결과가 나온다. 실행 기록은 `evidence/runs/`에 있다.

### 전체 초기화

로컬 테스트 데이터가 모두 지워진다. 서버를 먼저 종료한 뒤 실행한다.

```bash
docker compose -f marubase/docker-compose.local.yml down -v
docker rm -f maru.local.localstack
```

이후 5절 2단계부터 다시 실행하면 계정과 일정이 다시 만들어진다.

## 7. 결과 확인

| 항목 | 방법 |
|---|---|
| 전체 결과 | `npx playwright show-report` |
| 테스트별 Console 오류·실패한 요청 | `node scripts/summarize.mjs` |
| 실패한 테스트의 스크린샷·영상·trace | `test-results/`, `npx playwright show-trace test-results/…/trace.zip` |
| 발견한 문제의 증거 | `evidence/` |

### 알려진 결함 테스트 (`test.fail`)

아래 7개는 대상 코드의 결함 때문에 실패하는 것이 정상이다. 실행 목록에는 ✘로 표시되지만 결과는 통과로 집계된다. 결함이 고쳐지면 "실패 예상이었으나 통과"로 보고된다.

| 번호 | 내용 |
|---|---|
| F-03 | 너비 735px에서 메인 화면 오른쪽이 잘림 |
| F-07 | 지원자 계정으로 관리자 주소에 접근하면 관리자 메뉴가 표시됨 |
| F-13 | 전형 선택지에 label이 없음 |
| F-19 | 임시 저장이 500으로 실패해도 알림 없이 다음 단계로 이동 |
| F-20 | 느린 로그인 중 두 번 클릭하면 요청이 두 번 전송됨 |
| F-21 | 키보드로 버튼에 이동해도 포커스 표시가 없음 |
| F-22 | 발표 기간이 아니면 모바일 메인의 발표 정보가 빈칸 |

전체 문제 목록(F-01~F-24)과 재현 절차는 별도로 제출한 결과 보고서와 문제 기록에 있다.

## 8. 문제 해결

| 증상 | 원인 | 해결 |
|---|---|---|
| `Cannot connect to the Docker daemon` | Docker Desktop이 꺼져 있음 | Docker Desktop 실행 후 재시도 |
| 서버 로그에 `Connection to localhost:5432 refused` | DB보다 서버를 먼저 실행 | `./scripts/setup-infra.sh` 실행 후 서버 재시작 |
| 서버 로그에 `Schema-validation: missing table` | 빈 DB에 표가 없음 | `backend.local.env`의 `SPRING_JPA_HIBERNATE_DDL_AUTO=update` 확인 |
| 서버 로그에 `Expected URL scheme 'http' or 'https'` | 문자 주소에 `http://`가 없음 | `MESSAGE_API_DOMAIN=http://localhost:9999` |
| 사진 업로드 실패 (`OPTIONS` 403) | LocalStack 재시작으로 CORS 설정이 사라짐 | `./scripts/setup-infra.sh` 재실행 |
| `Port 3000 is in use` 등 | 이전 프로세스가 남아 있음 | `lsof -nP -iTCP:3000 -iTCP:3001 -iTCP:8080 -sTCP:LISTEN`으로 확인 후 종료 |
| `pnpm` 실행 시 Node 버전 오류 | 다른 경로의 pnpm이 먼저 실행됨 | `which -a pnpm`으로 확인 후 `rehash` |
| 로그인 테스트가 429로 실패 | 같은 번호로 10분에 10회 초과 로그인 | `npx playwright test` 실행 시 자동 초기화됨. 수동으로 여러 번 로그인했다면 10분 대기 |
| LocalStack이 인증 토큰 요구 | `latest` 이미지는 토큰 필요 | `setup-infra.sh`는 `4.14.0`으로 고정 |
| `the attribute version is obsolete` 경고 | marubase compose 파일의 구버전 문법 | 동작에 영향 없음 |

## 9. 한계와 미검증 범위

### 한계

- 원서 테스트는 현재 날짜가 원서 접수 기간이어야 한다. 테스트 일정이 2026-12-31에 끝나므로 이후에는 `tests/data.setup.ts`의 `SCHEDULE` 날짜를 바꾸고 DB를 초기화해야 한다.
- 테스트들이 같은 계정을 공유하므로 `workers: 1`로 실행한다. 순서 독립성은 확인했지만 병렬 실행은 범위 밖이다.
- 화면은 개발 모드(`pnpm dev`)로 실행했다. 일부 Console 경고(F-04, F-14)는 배포 빌드에서 나타나지 않을 수 있다.
- Chromium만 테스트했다 (과제 조건).
- 계정이 회원 번호 1, 2, 3이라는 전제가 있다 (6절).
- CI는 구성하지 않았다. 서버·화면 2개·Docker 3개와 대상 저장소 2개가 필요해서 로컬에서 이 README만으로 재현되는 것을 우선했다.

### 미검증 범위

화면 경로 39개(지원자 21, 관리자 18) 중 9개만 확인했다(자동 7, 수동 2).

| 범위 | 이유 |
|---|---|
| 최종 제출(PDF 업로드) → 관리자 승인 | 기간 내 미수행. 초안 제출 상태에서 관리자 상태 변경 버튼이 비활성인 것까지만 확인 |
| 원서 "졸업 예정·졸업" 경로 (F-15, F-18) | 학교 검색이 NEIS 실제 키를 필요로 해 로컬에서 동작하지 않음(F-12). "고입 검정" 경로로 검증, F-15·F-18은 코드 분석만 |
| 실제 카카오 주소 검색 창 | 외부 서비스이고 `t1.daumcdn.net`은 2026-11-30 종료 예정(F-09). 같은 방식으로 동작하는 가짜 스크립트로 대체 |
| 회원가입 화면 전체 흐름 | 문자 인증을 보낼 수 없음. Redis에 인증 기록을 넣고 가입 API를 직접 호출 |
| 공지·FAQ·설명회 등 나머지 화면 | 기간 내 미수행 |
| 휴대폰에서의 원서 작성 | 휴대폰은 결과 확인 전용으로 설계됨 |

## 10. 폴더 구조

```
maru-e2e/
├── README.md
├── backend.local.env        서버 설정 (로컬용 가짜 값)
├── playwright.config.ts     실행 순서(data → setup → 데스크톱·모바일), workers, 증거 저장
├── global-setup.ts          실행 시작 시 로그인 횟수 제한 기록 삭제
├── scripts/
│   ├── setup-infra.sh       Docker 서비스 준비 대기, LocalStack CORS 설정
│   └── summarize.mjs        테스트별 Console 오류·실패한 요청 요약
├── tests/                   테스트 코드 (1절)
├── evidence/                문제 증거, 반복 실행 기록
├── marubase/                대상 서버 코드 (커밋하지 않음)
└── maruruuu/                대상 화면 코드 (커밋하지 않음)
```
