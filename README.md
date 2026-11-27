# maru-e2e

마루(부산소프트웨어마이스터고등학교 입학 전형 사이트)를 **실제 사용자처럼 브라우저로 조작해서** 확인하는 E2E(End-to-End) 테스트 저장소예요.
동아리 지원 과제 "풀스택 E2E"로 만들었어요.

## 1. 무엇을 테스트하나요

| 대상 | 저장소 | 고정한 커밋 |
|---|---|---|
| 서버 | [Bamdoliro/marubase](https://github.com/Bamdoliro/marubase) | `fc2e327a` |
| 화면 (지원자 `apps/user`, 관리자 `apps/admin`) | [Bamdoliro/maruruuu](https://github.com/Bamdoliro/maruruuu) | `b9d60675` |

- 도구: **Playwright 1.65.1 + Chromium** (데스크톱 Chrome, 모바일 Pixel 7)
- 테스트: **49개** (자동 준비 5개 + 테스트 44개)

| 파일 | 개수 | 내용 |
|---|---|---|
| `tests/data.setup.ts` | 2 | 테스트 계정 3개, 입학 일정이 없으면 만들기 |
| `tests/auth.setup.ts` | 3 | 지원자, 관리자, 제출 전용 계정의 로그인 상태 저장 |
| `tests/smoke.spec.ts` | 1 | 메인 화면이 뜨는지 |
| `tests/auth.spec.ts` | 4 | 로그인 성공·실패·Enter, 느린 응답과 두 번 클릭 |
| `tests/access.spec.ts` | 5 | 로그인 없이·지원자 계정으로 주소 직접 열기, 관리자 권한 |
| `tests/form.spec.ts` | 27 | 원서 1~6단계, 제출, 관리자 목록·상세, 임시 저장 실패, 새로고침, 뒤로가기 |
| `tests/keyboard.spec.ts` | 2 | 키보드만으로 로그인, 포커스 표시 |
| `tests/responsive.spec.ts` | 2 | 좁은 창(가로 735px)에서 내용이 잘리는지 |
| `tests/mobile.spec.ts` | 3 | 휴대폰(Pixel 7) 결과 확인 전용 화면 |

모든 테스트는 실행 중 **Console 오류와 실패한 요청(400번대·500번대)을 자동으로 기록**해요 (`tests/fixtures.ts`).

## 2. 안전 원칙

1. 대상 코드(`marubase`, `maruruuu`)는 **읽기만** 하고 수정하지 않아요.
2. **실제 서비스에 연결하지 않아요.** 모든 주소는 `localhost`이고 키는 가짜예요. 문자 발송 주소는 `http://localhost:9999`라서 문자가 나가지 않아요. 카카오 주소 검색은 테스트에서 **가짜로 대체**해요.
3. 테스트 데이터는 **내 컴퓨터의 Docker**(DB, Redis, LocalStack)에만 만들어요.
4. 로그인 토큰이 들어 있는 `.auth/` 폴더는 GitHub에 올리지 않아요 (`.gitignore`).

## 3. 필요한 도구 (확인한 버전)

| 도구 | 버전 | 확인 명령 |
|---|---|---|
| macOS | - | |
| Docker Desktop | Docker 29.4.0 | `docker --version` |
| Java | 21 | `/usr/libexec/java_home -v 21` |
| Node.js | 22.23.4 (fnm으로 설치) | `node --version` |
| pnpm | 9.0.0 (maruruuu가 이 버전을 요구) | `pnpm --version` |
| Git | - | `git --version` |

## 4. 처음 설치 (한 번만)

```
git clone https://github.com/gxinu8/maru-e2e.git
cd maru-e2e

git clone https://github.com/Bamdoliro/marubase.git
git clone https://github.com/Bamdoliro/maruruuu.git
(cd marubase && git checkout fc2e327a)
(cd maruruuu && git checkout b9d60675)

(cd maruruuu && pnpm install)   # 화면 패키지 설치
npm install                      # Playwright 설치
npx playwright install chromium  # 테스트용 브라우저 설치
```

서버 설정은 `backend.local.env`에 들어 있어요. **모두 가짜 값**이고, 실제 서비스로 연결되지 않게 정했어요.

| 설정 | 값 | 이유 |
|---|---|---|
| `DB_*`, `REDIS_*` | `localhost`, `bamdoliro` | marubase의 `docker-compose.local.yml`과 같은 값 |
| `SPRING_CLOUD_AWS_S3_ENDPOINT` | `http://localhost:4566` | 진짜 S3 대신 LocalStack 사용 |
| `MESSAGE_API_DOMAIN` | `http://localhost:9999` | 문자가 실제로 나가지 않게 (아무것도 없는 주소) |
| `NEIS_KEY` | `dummy-neis-key` | 학교 검색은 로컬에서 동작하지 않음 (9절 참고) |
| `SPRING_JPA_HIBERNATE_DDL_AUTO` | `update` | 빈 DB에 표를 자동으로 만들게 함 (대상 코드 수정 없이) |

## 5. 실행 순서 (매번)

터미널 탭 4개를 써요. **순서가 중요해요.** DB보다 서버를 먼저 켜면 서버가 연결에 실패해요.
서버(탭 1)와 화면(탭 3, 4)을 켠 뒤에는 **그 탭에 명령을 입력하지 마세요.** 입력이 실행되지 않고, Control + C를 누르면 서버가 꺼져요. 확인과 테스트는 모두 **탭 2**에서 해요.

**① Docker Desktop을 켜요.** (메뉴 막대의 고래 아이콘이 "running"이 될 때까지)

**② 탭 2: Docker 준비** (DB·Redis·LocalStack 켜기 → 준비될 때까지 기다리기 → 사진 업로드 허용 설정)
```
cd ~/maru-e2e
./scripts/setup-infra.sh
```

**③ 탭 1: 서버** (`Started MaruApplication`이 보이면 준비 완료)
```
cd ~/maru-e2e && mkdir -p logs && set -a && source backend.local.env && set +a && export JAVA_HOME=$(/usr/libexec/java_home -v 21) && cd marubase && ./gradlew bootRun 2>&1 | tee ../logs/bootrun.log
```

**④ 탭 3: 지원자 화면** (`http://localhost:3000`)
```
cd ~/maru-e2e/maruruuu/apps/user && NEXT_PUBLIC_BASE_URL=http://localhost:8080 pnpm dev
```

**⑤ 탭 4: 관리자 화면** (`http://localhost:3001`)
```
cd ~/maru-e2e/maruruuu/apps/admin && NEXT_PUBLIC_BASE_URL=http://localhost:8080 pnpm dev -p 3001
```

**⑥ 탭 2: 테스트 실행** (약 1.6분, **`49 passed`**가 정상)
```
npx playwright test
```

끝낼 때는 탭 1, 3, 4에서 **Control + C**를 눌러요. 터미널만 닫으면 서버가 남아서 다음에 "포트 사용 중" 오류가 날 수 있어요.

## 6. 테스트 데이터와 초기화

### 테스트 계정 (자동으로 만들어짐)

| 회원 번호 | 전화번호 | 비밀번호 | 역할 | 쓰는 곳 |
|---|---|---|---|---|
| 1 | 01000000002 | Test1234! | 지원자 | 로그인, 원서 1~6단계 (제출하지 않음) |
| 2 | 01000000099 | Admin1234! | 관리자 | 관리자 화면 |
| 3 | 01000000004 | Test1234! | 지원자 | 원서 제출, 관리자 확인, 키보드·모바일 |

- 서버는 전화번호와 이름을 **암호화해서** 저장해서, DB에서는 **회원 번호**로 찾아요. 그래서 계정은 **반드시 이 순서로** 만들어야 해요. `tests/data.setup.ts`가 DB에 계정이 0개일 때만 이 순서로 만들고, 3개면 넘어가고, 그 밖이면 멈춰요.
- 문자 인증은 보낼 수 없어서, Redis에 "인증 완료" 기록을 직접 넣고 가입해요.
- 입학 일정(원서 접수 2026-11-01 ~ 2026-12-31)도 없을 때만 만들어요. 관리자 화면에서는 첫 일정을 만들 수 없어서(F-06) 관리자로 로그인한 브라우저에서 일정 생성 요청을 직접 보내요.

### 자동으로 초기화되는 것

| 데이터 | 어디에 | 언제, 누가 지우나 |
|---|---|---|
| 로그인 횟수 제한 기록 (`rate-limit:*`) | Redis | 실행할 때마다 맨 처음 (`global-setup.ts`) |
| 임시 저장 원서 (`formDraft:<전화번호>`) | Redis | 원서 테스트가 시작할 때마다 |
| 제출된 원서 (회원 번호 3번 것만) | DB | 제출·관리자 테스트가 시작할 때마다 (`resetSubmission`) |
| 사진 업로드 허용 설정 (CORS) | LocalStack | `setup-infra.sh` 실행할 때 |

그래서 **몇 번을 반복 실행해도, 어떤 파일을 혼자 실행해도** 같은 결과가 나와요 (`evidence/runs/` 참고).

### 완전히 처음부터 (DB 비우기)

⚠️ **내 컴퓨터의 테스트 데이터가 모두 지워져요.** 서버를 먼저 끈(Control + C) 뒤 실행해요.
```
docker compose -f marubase/docker-compose.local.yml down -v
docker rm -f maru.local.localstack
```
그다음 5절의 ②부터 다시 하면, 계정과 일정이 자동으로 다시 만들어져요.

## 7. 결과 보기

| 무엇을 | 어떻게 |
|---|---|
| 전체 결과 (화면) | `npx playwright show-report` |
| 테스트마다 Console 오류, 실패한 요청 요약 | `node scripts/summarize.mjs` |
| 실패한 테스트의 사진, 영상, 동작 기록 | `test-results/` 폴더, `npx playwright show-trace test-results/…/trace.zip` |
| 문제의 증거 | `evidence/` 폴더 |

### "알려진 문제" 테스트

아래 7개는 **화면의 문제 때문에 실패하는 게 정상**인 테스트예요 (`test.fail`). 실행 화면에 ✘로 보이지만 **통과로 셉니다.** 문제가 고쳐지면 "실패할 줄 알았는데 통과"로 알려 줘요.

| 번호 | 내용 |
|---|---|
| F-03 | 좁은 창(735px)에서 메인 화면 오른쪽이 잘림 |
| F-07 | 지원자 계정으로 관리자 주소를 열면 관리자 메뉴가 보임 |
| F-13 | 전형 선택지에 이름표(label)가 없음 |
| F-19 | 임시 저장이 서버 오류(500)로 실패해도 알림 없이 다음 단계로 넘어감 |
| F-20 | 로그인 응답이 느릴 때 두 번 누르면 요청이 두 번 감 |
| F-21 | 키보드로 버튼에 가도 포커스 표시가 없음 |
| F-22 | 발표 기간이 아니면 모바일 메인의 발표 정보가 빈칸 |

## 8. 문제 해결

| 증상 | 원인 | 해결 |
|---|---|---|
| `Cannot connect to the Docker daemon` | Docker Desktop이 꺼져 있음 | Docker Desktop을 켜고 기다린 뒤 다시 실행 |
| 서버 로그에 `Connection to localhost:5432 refused` | DB보다 서버를 먼저 켬 | `./scripts/setup-infra.sh` 실행 후 서버를 Control + C로 끄고 다시 켜기 |
| 서버 로그에 `Schema-validation: missing table` | 빈 DB에 표가 없음 | `backend.local.env`에 `SPRING_JPA_HIBERNATE_DDL_AUTO=update`가 있는지 확인 |
| 서버 로그에 `Expected URL scheme 'http' or 'https'` | 문자 주소에 `http://`가 없음 | `MESSAGE_API_DOMAIN=http://localhost:9999` |
| 사진 업로드 실패 (Network에 `OPTIONS` 403) | Docker를 다시 켜서 LocalStack이 CORS를 잊음 | `./scripts/setup-infra.sh` 다시 실행 |
| `Port 3000 is in use` 등 | 예전 서버·화면이 아직 켜져 있음 | `lsof -nP -iTCP:3000 -iTCP:3001 -iTCP:8080 -sTCP:LISTEN`으로 확인 후 그 프로그램 끄기 |
| `pnpm` 실행 시 Node 버전 오류 | Homebrew의 다른 pnpm이 먼저 실행됨 | `which -a pnpm`으로 확인, `rehash` |
| 로그인 테스트가 429로 실패 | 같은 번호로 10분에 10번 넘게 로그인 | `npx playwright test`로 실행하면 자동으로 지워짐. 손으로 여러 번 로그인했다면 10분 기다리기 |
| `the attribute version is obsolete` 경고 | marubase 설정 파일의 옛날 방식 줄 | 동작에 영향 없음. 무시해도 됨 |
| LocalStack이 인증 토큰을 요구함 | `latest` 버전은 토큰 필요 | `setup-infra.sh`는 `4.14.0`으로 고정해서 켬 |

## 9. 한계와 검증하지 못한 부분

### 한계

- **날짜에 기대요.** 원서 테스트는 "지금이 원서 접수 기간"이어야 해요. 입학 일정이 2026-12-31에 끝나서 **2027년부터는 원서 테스트가 실패**해요. `tests/data.setup.ts`의 `SCHEDULE` 날짜를 바꾸고 DB를 비우면(6절) 다시 쓸 수 있어요.
- **한 번에 하나씩만 실행해요** (`workers: 1`). 테스트들이 같은 계정을 함께 써서, 동시에 실행하면 서로 간섭할 수 있어요. "순서 독립성"은 확인했지만 "동시 실행"은 범위 밖이에요.
- **개발 모드**(`pnpm dev`)에서 테스트했어요. 일부 Console 경고(F-14 등)는 배포용 빌드에서는 안 나올 수 있어요.
- **Chromium만** 테스트했어요 (과제 조건). Safari(WebKit), Firefox는 확인하지 않았어요.
- 계정은 **회원 번호 1, 2, 3**이라는 전제가 있어요 (6절).

### 검증하지 못한 부분과 이유

| 부분 | 이유 |
|---|---|
| 최종 제출(PDF 업로드) → 관리자 승인 | PDF 업로드 흐름이 커서 기간 안에 하지 못함. 관리자는 초안 제출 상태에서 상태 변경 버튼이 꺼져 있는 것까지만 확인 |
| 원서 "졸업 예정·졸업" 경로 (F-15, F-18) | 학교 검색이 NEIS 실제 키를 필요로 해서 로컬에서 동작하지 않음(F-12). 테스트는 "고입 검정" 경로로 진행. F-15, F-18은 코드 분석만 |
| 실제 카카오 주소 검색 창 | 외부 서비스. 또 이 검색 파일 주소(`t1.daumcdn.net`)는 2026-11-30에 종료 예정(F-09). 테스트에서는 같은 방식으로 동작하는 가짜로 대체 |
| 회원가입 화면 전체 흐름 | 문자 인증을 실제로 보낼 수 없음. 계정은 Redis에 인증 기록을 넣고 서버에 직접 가입 요청 |
| 공지사항 작성 → 지원자 화면 표시 | 우선순위가 낮아 기간 안에 하지 못함 |
| 휴대폰에서 원서 작성 | 휴대폰은 결과 확인 전용으로 설계됨 (N-10) |

## 10. 폴더 구조

```
maru-e2e/
├── README.md
├── backend.local.env        서버 설정 (가짜 값)
├── playwright.config.ts     Playwright 설정 (data → setup → 데스크톱·모바일 순서)
├── global-setup.ts          실행 시작 시 로그인 횟수 제한 기록 지우기
├── scripts/
│   ├── setup-infra.sh       Docker 준비 대기 + 사진 업로드 허용 설정
│   └── summarize.mjs        테스트별 Console 오류·실패한 요청 요약
├── tests/                   테스트 코드 (1절 표 참고)
├── evidence/                문제의 증거 (사진, 영상, 동작 기록, 반복 실행 결과)
├── marubase/                (받아 온 서버 코드, GitHub에 올리지 않음)
└── maruruuu/                (받아 온 화면 코드, GitHub에 올리지 않음)
```
