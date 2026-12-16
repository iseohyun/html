// @ts-check
/**
 * 사회 칼럼 「조선의 학문은 왜 바뀌었나」(개론 + 1~7장)가 사이트 안에서 그려지는지 본다.
 * - 사이트맵 「칼럼 > 사회 > 역사」에 여덟 쪽이 모두 들어 있다.
 * - 1280px 에서 모든 장이 16:9 이고, 카드 · 띠 · 시대 칸 안의 글이 칸 밖으로 넘치지 않는다.
 * - 좁은 화면에서는 세로로 쌓인다.
 */
const { test, expect } = require('@playwright/test');

const BASE = '#/column/society/joseon-learning/';
const PAGES = [
  ['intro.html', 5],
  ['ch1.html', 6],
  ['ch2.html', 6],
  ['ch3.html', 7],
  ['ch4.html', 6],
  ['ch5.html', 6],
  ['ch6.html', 6],
  ['ch7.html', 7],
];

async function open(page, file, count) {
  await page.goto('/index.html' + BASE + file);
  await expect(page.locator('article .slides-doc')).toBeVisible();
  await expect(page.locator('.slides-doc .slide')).toHaveCount(count);
}

test('사이트맵 「칼럼 > 사회 > 역사」에 여덟 쪽이 모두 들어 있다', async ({ request }) => {
  const res = await request.get('/hierarchy.json');
  const tree = await res.json();
  const pick = (list, name) => (list || []).find(node => node['주제'] === name);
  const column = pick(tree, '칼럼');
  const society = pick(column && column['목록'], '사회');
  const history = pick(society && society['목록'], '역사');
  const joseon = pick(history && history['목록'], '조선의 학문은 왜 바뀌었나');
  expect(joseon, '칼럼 > 사회 > 역사 > 조선의 학문은 왜 바뀌었나').toBeTruthy();
  expect(joseon['디렉토리']).toBe('joseon-learning/');
  expect(joseon['목록'].map(node => node['파일명'])).toEqual(PAGES.map(([file]) => file));
  for (const [file] of PAGES) {
    const page = await request.get('/column/society/joseon-learning/' + file);
    expect(page.ok(), file).toBeTruthy();
  }
});

for (const [file, count] of PAGES) {
  test(`${file}: 1280px 에서 ${count}장이 16:9 이고 내용이 넘치지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, file, count);
    const report = await page.evaluate(() => Array.from(document.querySelectorAll('.slides-doc .slide')).map(slide => {
      const rect = slide.getBoundingClientRect();
      const clipped = [];
      slide.querySelectorAll('.slide-body, .soc-card, .soc-step, .jn-era > div, .thesis, .thesis-points').forEach(box => {
        const outer = box.getBoundingClientRect();
        box.querySelectorAll('*').forEach(el => {
          const inner = el.getBoundingClientRect();
          if (!inner.width || !inner.height) return;
          if (inner.bottom > outer.bottom + 1 || inner.right > outer.right + 1) {
            clipped.push((box.className || box.tagName) + ' > ' + (el.className || el.tagName) + ' ' + Math.round(inner.bottom - outer.bottom));
          }
        });
      });
      return { ratio: rect.width / rect.height, clipped };
    }));
    expect(report).toHaveLength(count);
    report.forEach((slide, i) => {
      expect(Math.abs(slide.ratio - 16 / 9), `${i + 1}번째 슬라이드 비율`).toBeLessThan(0.02);
      expect(slide.clipped, `${i + 1}번째 슬라이드 넘침`).toEqual([]);
    });
  });
}

test('좁은 화면에서는 16:9 를 풀고 세로로 쌓는다', async ({ page }) => {
  await page.setViewportSize({ width: 420, height: 800 });
  await open(page, 'intro.html', 5);
  const ratio = await page.locator('.slides-doc .slide').first().evaluate(el => {
    const r = el.getBoundingClientRect();
    return r.width / r.height;
  });
  expect(ratio).toBeLessThan(1.2);
});
