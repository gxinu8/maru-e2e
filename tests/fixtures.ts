import { test as base, expect } from '@playwright/test';

// 모든 테스트의 page에 "블랙박스"를 단다.
// 테스트 중에 생긴 Console 오류와 실패한 Network 요청을 기록해 결과에 첨부한다.
export const test = base.extend({
  page: async ({ page }, use, testInfo) => {
    const consoleErrors: string[] = [];
    const failedRequests: string[] = [];

    // Console에 찍힌 오류
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text().split('\n')[0]);
    });
    // 화면 코드에서 처리되지 않은 오류
    page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`));
    // 서버가 400 이상으로 대답한 요청
    page.on('response', (res) => {
      if (res.status() >= 400) {
        failedRequests.push(`${res.status()} ${res.request().method()} ${res.url().split('?')[0]}`);
      }
    });
    // 연결 자체가 실패한 요청
    page.on('requestfailed', (req) => {
      failedRequests.push(`실패 ${req.method()} ${req.url().split('?')[0]} (${req.failure()?.errorText})`);
    });

    await use(page);

    // 테스트가 끝나면 기록을 결과에 첨부한다
    await testInfo.attach('console-errors', {
      body: consoleErrors.length ? consoleErrors.join('\n') : '(없음)',
      contentType: 'text/plain',
    });
    await testInfo.attach('failed-requests', {
      body: failedRequests.length ? failedRequests.join('\n') : '(없음)',
      contentType: 'text/plain',
    });
    testInfo.annotations.push(
      { type: 'Console 오류', description: String(consoleErrors.length) },
      { type: '실패한 요청', description: String(failedRequests.length) },
    );
  },
});

export { expect };
