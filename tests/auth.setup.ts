import { test as setup, expect } from '@playwright/test';

// 전체 테스트 전에 한 번 로그인하고, 로그인 상태(쿠키)를 파일로 저장한다.
// 다른 테스트는 이 파일을 불러와 로그인된 상태로 시작한다.

setup('지원자 로그인 상태 저장', async ({ page }) => {
  await page.goto('http://localhost:3000/login');
  await page.getByPlaceholder('전화번호를 입력해주세요.').fill('01000000002');
  await page.getByPlaceholder('비밀번호를 입력해주세요.').fill('Test1234!');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await expect(page.getByText('로그인 되었습니다.')).toBeVisible();
  await page.context().storageState({ path: '.auth/applicant.json' });
});

setup('관리자 로그인 상태 저장', async ({ page }) => {
  await page.goto('http://localhost:3001');
  await page.getByPlaceholder('전화번호를 입력해주세요.').fill('01000000099');
  await page.getByPlaceholder('비밀번호를 입력해주세요.').fill('Admin1234!');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await expect(page).toHaveURL(/\/form$/);
  await page.context().storageState({ path: '.auth/admin.json' });
});

setup('제출 전용 계정 로그인 상태 저장', async ({ page }) => {
  await page.goto('http://localhost:3000/login');
  await page.getByPlaceholder('전화번호를 입력해주세요.').fill('01000000004');
  await page.getByPlaceholder('비밀번호를 입력해주세요.').fill('Test1234!');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await expect(page.getByText('로그인 되었습니다.')).toBeVisible();
  await page.context().storageState({ path: '.auth/submitter.json' });
});
