// @ts-check
/**
 * 사회 칼럼 「특수교사 자격해석」가 사이트 안에서 그려지는지 본다.
 * - 사이트맵 「칼럼 > 사회」에 항목이 있다.
 * - 1280px 에서 여덟 장이 모두 16:9 이고, 카드·띠 안의 글이 칸 밖으로 넘치지 않는다.
 * - 좁은 화면에서는 세로로 쌓인다.
 */
const { test, expect } = require('@playwright/test');

const HASH = '#/column/society/special-teacher-license.html';

async function open(page) {
  await page.goto('/index.html' + HASH);
  await expect(page.locator('article .slides-doc')).toBeVisible();
  await expect(page.locator('.slides-doc .slide')).toHaveCount(8);
}

test('사이트맵 「칼럼 > 사회」에 새 칼럼이 들어 있다', async ({ request }) => {
  const res = await request.get('/hierarchy.json');
  const text = await res.text();
  expect(text).toContain('"파일명": "special-teacher-license.html"');
  expect(text).toContain('"주제": "특수교사 자격해석"');
});

test('1280px 에서 여덟 장이 16:9 이고 내용이 넘치지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const report = await page.evaluate(() => Array.from(document.querySelectorAll('.slides-doc .slide')).map(slide => {
    const rect = slide.getBoundingClientRect();
    const clipped = [];
    slide.querySelectorAll('.slide-body, .soc-card, .soc-step, .soc-cert-map, .soc-cert-node, .soc-cert-route, .thesis, .thesis-points').forEach(box => {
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

test('2장 자격 구조도는 경로마다 별표 2 근거를 단다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const map = page.locator('#s2 .soc-cert-map');
  await expect(map.locator('.soc-cert-node')).toHaveCount(6);
  const routes = map.locator('.soc-cert-route');
  await expect(routes).toHaveCount(7);
  for (let i = 0; i < 7; i += 1) {
    await expect(routes.nth(i).locator('a.soc-cite')).toHaveAttribute('href', /law\.go\.kr/);
  }
  // 일반 → 특수로 넘어가는 세 경로는 「조문상 경로」로 표시하고, 4호에는 교육부 해석을 함께 단다
  await expect(map.locator('.soc-cert-route.is-cross .soc-cert-tag')).toHaveCount(3);
  await expect(map.locator('[data-key="s2-x2"] .soc-cert-issue')).toContainText('양성과정');
  await expect(map.locator('[data-key="s2-x2"] .soc-cert-issue a')).toHaveAttribute('href', /교원자격검정령/);
});
