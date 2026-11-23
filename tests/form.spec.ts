import { test, expect } from './fixtures';
import { execSync } from 'node:child_process';

const APPLICANT = { phone: '01000000002', password: 'Test1234!' };

// 테스트 데이터 초기화: 지원자의 임시 저장 원서(Redis)를 지운다
const resetDraft = () => {
  execSync(
    `docker exec maru.local.redis redis-cli -a bamdoliro --no-auth-warning DEL formDraft:${APPLICANT.phone}`,
  );
};

// 테스트용 사진을 브라우저 안에서 그려서 만든다 (파란 사각형 PNG)
const makePhoto = async (page, width, height) => {
  const base64 = await page.evaluate(
    ([w, h]) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#4a90e2';
      ctx.fillRect(0, 0, w, h);
      return canvas.toDataURL('image/png').split(',')[1];
    },
    [width, height],
  );
  return { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') };
};

const login = async (page) => {
  await page.goto('/login');
  await page.getByPlaceholder('전화번호를 입력해주세요.').fill(APPLICANT.phone);
  await page.getByPlaceholder('비밀번호를 입력해주세요.').fill(APPLICANT.password);
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await expect(page.getByText('로그인 되었습니다.')).toBeVisible();
};

test.describe('원서 작성 1단계: 지원자 정보', () => {
  test.use({ storageState: '.auth/applicant.json' });
  // 브라우저 경고창(alert) 내용을 모아 둔다 (Playwright는 경고창을 자동으로 닫음)
  let alerts: string[];

  test.beforeEach(async ({ page }) => {
    alerts = [];
    page.on('dialog', async (dialog) => {
      alerts.push(dialog.message());
      await dialog.dismiss();
    });

    resetDraft();
    await page.goto('/form');
    await expect(page.getByText('증명사진', { exact: true })).toBeVisible();
  });

  test('증명사진 없이 다음을 누르면 2단계로 넘어가지 않는다', async ({ page }) => {
    await page.getByPlaceholder('예) 20061103').fill('20110315');
    await page.getByRole('button', { name: '다음' }).click();

    await expect(page.getByText('증명사진', { exact: true })).toBeVisible();
    await expect(page.getByPlaceholder('예) 부, 모')).not.toBeVisible();
  });

  test('너무 작은 사진은 "사진 크기가 너무 작습니다" 경고와 함께 거부된다', async ({ page }) => {
    const tinyPhoto = await makePhoto(page, 1, 1);
    await page.locator('input[type="file"]').setInputFiles(tinyPhoto);

    await expect.poll(() => alerts).toContain('사진 크기가 너무 작습니다.');
  });

  test('증명사진을 올리고 다음을 누르면 2단계로 넘어가고 임시 저장된다', async ({ page }) => {
    const photo = await makePhoto(page, 300, 400);

    const upload = page.waitForResponse(
      (res) => res.url().includes(':4566/') && res.request().method() === 'PUT',
    );
    await page.locator('input[type="file"]').setInputFiles(photo);
    expect((await upload).status()).toBe(200);

    await page.getByPlaceholder('예) 20061103').fill('20110315');

    const draft = page.waitForResponse(
      (res) => res.url().includes('/api/form/draft') && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: '다음' }).click();
    expect((await draft).status()).toBe(201);

    await expect(page.getByPlaceholder('예) 부, 모')).toBeVisible();
    expect(alerts).toEqual([]);
  });
});
