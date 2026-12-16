// @ts-check
/**
 * 사회 칼럼 「법에 대한 느낌과 실제」가 사이트 안에서 그려지는지 본다.
 * - 사이트맵 「칼럼 > 사회」에 항목이 있다.
 * - 1280px 에서 여덟 장이 모두 16:9 이고, 카드·띠 안의 글이 칸 밖으로 넘치지 않는다.
 * - 좁은 화면에서는 세로로 쌓인다.
 */
const { test, expect } = require('@playwright/test');

const HASH = '#/column/society/law-and-feeling.html';

async function open(page) {
  // 고쳐 쓴 글로 바꿀 때까지 개발중으로 숨겨 둔 칼럼이라, 관리자처럼 개발중 문서를 보이게 한 뒤 연다
  await page.goto('/index.html');
  await page.waitForFunction(() => window.SiteModules && window.SiteModules.Hierarchy && Boolean(window.SiteModules.hierarchyListCached));
  await page.evaluate(() => window.SiteModules.Hierarchy.setShowDev(true));
  await page.evaluate(hash => { window.location.hash = hash; }, HASH);
  await expect(page.locator('article .slides-doc')).toBeVisible();
  await expect(page.locator('.slides-doc .slide')).toHaveCount(8);
}

test('사이트맵 「칼럼 > 사회」에 새 칼럼이 들어 있다', async ({ request }) => {
  const res = await request.get('/hierarchy.json');
  const text = await res.text();
  expect(text).toContain('"파일명": "law-and-feeling.html"');
  expect(text).toContain('"주제": "법에 대한 느낌과 실제"');
});

test('1280px 에서 여덟 장이 16:9 이고 내용이 넘치지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const report = await page.evaluate(() => Array.from(document.querySelectorAll('.slides-doc .slide')).map(slide => {
    const rect = slide.getBoundingClientRect();
    const clipped = [];
    slide.querySelectorAll('.slide-body, .soc-card, .soc-step, .thesis, .thesis-points').forEach(box => {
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
  expect(report).toHaveLength(8);
  report.forEach((slide, i) => {
    expect(Math.abs(slide.ratio - 16 / 9), `${i + 1}장 비율`).toBeLessThan(0.02);
    expect(slide.clipped, `${i + 1}장 넘침`).toEqual([]);
  });
});

test('좁은 화면에서는 16:9 를 풀고 세로로 쌓는다', async ({ page }) => {
  await page.setViewportSize({ width: 420, height: 800 });
  await open(page);
  const ratio = await page.locator('.slides-doc .slide').first().evaluate(el => {
    const r = el.getBoundingClientRect();
    return r.width / r.height;
  });
  expect(ratio).toBeLessThan(1.2);
});
