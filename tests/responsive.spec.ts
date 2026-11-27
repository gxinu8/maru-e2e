import { test, expect } from './fixtures';

// 창을 좁혔을 때(노트북 화면 분할 등) 내용이 오른쪽으로 잘리지 않는지 확인한다
// 처음엔 '가로 스크롤 너비'로 쟀지만, 이 사이트는 넘친 부분을 스크롤 없이 잘라 버려서 0px로 나왔다.
// 그래서 '화면 안 요소 중 오른쪽 끝이 가장 먼 것'이 창 너비를 넘는지 재고, 그 요소가 무엇인지도 출력한다
test.describe('좁은 화면 (가로 735px)', () => {
  test.use({ viewport: { width: 735, height: 900 } });

  const pages = [
    { path: '/', name: 'main' },
    { path: '/login', name: 'login' },
  ];

  for (const { path, name } of pages) {
    test(`${path} 화면 내용이 오른쪽으로 잘리지 않는다`, async ({ page }) => {
      if (path === '/') {
        test.fail(true, 'F-03: 좁은 창에서 메인 화면 오른쪽 내용(제목, 일정 목록, 메뉴)이 잘려 보이지 않음');
      }
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await page.screenshot({ path: `evidence/F-03/narrow-735-${name}.png`, fullPage: true });

      const result = await page.evaluate(() => {
        const width = document.documentElement.clientWidth;
        let max = { right: 0, desc: '' };
        // 그림(SVG) 안쪽 요소는 그림 밖으로 그려지지 않으므로 제외한다
        for (const el of document.querySelectorAll('body *:not(svg *)')) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0 && r.right > max.right) {
            const text = (el.textContent || '').trim().slice(0, 20);
            const cls = typeof el.className === 'string' ? el.className.split(' ')[0] : '';
            max = { right: r.right, desc: `<${el.tagName.toLowerCase()} class="${cls}"> "${text}"` };
          }
        }
        return { cut: Math.round(max.right - width), farthest: max.desc };
      });
      console.log(`[F-03] ${path} 창 밖으로 나간 너비: ${result.cut}px / 가장 오른쪽 요소: ${result.farthest}`);
      expect(result.cut).toBeLessThanOrEqual(0);
    });
  }
});
