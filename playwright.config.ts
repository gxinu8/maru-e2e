import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',

  // 전체 테스트 전에 한 번: 로그인 횟수 제한 기록 초기화
  globalSetup: './global-setup.ts',

  workers: 1,
  fullyParallel: false,
  retries: 0,

  reporter: [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'reports/results.json' }]],

  use: {
    baseURL: 'http://localhost:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    // 1. 준비 단계: 지원자·관리자 로그인 상태를 파일로 저장 (*.setup.ts)
    { name: 'data', testMatch: /data\.setup\.ts/ }, // 0. 테스트 계정·입학 일정이 없으면 만들기
    { name: 'setup', testMatch: /auth\.setup\.ts/, dependencies: ['data'] },

    // 2. 데스크톱 테스트: 준비 단계가 끝난 뒤 실행
    {
      name: 'desktop-chromium',
      use: { ...devices['Desktop Chrome'] },
      dependencies: ['setup'],
      testIgnore: /mobile\.spec\.ts/, // 모바일 전용 테스트는 제외
    },

    // 3. 모바일 테스트: 안드로이드 휴대폰(Chromium)으로 모바일 전용 테스트만 실행
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 7'] },
      dependencies: ['setup'],
      testMatch: /mobile\.spec\.ts/,
    },
  ],
});
