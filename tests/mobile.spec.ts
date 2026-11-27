import { test, expect } from './fixtures';

// 휴대폰으로 접속하면 이 사이트는 '결과 확인 전용' 화면만 보여 준다 (MobileProvider)
// 휴대폰 로그인은 합격 발표 기간(1차 발표 ~ 입학 등록)에만 가능하다 (Mobile.hook.ts)

test.describe('모바일: 결과 확인 전용 화면', () => {
  test('휴대폰으로 접속하면 결과 확인 전용 로그인 화면과 PC 이용 안내가 보인다', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('이 사이트는 결과 확인만 가능합니다.')).toBeVisible();
    await expect(page.getByText('회원가입 및 다른 기능은 PC 웹사이트에서 가능합니다.')).toBeVisible();
    await expect(page.getByPlaceholder('전화번호를 입력해주세요.')).toBeVisible();
  });

  test('합격 발표 기간이 아니면 휴대폰에서는 로그인되지 않고 안내 문구가 보인다', async ({ page }) => {
    let loginRequests = 0;
    page.on('request', (req) => {
      if (req.url().endsWith('/api/auth') && req.method() === 'POST') loginRequests++;
    });

    await page.goto('/');
    await page.getByPlaceholder('전화번호를 입력해주세요.').fill('01000000004');
    await page.getByPlaceholder('비밀번호를 입력해주세요.').fill('Test1234!');
    await page.getByRole('button', { name: '로그인', exact: true }).click();

    await expect(page.getByText('아직 합격 발표일이 아닙니다!')).toBeVisible();
    expect(loginRequests).toBe(0); // 로그인 요청 자체를 보내지 않는다
  });

  test.describe('PC에서 이미 로그인한 상태로 휴대폰 접속', () => {
    test.use({ storageState: '.auth/submitter.json' });

    test('메인 화면의 발표 정보가 비어 있지 않다', async ({ page }) => {
      test.fail(true, 'F-22: 발표 기간이 아니면 모바일 메인의 제목, 일시, 모집 정원이 빈칸으로 보임');
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      await page.screenshot({ path: 'evidence/F-22/mobile-main-logged-in.png', fullPage: true });

      await expect(page.getByRole('button', { name: '결과 확인하기' })).toBeVisible();
      // 글자가 정확히 '일시:', '모집 정원:'뿐인 줄(= 빈칸)이 없어야 한다
      await expect(page.getByText('일시:', { exact: true })).toHaveCount(0, { timeout: 2000 });
      await expect(page.getByText('모집 정원:', { exact: true })).toHaveCount(0, { timeout: 2000 });
    });
  });
});
