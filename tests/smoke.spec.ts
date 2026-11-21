import { test, expect } from '@playwright/test';

test('지원자 메인 화면에 2027학년도 모집 안내가 보인다', async ({ page }) => {
  // 1. 지원자 메인 화면 열기
  await page.goto('/');

  // 2. 입학 일정이 반영된 모집 안내 문구가 보이는지 확인
  await expect(page.getByText('2027학년도 신입생 모집')).toBeVisible();

  // 3. 원서 작성 버튼이 보이는지 확인
  await expect(page.getByText('원서 작성하기')).toBeVisible();
});
