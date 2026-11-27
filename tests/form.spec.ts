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

// ───────────── 2단계: 보호자 정보 ─────────────

// 가짜 주소 검색창: 진짜 카카오(다음) 우편번호 서비스 대신 사용한다.
// 버튼을 누르면 정해 둔 주소를 돌려준다. (외부 서비스 연결 없음, F-09 영향 없음)
const FAKE_POSTCODE_SCRIPT = `
  window.daum = window.daum || {};
  window.daum.Postcode = function (options) {
    this.embed = function (element) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = '테스트 주소 선택';
      button.onclick = () => options.oncomplete({ address: '부산광역시 강서구 가락대로 1393', zonecode: '12345' });
      element.appendChild(button);
    };
  };
`;

test.describe('원서 작성 2단계: 보호자 정보', () => {
  test.use({ storageState: '.auth/applicant.json' });

  test.beforeEach(async ({ page }) => {
    // 카카오(다음) 주소 검색 파일 요청을 가로채서 가짜 검색창으로 바꾼다
    await page.route(/(daumcdn|kakaocdn)\.net/, (route) =>
      route.fulfill({ contentType: 'application/javascript', body: FAKE_POSTCODE_SCRIPT }),
    );

    // 1단계를 통과해서 2단계로 간다
    resetDraft();
    await page.goto('/form');
    await uploadPhoto(page); // 업로드 완료까지 기다림 (F-17)
    await page.getByPlaceholder('예) 20061103').fill('20110315');
    await page.getByRole('button', { name: '다음', exact: true }).click();
    await expect(page.getByPlaceholder('예) 부, 모')).toBeVisible();
  });

  test('아무것도 입력하지 않고 다음을 누르면 칸마다 오류 문구가 보인다', async ({ page }) => {
    await page.getByRole('button', { name: '다음', exact: true }).click();

    await expect(page.getByText('이름을 입력해 주세요.')).toBeVisible();
    await expect(page.getByText('전화번호를 입력해주세요.')).toBeVisible();
    await expect(page.getByText('올바른 값을 입력해주세요')).toBeVisible();
    await expect(page.getByText('주소를 입력해주세요.')).toBeVisible();
    await expect(page.getByText('알맞은 상세 주소를 입력해 주세요.')).toBeVisible();
    await expect(page.getByPlaceholder('예) 부, 모')).toBeVisible(); // 2단계에 머묾
  });

  test('보호자 전화번호가 11자리가 아니면 오류 문구가 보인다', async ({ page }) => {
    await page.getByPlaceholder('- 없이 입력해주세요.').fill('0101234567');
    await page.getByRole('button', { name: '다음', exact: true }).click();

    await expect(page.getByText('전화번호는 11자리를 입력해주세요.')).toBeVisible();
  });

  test('모두 바르게 입력하면 임시 저장되고 3단계로 넘어간다', async ({ page }) => {
    await page.getByPlaceholder('예) 홍길동').fill('테스트보호자');
    await page.getByPlaceholder('- 없이 입력해주세요.').fill('01000000003');
    await page.getByPlaceholder('예) 부, 모').fill('모');

    // 주소는 직접 입력할 수 없고, 검색으로만 채워진다
    const address = page.getByPlaceholder('예) 부산광역시 강서구 가락대로 1393 봉림동 15');
    await expect(address).toHaveAttribute('readonly');
    await page.getByRole('button', { name: '검색', exact: true }).click();
    await page.getByRole('button', { name: '테스트 주소 선택' }).click();
    await expect(address).toHaveValue('부산광역시 강서구 가락대로 1393');
    await expect(page.getByPlaceholder('주소를 선택하면 자동으로 입력됩니다.')).toHaveValue('12345');

    await page.getByPlaceholder('상세 주소를 입력해주세요.').fill('101동 202호');

    const draft = page.waitForResponse(
      (res) => res.url().includes('/api/form/draft') && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: '다음', exact: true }).click();
    const response = await draft;
    expect(response.status()).toBe(201);

    // 서버로 보낸 데이터에 입력한 보호자 정보가 담겨 있는지 확인
    const sent = response.request().postDataJSON();
    expect(sent.parent).toMatchObject({
      name: '테스트보호자',
      phoneNumber: '01000000003',
      relation: '모',
      address: '부산광역시 강서구 가락대로 1393',
      zoneCode: '12345',
      detailAddress: '101동 202호',
    });

    await expect(page.getByText('졸업 구분')).toBeVisible(); // 3단계 화면
  });
});

// ───────────── 3단계: 출신학교 및 학력 (고입 검정) ─────────────

// 1·2단계를 바르게 채우고 3단계까지 간다 (여러 테스트에서 함께 쓰는 도우미)
const goToStep3 = async (page) => {
  await page.route(/(daumcdn|kakaocdn)\.net/, (route) =>
    route.fulfill({ contentType: 'application/javascript', body: FAKE_POSTCODE_SCRIPT }),
  );
  resetDraft();
  await page.goto('/form');

  // 1단계: 지원자 정보
  await uploadPhoto(page); // 업로드 완료까지 기다림 (F-17)
  await page.getByPlaceholder('예) 20061103').fill('20110315');
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await expect(page.getByPlaceholder('예) 부, 모')).toBeVisible();

  // 2단계: 보호자 정보
  await page.getByPlaceholder('예) 홍길동').fill('테스트보호자');
  await page.getByPlaceholder('- 없이 입력해주세요.').fill('01000000003');
  await page.getByPlaceholder('예) 부, 모').fill('모');
  await page.getByRole('button', { name: '검색', exact: true }).click();
  await page.getByRole('button', { name: '테스트 주소 선택' }).click();
  await page.getByPlaceholder('상세 주소를 입력해주세요.').fill('101동 202호');
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await expect(page.getByText('졸업 구분')).toBeVisible();
};

test.describe('원서 작성 3단계: 출신학교 및 학력 (고입 검정)', () => {
  test.use({ storageState: '.auth/applicant.json' });

  test.beforeEach(async ({ page }) => {
    await goToStep3(page);
  });

  test('고입 검정을 고르면 학교 칸이 사라지고 합격연도 칸만 남는다', async ({ page }) => {
    const schoolSearch = page.getByPlaceholder('검색 버튼을 눌러 학교를 검색하세요.');
    await expect(schoolSearch).toBeVisible(); // 처음(졸업 예정)에는 학교 칸이 있음

    await page.getByRole('radio', { name: '고입 검정' }).check();

    await expect(schoolSearch).not.toBeVisible();
    await expect(page.getByPlaceholder('학교의 교무실 연락처를 입력해주세요.')).not.toBeVisible();
    await expect(page.getByText('합격연도', { exact: true })).toBeVisible();
  });

  test('합격연도에는 숫자가 아닌 글자를 입력할 수 없다', async ({ page }) => {
    await page.getByRole('radio', { name: '고입 검정' }).check();
    const year = page.getByPlaceholder('예) 2024');

    await year.fill('20a6');
    await expect(year).toHaveValue('');

    await year.fill('2026');
    await expect(year).toHaveValue('2026');
  });

  test('합격연도를 비우고 다음을 누르면 오류 문구가 보인다', async ({ page }) => {
    await page.getByRole('radio', { name: '고입 검정' }).check();
    await page.getByRole('button', { name: '다음', exact: true }).click();

    await expect(page.getByText('합격 연도를 입력해주세요.')).toBeVisible();
    await expect(page.getByText('졸업 구분')).toBeVisible(); // 3단계에 머묾
  });

  test('합격연도를 입력하면 임시 저장되고 4단계로 넘어간다', async ({ page }) => {
    await page.getByRole('radio', { name: '고입 검정' }).check();
    await page.getByPlaceholder('예) 2024').fill('2026');

    const draft = page.waitForResponse(
      (res) => res.url().includes('/api/form/draft') && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: '다음', exact: true }).click();
    const response = await draft;
    expect(response.status()).toBe(201);

    const sent = response.request().postDataJSON();
    expect(sent.education).toMatchObject({
      graduationType: 'QUALIFICATION_EXAMINATION',
      graduationYear: '2026',
    });

    await expect(page.getByText('특별 전형', { exact: true })).toBeVisible(); // 4단계 화면
  });
});

// 사진을 올리고, 저장소(LocalStack)에 업로드가 끝날 때(PUT 200)까지 기다린다.
// 기다리지 않고 바로 '다음'을 누르면 1단계에 머무는 문제가 있음 (F-17)
const uploadPhoto = async (page) => {
  const photo = await makePhoto(page, 300, 400);
  const upload = page.waitForResponse(
    (res) => res.url().includes(':4566/') && res.request().method() === 'PUT',
  );
  await page.locator('input[type="file"]').setInputFiles(photo);
  expect((await upload).status()).toBe(200);
};

// ───────────── 4단계: 전형 선택 ─────────────

// 1~3단계(고입 검정, 합격연도 2026)를 채우고 4단계까지 간다
const goToStep4 = async (page) => {
  await goToStep3(page);
  await page.getByRole('radio', { name: '고입 검정' }).check();
  await page.getByPlaceholder('예) 2024').fill('2026');
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await expect(page.getByText('특별 전형', { exact: true })).toBeVisible();
};

// 전형 선택지는 이름표가 연결돼 있지 않아서(F-13) 숨은 영어 값(value)으로 찾는다
const typeRadio = (page, value) => page.locator(`input[name="type"][value="${value}"]`);

test.describe('원서 작성 4단계: 전형 선택', () => {
  test.use({ storageState: '.auth/applicant.json' });
  let alerts: string[];

  test.beforeEach(async ({ page }) => {
    alerts = [];
    page.on('dialog', async (dialog) => {
      alerts.push(dialog.message());
      await dialog.dismiss();
    });
    await goToStep4(page);
  });

  test('처음에는 일반 전형이 선택되어 있다', async ({ page }) => {
    await expect(typeRadio(page, 'REGULAR')).toBeChecked();
  });

  test('검정고시 합격자가 마이스터 인재전형을 고르면 경고가 뜨고 선택되지 않는다', async ({ page }) => {
    await typeRadio(page, 'MEISTER_TALENT').click();

    await expect
      .poll(() => alerts)
      .toContain('서류상으로 검정고시 합격자는 마이스터 인재전형 지원이 불가능해요.');
    await expect(typeRadio(page, 'MEISTER_TALENT')).not.toBeChecked();
    await expect(typeRadio(page, 'REGULAR')).toBeChecked();
  });

  test('특별 전형을 고르고 다음을 누르면 임시 저장되고 5단계로 넘어간다', async ({ page }) => {
    await typeRadio(page, 'NATIONAL_BASIC_LIVING').check();
    await expect(typeRadio(page, 'REGULAR')).not.toBeChecked();

    const draft = page.waitForResponse(
      (res) => res.url().includes('/api/form/draft') && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: '다음', exact: true }).click();
    const response = await draft;
    expect(response.status()).toBe(201);
    expect(response.request().postDataJSON().type).toBe('NATIONAL_BASIC_LIVING');

    await expect(page.getByText('교과성적이 없는 학기나 학년의 경우')).toBeVisible(); // 5단계 화면
  });

  test('전형 선택지에 화면에 보이는 이름이 연결되어 있다', async ({ page }) => {
    test.fail(true, 'F-13: 전형 라디오 버튼에 이름표(label)가 없어 화면 읽기 프로그램이 이름을 읽지 못함');
    await expect(page.getByRole('radio', { name: '일반 전형' })).toHaveCount(1, { timeout: 2000 });
  });
});

// ───────────── 5단계: 성적 입력 (고입 검정) ─────────────

// 1~4단계(전형: 일반 전형)를 채우고 5단계 교과성적까지 간다
const goToStep5 = async (page) => {
  await goToStep4(page);
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await expect(page.getByText('교과 성적', { exact: true })).toBeVisible();
};

const GED_SUBJECTS = ['국어', '수학', '사회', '과학', '영어'];

test.describe('원서 작성 5단계: 성적 입력 (고입 검정)', () => {
  test.use({ storageState: '.auth/applicant.json' });
  let alerts: string[];

  test.beforeEach(async ({ page }) => {
    alerts = [];
    page.on('dialog', async (dialog) => {
      alerts.push(dialog.message());
      await dialog.dismiss();
    });
    await goToStep5(page);
  });

  test('검정고시 5과목 이름과 점수 칸이 보인다', async ({ page }) => {
    for (const subject of GED_SUBJECTS) {
      await expect(page.getByText(subject, { exact: true })).toBeVisible();
    }
    await expect(page.locator('input[name="score"]')).toHaveCount(5);
  });

  test('점수를 입력하지 않고 다음을 누르면 경고가 뜨고 넘어가지 않는다', async ({ page }) => {
    await page.getByRole('button', { name: '다음', exact: true }).click();

    await expect.poll(() => alerts).toContain('모든 과목의 점수를 입력해주세요.');
    await expect(page.getByText('교과 성적', { exact: true })).toBeVisible();
  });

  test('100점을 넘는 점수는 입력되지 않는다', async ({ page }) => {
    const korean = page.locator('input[name="score"]').first();

    await korean.fill('150');
    await expect(korean).toHaveValue('0');

    await korean.fill('100');
    await expect(korean).toHaveValue('100');
  });

  test('선택과목은 하나만 추가할 수 있고, 과목명을 고르지 않으면 넘어가지 않는다', async ({ page }) => {
    await page.getByRole('button', { name: '과목추가' }).click();
    await page.getByRole('button', { name: '다음', exact: true }).click();
    await expect.poll(() => alerts).toContain('추가한 선택과목의 과목명을 선택해주세요.');

    await page.getByRole('button', { name: '과목추가' }).click();
    await expect.poll(() => alerts).toContain('선택과목은 하나만 추가할 수 있습니다.');

    await expect(page.getByText('교과 성적', { exact: true })).toBeVisible();
  });

  test('점수를 모두 입력하면 임시 저장되고 봉사시간, 가산점을 거쳐 6단계로 넘어간다', async ({ page }) => {
    const scores = [90, 85, 80, 95, 88];
    const inputs = page.locator('input[name="score"]');
    for (let i = 0; i < scores.length; i++) {
      await inputs.nth(i).fill(String(scores[i]));
    }

    const draft = page.waitForResponse(
      (res) => res.url().includes('/api/form/draft') && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: '다음', exact: true }).click();
    const response = await draft;
    expect(response.status()).toBe(201);

    // 서버로 보낸 과목별 점수 확인
    const sent = response.request().postDataJSON();
    expect(sent.grade.subjectList).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ subjectName: '국어', score: 90 }),
        expect.objectContaining({ subjectName: '영어', score: 88 }),
      ]),
    );

    // 고입 검정은 출결상황을 건너뛰고 봉사시간으로
    await expect(page.getByText('아래 기간에 참여한 봉사시간을 기재해주세요')).toBeVisible();
    await page.getByRole('button', { name: '다음', exact: true }).click();

    // 가산점
    await expect(page.getByText('멘토·멘티 프로그램 가산점은')).toBeVisible();
    await page.getByRole('button', { name: '다음', exact: true }).click();

    // 6단계 자기소개서
    await expect(page.getByText('자기소개서와 학업계획서는 자동저장됩니다')).toBeVisible();
    expect(alerts).toEqual([]);
  });
});

// ───────────── 6단계: 자기소개서 ─────────────

// 1~5단계를 채우고 6단계 자기소개서까지 간다
const goToStep6 = async (page) => {
  await goToStep5(page);
  const scores = [90, 85, 80, 95, 88];
  const inputs = page.locator('input[name="score"]');
  for (let i = 0; i < scores.length; i++) {
    await inputs.nth(i).fill(String(scores[i]));
  }
  await page.getByRole('button', { name: '다음', exact: true }).click(); // 교과성적 → 봉사시간
  await expect(page.getByText('아래 기간에 참여한 봉사시간을 기재해주세요')).toBeVisible();
  await page.getByRole('button', { name: '다음', exact: true }).click(); // 봉사시간 → 가산점
  await expect(page.getByText('멘토·멘티 프로그램 가산점은')).toBeVisible();
  await page.getByRole('button', { name: '다음', exact: true }).click(); // 가산점 → 자기소개서
  await expect(page.getByText('자기소개서와 학업계획서는 자동저장됩니다')).toBeVisible();
};

const COVER_LETTER = '저는 소프트웨어 개발에 관심이 많은 학생입니다.';
const STUDY_PLAN = '입학 후 웹 개발과 테스트 자동화를 깊이 공부하겠습니다.';

const fillIntroduction = async (page) => {
  await page.getByPlaceholder('자유롭게 자신의 특성').fill(COVER_LETTER);
  await page.getByPlaceholder('우리학교를 선택하게 된').fill(STUDY_PLAN);
};

test.describe('원서 작성 6단계: 자기소개서', () => {
  test.use({ storageState: '.auth/applicant.json' });

  test.beforeEach(async ({ page }) => {
    await goToStep6(page);
  });

  test('비워 두고 작성 완료를 누르면 두 칸 모두 오류 문구가 보인다', async ({ page }) => {
    await page.getByRole('button', { name: '작성 완료' }).click();

    await expect(page.getByText('자기소개서를 입력해주세요.')).toBeVisible();
    await expect(page.getByText('학업계획서를 입력해주세요.')).toBeVisible();
  });

  test('1000자를 넘게 입력하면 1000자까지만 들어간다', async ({ page }) => {
    const coverLetter = page.getByPlaceholder('자유롭게 자신의 특성');
    await coverLetter.fill('가'.repeat(1001));

    await expect(coverLetter).toHaveValue('가'.repeat(1000));
    await expect(page.getByText('0/1000', { exact: true })).toBeVisible(); // 남은 글자 수
  });

  test('두 칸을 채우고 작성 완료를 누르면 제출 확인 화면이 나오고, 되돌아갈 수 있다', async ({ page }) => {
    await fillIntroduction(page);

    const draft = page.waitForResponse(
      (res) => res.url().includes('/api/form/draft') && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: '작성 완료' }).click();
    const response = await draft;
    expect(response.status()).toBe(201);
    expect(response.request().postDataJSON().document).toMatchObject({
      coverLetter: COVER_LETTER,
      statementOfPurpose: STUDY_PLAN,
    });

    await expect(page.getByText('원서 초안 작성 완료', { exact: true })).toBeVisible();
    await expect(page.getByText('제출하시겠습니까?')).toBeVisible();

    // 제출하지 않고 되돌아가기 → 1단계
    await page.getByRole('button', { name: '원서 작성으로 되돌아가기' }).click();
    await expect(page.getByText('증명사진', { exact: true })).toBeVisible();
  });
});

// ───────────── 원서 제출 (제출 전용 계정) ─────────────

// 제출 전용 계정: 01000000004, 로컬 DB 회원 번호(user_id) 3
// 지원자 원서는 계정당 1개만 낼 수 있어서, 매번 이 계정의 원서를 지우고 시작한다
const SUBMITTER = { phone: '01000000004', userId: 3 };
const SUBMITTER_FORMS = `SELECT form_id FROM tbl_form WHERE user_id = ${SUBMITTER.userId}`;

const psql = (sql) =>
  execSync(`docker exec maru.local.db psql -U bamdoliro -d maru -v ON_ERROR_STOP=1 -t -A -c "${sql}"`)
    .toString()
    .trim();

// 로컬 DB에서 제출 전용 계정의 원서만 지우고, 임시 저장(Redis)도 지운다
const resetSubmission = () => {
  psql(`
    DELETE FROM tbl_updated_field WHERE log_id IN (SELECT id FROM tbl_form_update_log WHERE form_id IN (${SUBMITTER_FORMS}));
    DELETE FROM tbl_form_update_log WHERE form_id IN (${SUBMITTER_FORMS});
    DELETE FROM tbl_admin_lookup_form_log WHERE form_id IN (${SUBMITTER_FORMS});
    DELETE FROM tbl_admin_form_status_change_log WHERE form_id IN (${SUBMITTER_FORMS});
    DELETE FROM tbl_form_submit_log WHERE form_id IN (${SUBMITTER_FORMS});
    DELETE FROM tbl_subject WHERE form_id IN (${SUBMITTER_FORMS});
    DELETE FROM tbl_certificate WHERE form_id IN (${SUBMITTER_FORMS});
    DELETE FROM tbl_form WHERE user_id = ${SUBMITTER.userId};
  `);
  execSync(
    `docker exec maru.local.redis redis-cli -a bamdoliro --no-auth-warning DEL formDraft:${SUBMITTER.phone}`,
  );
};

test.describe('원서 제출 (제출 전용 계정)', () => {
  test.use({ storageState: '.auth/submitter.json' });

  test.beforeEach(() => {
    resetSubmission();
  });

  test('확인 문구를 입력해야 제출되고, 제출 후에는 DB에 저장되며 새로고침해도 제출 완료 화면이 유지된다', async ({ page }) => {
    await goToStep6(page);
    await fillIntroduction(page);
    await page.getByRole('button', { name: '작성 완료' }).click();
    await expect(page.getByText('제출하시겠습니까?')).toBeVisible();

    // 확인 창 열기
    await page.getByRole('button', { name: '제출', exact: true }).click();
    const confirmInput = page.getByPlaceholder('입력 칸을 채워주세요');
    await expect(confirmInput).toBeVisible();
    // 확인 창이 열리면 '제출' 버튼이 2개(뒤 화면, 확인 창)가 되므로, 나중에 그려진 확인 창의 버튼을 고른다
    const confirmButton = page.getByRole('button', { name: '제출', exact: true }).last();

    // 정확한 문구가 아니면 제출 버튼이 꺼져 있다
    await confirmInput.fill('확인');
    await expect(confirmButton).toBeDisabled();

    // '확인했습니다'를 입력하면 제출할 수 있다
    await confirmInput.fill('확인했습니다');
    const submit = page.waitForResponse(
      (res) => res.url().endsWith('/api/forms') && res.request().method() === 'POST',
    );
    await confirmButton.click();
    expect((await submit).ok()).toBe(true);

    await expect(page.getByText('원서 최종 제출', { exact: true })).toBeVisible();
    expect(psql(`SELECT status FROM tbl_form WHERE user_id = ${SUBMITTER.userId}`)).toBe('SUBMITTED');

    // 새로고침해도 제출 완료 화면이 유지되고, 1단계로 돌아가지 않는다
    await page.reload();
    await expect(page.getByText('원서 최종 제출', { exact: true })).toBeVisible();
    await expect(page.getByText('증명사진', { exact: true })).not.toBeVisible();
  });
});

// ───────────── 관리자: 제출된 원서 확인 ─────────────

const ADMIN_URL = 'http://localhost:3001';

// 제출 전용 계정으로 원서를 처음부터 써서 제출한다 (관리자 테스트가 혼자서도 돌아가도록)
// 관리자와 다른 브라우저 창(context)을 따로 열어서 진행한다
const submitAsSubmitter = async (browser) => {
  resetSubmission();
  const context = await browser.newContext({
    storageState: '.auth/submitter.json',
    baseURL: 'http://localhost:3000',
  });
  const page = await context.newPage();

  await goToStep6(page);
  await fillIntroduction(page);
  await page.getByRole('button', { name: '작성 완료' }).click();
  await page.getByRole('button', { name: '제출', exact: true }).click();
  await page.getByPlaceholder('입력 칸을 채워주세요').fill('확인했습니다');
  await page.getByRole('button', { name: '제출', exact: true }).last().click();
  await expect(page.getByText('원서 최종 제출', { exact: true })).toBeVisible();

  await context.close();
};

test.describe('관리자: 제출된 원서 확인', () => {
  test.use({ storageState: '.auth/admin.json' });

  test.beforeEach(async ({ browser }) => {
    await submitAsSubmitter(browser);
  });

  test('지원자가 제출한 원서가 관리자 목록과 상세 화면에 올바르게 보인다', async ({ page }) => {
    const formId = psql(`SELECT form_id FROM tbl_form WHERE user_id = ${SUBMITTER.userId}`);

    // 목록: 이름은 가려져 있고, 마우스를 올리면 전체 이름이 보인다
    await page.goto(`${ADMIN_URL}/form`);
    const row = page.getByRole('button').filter({ hasText: '1001' }); // 마우스를 올리면 이름이 바뀌므로, 바뀌지 않는 수험번호로 줄을 찾는다
    await expect(row).toBeVisible();
    await expect(row).toContainText('제******자'); // 이름은 가려져 있음
    await expect(row).toContainText('검정고시');
    await expect(row).toContainText('초안 제출');
    await expect(row).toContainText('미도착');

    await row.hover();
    await expect(row).toContainText('제출테스트지원자');

    // 상세: DB의 원서 번호와 같은 주소로 이동
    await row.click();
    await expect(page).toHaveURL(new RegExp(`/form/${formId}$`));
    await expect(page.getByText('제출테스트지원자').first()).toBeVisible();

    // 초안 제출 상태에서는 최종 접수 상태를 바꿀 수 없다
    await expect(page.getByRole('button', { name: '최종 접수 상태 변경' })).toBeDisabled();

    // 탭을 바꿔 가며 지원자가 쓴 내용이 그대로 보이는지 확인
    await page.getByRole('button', { name: '보호자 정보' }).click();
    await expect(page.getByText('테스트보호자')).toBeVisible();
    await expect(page.getByText('101동 202호')).toBeVisible();

    await page.getByRole('button', { name: '자기소개서', exact: true }).click();
    await expect(page.getByText(COVER_LETTER)).toBeVisible();
  });
});

// ───────────── 예외 상황: 서버 실패, 새로고침, 뒤로가기 ─────────────

const waitForDraftSave = (page) =>
  page.waitForResponse(
    (res) => res.url().includes('/api/form/draft') && res.request().method() === 'POST',
  );

test.describe('예외: 임시 저장 서버 실패', () => {
  test.use({ storageState: '.auth/applicant.json' });

  test('임시 저장이 서버 오류(500)로 실패하면 사용자에게 알림이 보인다', async ({ page }) => {
    test.fail(true, 'F-19: 임시 저장이 500으로 실패해도 알림 없이 다음 단계로 넘어감');

    resetDraft();
    await page.goto('/form');
    await uploadPhoto(page);
    await page.getByPlaceholder('예) 20061103').fill('20110315');

    // 임시 저장 요청(POST)만 일부러 500으로 실패시킨다. 불러오기(GET)는 그대로 둔다
    await page.route('**/api/form/draft', (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ code: 'TEST_FAILURE', message: '테스트로 만든 서버 오류' }),
          })
        : route.continue(),
    );
    const failedSave = waitForDraftSave(page);
    await page.getByRole('button', { name: '다음', exact: true }).click();
    expect((await failedSave).status()).toBe(500);

    // 증거: 실패 직후 화면을 저장한다 (다음 단계로 넘어갔는지, 알림이 있는지)
    await page.screenshot({ path: 'evidence/F-19/draft-save-500.png', fullPage: true });

    // 기대: 저장 실패 알림이 보인다
    await expect(
      page.getByText('테스트로 만든 서버 오류').or(page.getByText('서버에 알 수 없는 오류가 발생했습니다.')),
    ).toBeVisible({ timeout: 4000 });
  });
});

test.describe('예외: 작성 중 새로고침과 뒤로가기', () => {
  test.use({ storageState: '.auth/applicant.json' });

  // 1단계를 마치고, 임시 저장이 끝날 때(201)까지 기다린다
  const finishStep1AndWaitSave = async (page) => {
    resetDraft();
    await page.goto('/form');
    await uploadPhoto(page);
    await page.getByPlaceholder('예) 20061103').fill('20110315');
    const saved = waitForDraftSave(page);
    await page.getByRole('button', { name: '다음', exact: true }).click();
    expect((await saved).status()).toBe(201);
    await expect(page.getByPlaceholder('예) 부, 모')).toBeVisible();
  };

  test('2단계에서 새로고침하면 1단계로 돌아가지만, 저장된 생년월일은 남아 있다', async ({ page }) => {
    await finishStep1AndWaitSave(page);

    await page.reload();

    await expect(page.getByText('증명사진', { exact: true })).toBeVisible(); // 1단계로 돌아감
    await expect(page.getByPlaceholder('예) 20061103')).toHaveValue(/2011-?03-?15/);
  });

  test('뒤로가기를 누르면 메인으로 나가고, 앞으로가기로 돌아오면 저장된 내용이 남아 있다', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('2027학년도 신입생 모집')).toBeVisible();
    await finishStep1AndWaitSave(page); // 기록: 메인 → 원서 작성

    await page.goBack();
    await expect(page).toHaveURL(/localhost:3000\/$/);
    await expect(page.getByText('2027학년도 신입생 모집')).toBeVisible();

    await page.goForward();
    await expect(page).toHaveURL(/\/form$/);
    await expect(page.getByText('증명사진', { exact: true })).toBeVisible();
    await expect(page.getByPlaceholder('예) 20061103')).toHaveValue(/2011-?03-?15/);
  });
});
