import { test, expect } from './fixtures';

// 테스트 계정 (문제 기록 문서의 "테스트 계정" 참고)
const APPLICANT = { phone: '01000000002', password: 'Test1234!', name: '테스트지원자' };

// 로그인 화면의 입력칸 찾기
// 입력칸 제목이 <label>로 연결되어 있지 않아 안내 문구(placeholder)로 찾는다
const phoneInput = (page) => page.getByPlaceholder('전화번호를 입력해주세요.');
const passwordInput = (page) => page.getByPlaceholder('비밀번호를 입력해주세요.');
const loginButton = (page) => page.getByRole('button', { name: '로그인', exact: true });

test.describe('지원자 로그인', () => {
  test('맞는 정보로 로그인하면 이름이 보인다', async ({ page }) => {
    await page.goto('/login');
    await phoneInput(page).fill(APPLICANT.phone);
    await passwordInput(page).fill(APPLICANT.password);
    await loginButton(page).click();

    await expect(page.getByText('로그인 되었습니다.')).toBeVisible();
    await expect(page.getByText(`${APPLICANT.name} 님`)).toBeVisible();
  });

  test('비밀번호가 틀리면 안내 문구가 보이고 로그인 화면에 남는다', async ({ page }) => {
    await page.goto('/login');
    await phoneInput(page).fill(APPLICANT.phone);
    await passwordInput(page).fill('Wrong1234!');
    await loginButton(page).click();

    await expect(page.getByText('전화번호나 비밀번호를 다시 확인해주세요.')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('비밀번호 입력 후 Enter 키로 로그인할 수 있다', async ({ page }) => {
    await page.goto('/login');
    await phoneInput(page).fill(APPLICANT.phone);
    await passwordInput(page).fill(APPLICANT.password);
    await passwordInput(page).press('Enter');

    await expect(page.getByText('로그인 되었습니다.')).toBeVisible();
  });
});

test.describe('예외: 느린 응답과 중복 클릭', () => {
  test('로그인 응답이 느릴 때 로그인 버튼을 두 번 눌러도 요청은 한 번만 간다', async ({ page }) => {
    test.fail(true, 'F-20: 로그인 중 버튼이 막히지 않아 두 번 누르면 로그인 요청이 두 번 감 (로딩 표시도 없음)');

    let loginRequests = 0;
    await page.route('**/api/auth', async (route) => {
      if (route.request().method() === 'POST') {
        loginRequests++;
        await new Promise((resolve) => setTimeout(resolve, 2000)); // 서버 응답이 2초 늦은 상황을 흉내
      }
      await route.continue();
    });

    await page.goto('/login');
    await page.getByPlaceholder('전화번호를 입력해주세요.').fill('01000000002');
    await page.getByPlaceholder('비밀번호를 입력해주세요.').fill('Test1234!');
    const loginButton = page.getByRole('button', { name: '로그인', exact: true });
    await loginButton.click();
    await loginButton.click(); // 응답을 기다리는 동안 한 번 더 누른다

    await expect(page.getByText('로그인 되었습니다.')).toBeVisible({ timeout: 10000 });
    console.log(`[F-20] 로그인 요청 횟수: ${loginRequests}`);
    expect(loginRequests).toBe(1);
  });
});
