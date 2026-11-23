import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  // 테스트 파일이 있는 폴더
  testDir: './tests',
  globalSetup: './global-setup.ts',

  // 처음에는 테스트를 하나씩 순서대로 실행 (안정성 확인 후 늘릴 예정)
  workers: 1,
  fullyParallel: false,

  // 실패하면 다시 시도하지 않음 (실패를 숨기지 않기 위해)
  retries: 0,

  // 결과 보고: 터미널 목록 + HTML 보고서
  reporter: [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'reports/results.json' }]],

  use: {
    // 지원자 화면 주소. page.goto('/')는 이 주소의 첫 화면
    baseURL: 'http://localhost:3000',

    // 실패했을 때만 증거를 남김
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
  ],
});
