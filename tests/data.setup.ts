import { test as setup, expect } from '@playwright/test';
import { execSync } from 'node:child_process';

// 처음 받은 사람도 바로 테스트할 수 있도록, 로컬 DB에 테스트 계정 3개와 입학 일정이 없으면 만든다.
// 이미 있으면 아무것도 하지 않는다 (몇 번 실행해도 같은 결과). 내 컴퓨터의 Docker DB·Redis만 바꾼다.

const psql = (sql: string) =>
  execSync(`docker exec maru.local.db psql -U bamdoliro -d maru -v ON_ERROR_STOP=1 -t -A -c "${sql}"`)
    .toString()
    .trim();

// 이 순서대로 만들어야 회원 번호(user_id)가 1, 2, 3이 된다 (제출 테스트가 3번을 쓴다)
const ACCOUNTS = [
  { phoneNumber: '01000000002', name: '테스트지원자', password: 'Test1234!' }, // 1: 지원자
  { phoneNumber: '01000000099', name: '테스트관리자', password: 'Admin1234!' }, // 2: 관리자
  { phoneNumber: '01000000004', name: '제출테스트지원자', password: 'Test1234!' }, // 3: 제출 전용
];

// 원서 접수 기간: 2026-11-01 09:00 ~ 2026-12-31 18:00 (서버의 날짜 순서 규칙을 지킴)
const SCHEDULE = {
  admissionYear: 2027,
  applicationFormStart: '2026-11-01T09:00:00',
  applicationFormEnd: '2026-12-31T18:00:00',
  selectFirstPassAt: '2027-01-02T10:00:00',
  announcementOfFirstPass: '2027-01-03T10:00:00',
  meisterTalentEntranceTime: '2027-01-05T09:00:00',
  meisterTalentExclusionEntranceTime: '2027-01-05T09:00:00',
  codingTest: '2027-01-06T09:00:00',
  ncs: '2027-01-06T13:00:00',
  depthInterview: '2027-01-07T09:00:00',
  physicalExamination: '2027-01-08T09:00:00',
  announcementOfSecondPass: '2027-01-10T10:00:00',
  entranceRegistrationPeriodStart: '2027-01-12T09:00:00',
  entranceRegistrationPeriodEnd: '2027-01-15T18:00:00',
  admissionAndPledgeStart: '2027-01-12T09:00:00',
  admissionAndPledgeEnd: '2027-01-15T18:00:00',
};

setup('테스트 계정 3개 준비', async ({ request }) => {
  const count = Number(psql('SELECT COUNT(*) FROM tbl_user'));
  if (count === 3) return; // 이미 준비됨
  if (count !== 0) {
    throw new Error(`계정이 ${count}개 있어요. 새 DB(0개)이거나 준비 완료(3개)일 때만 자동으로 준비할 수 있어요.`);
  }

  for (const account of ACCOUNTS) {
    // 진짜 문자를 보낼 수 없으므로 '문자 인증 완료' 기록을 Redis에 직접 넣는다
    execSync(
      `docker exec maru.local.redis redis-cli -a bamdoliro --no-auth-warning HSET signup-verification:${account.phoneNumber} _class com.bamdoliro.maru.domain.user.domain.SignUpVerification phoneNumber ${account.phoneNumber} code 000000 isVerified 1`,
    );
    const res = await request.post('http://localhost:8080/users', { data: account });
    expect(res.status()).toBe(201);
  }
  psql("UPDATE tbl_user SET authority = 'ADMIN' WHERE user_id = 2");
  expect(psql('SELECT user_id, authority FROM tbl_user ORDER BY user_id')).toBe('1|USER\n2|ADMIN\n3|USER');
});

setup('입학 일정 준비', async ({ page }) => {
  const count = Number(psql('SELECT COUNT(*) FROM tbl_admission_schedule'));
  if (count > 0) return; // 이미 준비됨

  // 관리자로 로그인한 브라우저에서 일정 생성 요청을 보낸다 (관리자 화면은 첫 일정을 만들 수 없음: F-06)
  await page.goto('http://localhost:3001');
  await page.getByPlaceholder('전화번호를 입력해주세요.').fill('01000000099');
  await page.getByPlaceholder('비밀번호를 입력해주세요.').fill('Admin1234!');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await expect(page).toHaveURL(/\/form$/);

  const status = await page.evaluate(async (schedule) => {
    const res = await fetch('/api/admin/schedules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(schedule),
    });
    return res.status;
  }, SCHEDULE);
  expect(status).toBeLessThan(300);
});
