import { test, expect } from './fixtures';

// 마우스 없이 키보드만 쓰는 사용자 관점. 로그인 횟수 제한 때문에 제출 전용 계정을 쓴다
test.describe('키보드 접근성: 로그인', () => {
  test('마우스 없이 Tab과 Enter만으로 로그인할 수 있다', async ({ page }) => {
    let loginRequests = 0;
    page.on('request', (req) => {
      if (req.url().endsWith('/api/auth') && req.method() === 'POST') loginRequests++;
    });

    await page.goto('/login');
    const password = page.getByPlaceholder('비밀번호를 입력해주세요.');
    const loginButton = page.getByRole('button', { name: '로그인', exact: true });

    await page.getByPlaceholder('전화번호를 입력해주세요.').focus();
    await page.keyboard.type('01000000004');
    await page.keyboard.press('Tab');
    await expect(password).toBeFocused();
    await page.keyboard.type('Test1234!');
    await page.keyboard.press('Tab');
    await expect(loginButton).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(page.getByText('로그인 되었습니다.')).toBeVisible();
    console.log(`[키보드] 버튼에서 Enter → 로그인 요청 횟수: ${loginRequests}`);
  });

  test('키보드로 버튼에 이동하면 포커스 표시가 눈에 보인다', async ({ page }) => {
    test.fail(true, 'F-21: 공통 스타일이 모든 버튼의 포커스 테두리를 지워(outline: none) 키보드 위치가 보이지 않음');

    await page.goto('/login');
    await page.getByPlaceholder('비밀번호를 입력해주세요.').focus();
    await page.keyboard.press('Tab');
    const loginButton = page.getByRole('button', { name: '로그인', exact: true });
    await expect(loginButton).toBeFocused();
    await page.screenshot({ path: 'evidence/F-21/login-button-focused.png' });

    const style = await loginButton.evaluate((el) => {
      const s = getComputedStyle(el);
      return { outline: s.outlineStyle, boxShadow: s.boxShadow };
    });
    console.log(`[F-21] 포커스된 로그인 버튼: outline=${style.outline}, box-shadow=${style.boxShadow}`);
    expect(style.outline !== 'none' || style.boxShadow !== 'none').toBe(true);
  });
});
