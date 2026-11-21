# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: access.spec.ts >> 지원자 계정의 관리자 화면 접근 >> 관리자 주소를 직접 열어도 관리자 메뉴가 보이지 않는다
- Location: tests/access.spec.ts:38:3

# Error details

```
Error: expect(locator).not.toBeVisible() failed

Locator:  getByRole('link', { name: '일정 관리' })
Expected: not visible
Received: visible
Timeout:  5000ms

Call log:
  - Expect "not toBeVisible" getByRole('link', { name: '일정 관리' }) with timeout 5000ms
  - waiting for getByRole('link', { name: '일정 관리' })
    14 × locator resolved to <a href="/schedule" class="css-1l5pjrd-StyledLink e147tzl3">일정 관리</a>
       - unexpected value "visible"

```

```yaml
- link "일정 관리":
  - /url: /schedule
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | const ADMIN_URL = 'http://localhost:3001';
  4  | const APPLICANT = { phone: '01000000002', password: 'Test1234!' };
  5  | 
  6  | test.describe('로그인하지 않은 사용자의 직접 URL 접근', () => {
  7  |   test('지원자 화면 /form 은 로그인 필요 안내를 보여 준다', async ({ page }) => {
  8  |     await page.goto('/form');
  9  |     await expect(page.getByText('로그인 필요')).toBeVisible();
  10 |   });
  11 | 
  12 |   test('지원자 화면 /management 는 로그인 필요 안내를 보여 준다', async ({ page }) => {
  13 |     await page.goto('/management');
  14 |     await expect(page.getByText('로그인 필요')).toBeVisible();
  15 |   });
  16 | 
  17 |   test('관리자 화면 /form 은 관리자 로그인 화면으로 돌려보낸다', async ({ page }) => {
  18 |     await page.goto(`${ADMIN_URL}/form`);
  19 |     await expect(page).toHaveURL(`${ADMIN_URL}/`);
  20 |   });
  21 | });
  22 | 
  23 | test.describe('지원자 계정의 관리자 화면 접근', () => {
  24 |   // 지원자 계정으로 관리자 로그인을 시도한다 (거부 알림이 떠야 함)
  25 |   test.beforeEach(async ({ page }) => {
  26 |     await page.goto(ADMIN_URL);
  27 |     await page.getByPlaceholder('전화번호를 입력해주세요.').fill(APPLICANT.phone);
  28 |     await page.getByPlaceholder('비밀번호를 입력해주세요.').fill(APPLICANT.password);
  29 |     await page.getByRole('button', { name: '로그인', exact: true }).click();
  30 |     await expect(page.getByText('어드민 권한이 없습니다.')).toBeVisible();
  31 |   });
  32 | 
  33 |   test('서버는 관리자 기능 요청을 403으로 막는다', async ({ page }) => {
  34 |     const response = await page.request.get(`${ADMIN_URL}/api/admin/forms`);
  35 |     expect(response.status()).toBe(403);
  36 |   });
  37 | 
  38 |   test('관리자 주소를 직접 열어도 관리자 메뉴가 보이지 않는다', async ({ page }) => {
  39 |     test.fail(true, 'F-07: 관리자 middleware가 권한(ADMIN)을 확인하지 않음');
  40 |     await page.goto(`${ADMIN_URL}/form`);
> 41 |     await expect(page.getByRole('link', { name: '일정 관리' })).not.toBeVisible();
     |                                                                 ^ Error: expect(locator).not.toBeVisible() failed
  42 |   });
  43 | });
  44 | 
```