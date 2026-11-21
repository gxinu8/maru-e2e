import { test, expect } from '@playwright/test';

const ADMIN_URL = 'http://localhost:3001';
const APPLICANT = { phone: '01000000002', password: 'Test1234!' };

test.describe('로그인하지 않은 사용자의 직접 URL 접근', () => {
  test('지원자 화면 /form 은 로그인 필요 안내를 보여 준다', async ({ page }) => {
    await page.goto('/form');
    await expect(page.getByText('로그인 필요')).toBeVisible();
  });

  test('지원자 화면 /management 는 로그인 필요 안내를 보여 준다', async ({ page }) => {
    await page.goto('/management');
    await expect(page.getByText('로그인 필요')).toBeVisible();
  });

  test('관리자 화면 /form 은 관리자 로그인 화면으로 돌려보낸다', async ({ page }) => {
    await page.goto(`${ADMIN_URL}/form`);
    await expect(page).toHaveURL(`${ADMIN_URL}/`);
  });
});

test.describe('지원자 계정의 관리자 화면 접근', () => {
  // 지원자 계정으로 관리자 로그인을 시도한다 (거부 알림이 떠야 함)
  test.beforeEach(async ({ page }) => {
    await page.goto(ADMIN_URL);
    await page.getByPlaceholder('전화번호를 입력해주세요.').fill(APPLICANT.phone);
    await page.getByPlaceholder('비밀번호를 입력해주세요.').fill(APPLICANT.password);
    await page.getByRole('button', { name: '로그인', exact: true }).click();
    await expect(page.getByText('어드민 권한이 없습니다.')).toBeVisible();
  });

  test('서버는 관리자 기능 요청을 403으로 막는다', async ({ page }) => {
    const response = await page.request.get(`${ADMIN_URL}/api/admin/forms`);
    expect(response.status()).toBe(403);
  });

  test('관리자 주소를 직접 열어도 관리자 메뉴가 보이지 않는다', async ({ page }) => {
    test.fail(true, 'F-07: 관리자 middleware가 권한(ADMIN)을 확인하지 않음');
    await page.goto(`${ADMIN_URL}/form`);
    await expect(page.getByRole('link', { name: '일정 관리' })).not.toBeVisible();
  });
});
