# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: form.spec.ts >> 원서 작성 2단계: 보호자 정보 >> 모두 바르게 입력하면 임시 저장되고 3단계로 넘어간다
- Location: tests/form.spec.ts:146:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByPlaceholder('예) 부, 모')
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByPlaceholder('예) 부, 모') with timeout 5000ms
  - waiting for getByPlaceholder('예) 부, 모')

```

```yaml
- main:
  - img "logo"
  - button "테스트지원자 님":
    - text: 테스트지원자 님
    - img
  - button "홈"
  - button "원서 작성"
  - button "원서 관리"
  - button "공지사항"
  - button "자주묻는질문"
  - text: 1 지원자 정보 2 보호자 정보 3 출신학교 및 학력 4 전형 선택 5 성적 입력 6 자기소개서 지원자 정보 증명사진
  - img "preview-image"
  - button "재업로드"
  - paragraph: 2MB 이하, 3개월 이내의 3x4 cm 증명사진 (.jpg, .png)
  - paragraph: 성명
  - textbox "예) 홍길동": 테스트지원자
  - paragraph: 생년월일
  - textbox "예) 20061103": 2011-03-15
  - paragraph: 성별
  - radio "남자" [checked]
  - text: 남자
  - radio "여자"
  - text: 여자
  - paragraph: 전화번호
  - textbox "- 없이 입력해주세요.": "01000000002"
  - button "다음"
  - button "Open Tanstack query devtools":
    - img
- alert
```

# Test source

```ts
  25  |     [width, height],
  26  |   );
  27  |   return { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') };
  28  | };
  29  | 
  30  | const login = async (page) => {
  31  |   await page.goto('/login');
  32  |   await page.getByPlaceholder('전화번호를 입력해주세요.').fill(APPLICANT.phone);
  33  |   await page.getByPlaceholder('비밀번호를 입력해주세요.').fill(APPLICANT.password);
  34  |   await page.getByRole('button', { name: '로그인', exact: true }).click();
  35  |   await expect(page.getByText('로그인 되었습니다.')).toBeVisible();
  36  | };
  37  | 
  38  | test.describe('원서 작성 1단계: 지원자 정보', () => {
  39  |   test.use({ storageState: '.auth/applicant.json' });
  40  |   // 브라우저 경고창(alert) 내용을 모아 둔다 (Playwright는 경고창을 자동으로 닫음)
  41  |   let alerts: string[];
  42  | 
  43  |   test.beforeEach(async ({ page }) => {
  44  |     alerts = [];
  45  |     page.on('dialog', async (dialog) => {
  46  |       alerts.push(dialog.message());
  47  |       await dialog.dismiss();
  48  |     });
  49  | 
  50  |     resetDraft();
  51  |     await page.goto('/form');
  52  |     await expect(page.getByText('증명사진', { exact: true })).toBeVisible();
  53  |   });
  54  | 
  55  |   test('증명사진 없이 다음을 누르면 2단계로 넘어가지 않는다', async ({ page }) => {
  56  |     await page.getByPlaceholder('예) 20061103').fill('20110315');
  57  |     await page.getByRole('button', { name: '다음' }).click();
  58  | 
  59  |     await expect(page.getByText('증명사진', { exact: true })).toBeVisible();
  60  |     await expect(page.getByPlaceholder('예) 부, 모')).not.toBeVisible();
  61  |   });
  62  | 
  63  |   test('너무 작은 사진은 "사진 크기가 너무 작습니다" 경고와 함께 거부된다', async ({ page }) => {
  64  |     const tinyPhoto = await makePhoto(page, 1, 1);
  65  |     await page.locator('input[type="file"]').setInputFiles(tinyPhoto);
  66  | 
  67  |     await expect.poll(() => alerts).toContain('사진 크기가 너무 작습니다.');
  68  |   });
  69  | 
  70  |   test('증명사진을 올리고 다음을 누르면 2단계로 넘어가고 임시 저장된다', async ({ page }) => {
  71  |     const photo = await makePhoto(page, 300, 400);
  72  | 
  73  |     const upload = page.waitForResponse(
  74  |       (res) => res.url().includes(':4566/') && res.request().method() === 'PUT',
  75  |     );
  76  |     await page.locator('input[type="file"]').setInputFiles(photo);
  77  |     expect((await upload).status()).toBe(200);
  78  | 
  79  |     await page.getByPlaceholder('예) 20061103').fill('20110315');
  80  | 
  81  |     const draft = page.waitForResponse(
  82  |       (res) => res.url().includes('/api/form/draft') && res.request().method() === 'POST',
  83  |     );
  84  |     await page.getByRole('button', { name: '다음' }).click();
  85  |     expect((await draft).status()).toBe(201);
  86  | 
  87  |     await expect(page.getByPlaceholder('예) 부, 모')).toBeVisible();
  88  |     expect(alerts).toEqual([]);
  89  |   });
  90  | });
  91  | 
  92  | // ───────────── 2단계: 보호자 정보 ─────────────
  93  | 
  94  | // 가짜 주소 검색창: 진짜 카카오(다음) 우편번호 서비스 대신 사용한다.
  95  | // 버튼을 누르면 정해 둔 주소를 돌려준다. (외부 서비스 연결 없음, F-09 영향 없음)
  96  | const FAKE_POSTCODE_SCRIPT = `
  97  |   window.daum = window.daum || {};
  98  |   window.daum.Postcode = function (options) {
  99  |     this.embed = function (element) {
  100 |       const button = document.createElement('button');
  101 |       button.type = 'button';
  102 |       button.textContent = '테스트 주소 선택';
  103 |       button.onclick = () => options.oncomplete({ address: '부산광역시 강서구 가락대로 1393', zonecode: '12345' });
  104 |       element.appendChild(button);
  105 |     };
  106 |   };
  107 | `;
  108 | 
  109 | test.describe('원서 작성 2단계: 보호자 정보', () => {
  110 |   test.use({ storageState: '.auth/applicant.json' });
  111 | 
  112 |   test.beforeEach(async ({ page }) => {
  113 |     // 카카오(다음) 주소 검색 파일 요청을 가로채서 가짜 검색창으로 바꾼다
  114 |     await page.route(/(daumcdn|kakaocdn)\.net/, (route) =>
  115 |       route.fulfill({ contentType: 'application/javascript', body: FAKE_POSTCODE_SCRIPT }),
  116 |     );
  117 | 
  118 |     // 1단계를 통과해서 2단계로 간다
  119 |     resetDraft();
  120 |     await page.goto('/form');
  121 |     const photo = await makePhoto(page, 300, 400);
  122 |     await page.locator('input[type="file"]').setInputFiles(photo);
  123 |     await page.getByPlaceholder('예) 20061103').fill('20110315');
  124 |     await page.getByRole('button', { name: '다음', exact: true }).click();
> 125 |     await expect(page.getByPlaceholder('예) 부, 모')).toBeVisible();
      |                                                    ^ Error: expect(locator).toBeVisible() failed
  126 |   });
  127 | 
  128 |   test('아무것도 입력하지 않고 다음을 누르면 칸마다 오류 문구가 보인다', async ({ page }) => {
  129 |     await page.getByRole('button', { name: '다음', exact: true }).click();
  130 | 
  131 |     await expect(page.getByText('이름을 입력해 주세요.')).toBeVisible();
  132 |     await expect(page.getByText('전화번호를 입력해주세요.')).toBeVisible();
  133 |     await expect(page.getByText('올바른 값을 입력해주세요')).toBeVisible();
  134 |     await expect(page.getByText('주소를 입력해주세요.')).toBeVisible();
  135 |     await expect(page.getByText('알맞은 상세 주소를 입력해 주세요.')).toBeVisible();
  136 |     await expect(page.getByPlaceholder('예) 부, 모')).toBeVisible(); // 2단계에 머묾
  137 |   });
  138 | 
  139 |   test('보호자 전화번호가 11자리가 아니면 오류 문구가 보인다', async ({ page }) => {
  140 |     await page.getByPlaceholder('- 없이 입력해주세요.').fill('0101234567');
  141 |     await page.getByRole('button', { name: '다음', exact: true }).click();
  142 | 
  143 |     await expect(page.getByText('전화번호는 11자리를 입력해주세요.')).toBeVisible();
  144 |   });
  145 | 
  146 |   test('모두 바르게 입력하면 임시 저장되고 3단계로 넘어간다', async ({ page }) => {
  147 |     await page.getByPlaceholder('예) 홍길동').fill('테스트보호자');
  148 |     await page.getByPlaceholder('- 없이 입력해주세요.').fill('01000000003');
  149 |     await page.getByPlaceholder('예) 부, 모').fill('모');
  150 | 
  151 |     // 주소는 직접 입력할 수 없고, 검색으로만 채워진다
  152 |     const address = page.getByPlaceholder('예) 부산광역시 강서구 가락대로 1393 봉림동 15');
  153 |     await expect(address).toHaveAttribute('readonly');
  154 |     await page.getByRole('button', { name: '검색', exact: true }).click();
  155 |     await page.getByRole('button', { name: '테스트 주소 선택' }).click();
  156 |     await expect(address).toHaveValue('부산광역시 강서구 가락대로 1393');
  157 |     await expect(page.getByPlaceholder('주소를 선택하면 자동으로 입력됩니다.')).toHaveValue('12345');
  158 | 
  159 |     await page.getByPlaceholder('상세 주소를 입력해주세요.').fill('101동 202호');
  160 | 
  161 |     const draft = page.waitForResponse(
  162 |       (res) => res.url().includes('/api/form/draft') && res.request().method() === 'POST',
  163 |     );
  164 |     await page.getByRole('button', { name: '다음', exact: true }).click();
  165 |     const response = await draft;
  166 |     expect(response.status()).toBe(201);
  167 | 
  168 |     // 서버로 보낸 데이터에 입력한 보호자 정보가 담겨 있는지 확인
  169 |     const sent = response.request().postDataJSON();
  170 |     expect(sent.parent).toMatchObject({
  171 |       name: '테스트보호자',
  172 |       phoneNumber: '01000000003',
  173 |       relation: '모',
  174 |       address: '부산광역시 강서구 가락대로 1393',
  175 |       zoneCode: '12345',
  176 |       detailAddress: '101동 202호',
  177 |     });
  178 | 
  179 |     await expect(page.getByText('졸업 구분')).toBeVisible(); // 3단계 화면
  180 |   });
  181 | });
  182 | 
  183 | // ───────────── 3단계: 출신학교 및 학력 (고입 검정) ─────────────
  184 | 
  185 | // 1·2단계를 바르게 채우고 3단계까지 간다 (여러 테스트에서 함께 쓰는 도우미)
  186 | const goToStep3 = async (page) => {
  187 |   await page.route(/(daumcdn|kakaocdn)\.net/, (route) =>
  188 |     route.fulfill({ contentType: 'application/javascript', body: FAKE_POSTCODE_SCRIPT }),
  189 |   );
  190 |   resetDraft();
  191 |   await page.goto('/form');
  192 | 
  193 |   // 1단계: 지원자 정보
  194 |   const photo = await makePhoto(page, 300, 400);
  195 |   await page.locator('input[type="file"]').setInputFiles(photo);
  196 |   await page.getByPlaceholder('예) 20061103').fill('20110315');
  197 |   await page.getByRole('button', { name: '다음', exact: true }).click();
  198 |   await expect(page.getByPlaceholder('예) 부, 모')).toBeVisible();
  199 | 
  200 |   // 2단계: 보호자 정보
  201 |   await page.getByPlaceholder('예) 홍길동').fill('테스트보호자');
  202 |   await page.getByPlaceholder('- 없이 입력해주세요.').fill('01000000003');
  203 |   await page.getByPlaceholder('예) 부, 모').fill('모');
  204 |   await page.getByRole('button', { name: '검색', exact: true }).click();
  205 |   await page.getByRole('button', { name: '테스트 주소 선택' }).click();
  206 |   await page.getByPlaceholder('상세 주소를 입력해주세요.').fill('101동 202호');
  207 |   await page.getByRole('button', { name: '다음', exact: true }).click();
  208 |   await expect(page.getByText('졸업 구분')).toBeVisible();
  209 | };
  210 | 
  211 | test.describe('원서 작성 3단계: 출신학교 및 학력 (고입 검정)', () => {
  212 |   test.use({ storageState: '.auth/applicant.json' });
  213 | 
  214 |   test.beforeEach(async ({ page }) => {
  215 |     await goToStep3(page);
  216 |   });
  217 | 
  218 |   test('고입 검정을 고르면 학교 칸이 사라지고 합격연도 칸만 남는다', async ({ page }) => {
  219 |     const schoolSearch = page.getByPlaceholder('검색 버튼을 눌러 학교를 검색하세요.');
  220 |     await expect(schoolSearch).toBeVisible(); // 처음(졸업 예정)에는 학교 칸이 있음
  221 | 
  222 |     await page.getByRole('radio', { name: '고입 검정' }).check();
  223 | 
  224 |     await expect(schoolSearch).not.toBeVisible();
  225 |     await expect(page.getByPlaceholder('학교의 교무실 연락처를 입력해주세요.')).not.toBeVisible();
```