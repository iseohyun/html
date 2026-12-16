// @ts-check
/**
 * 사회 칼럼 연재 「법의 안과 밖」 2장 「법의 의도와 실효성」이 사이트 안에서 그려지는지 본다.
 * - 사이트맵 「칼럼 > 사회 > 법」에 항목이 있다.
 * - 1280px 에서 여덟 장이 모두 16:9 이고, 카드·띠 안의 글이 칸 밖으로 넘치지 않는다.
 * - 스크립트의 소수점 수치가 문장 중간에서 잘리지 않는다.
 * - 좁은 화면에서는 세로로 쌓인다.
 */
const { test, expect } = require('@playwright/test');

const HASH = '#/column/society/minsik-law.html';

async function open(page) {
  await page.goto('/index.html' + HASH);
  await expect(page.locator('article .slides-doc')).toBeVisible();
  await expect(page.locator('.slides-doc .slide')).toHaveCount(8);
}

test('사이트맵 「칼럼 > 사회」의 「법」 묶음에 들어 있다', async ({ request }) => {
  const res = await request.get('/hierarchy.json');
  const list = await res.json();
  const column = list.find(item => item.주제 === '칼럼');
  const society = column.목록.find(item => item.주제 === '사회');
  const series = society.목록.find(item => item.주제 === '법');
  expect(series, '법 묶음').toBeTruthy();
  expect(series.목록.map(item => item.파일명)).toContain('minsik-law.html');
});

test('1280px 에서 여덟 장이 16:9 이고 내용이 넘치지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const report = await page.evaluate(() => Array.from(document.querySelectorAll('.slides-doc .slide')).map(slide => {
    const rect = slide.getBoundingClientRect();
    const clipped = [];
    slide.querySelectorAll('.slide-body, .soc-card, .soc-bar, .slide-legend, .thesis, .thesis-points').forEach(box => {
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

test('스크립트 문장이 소수점에서 잘리지 않는다', async ({ page }) => {
  await open(page);
  // 문장으로 나뉜 뒤, 숫자 바로 뒤의 마침표로 끝나는 문장(예: "6.")이 없어야 한다
  const broken = await page.evaluate(() => Array.from(document.querySelectorAll('.slides-doc .script .sent'))
    .map(sent => sent.textContent.trim())
    .filter(text => /\d\.$/.test(text)));
  expect(broken).toEqual([]);
});

test('장마다 더빙 음원과 단어 타임스탬프가 있고 문장 수가 스크립트와 같다', async ({ page, request }) => {
  await open(page);
  const sections = await page.evaluate(() => Array.from(document.querySelectorAll('.slides-doc section[data-audio]')).map(sec => ({
    audio: sec.getAttribute('data-audio'),
    sents: sec.querySelectorAll('.script > p:not(.meta) .sent').length
  })));
  expect(sections).toHaveLength(8);
  for (const sec of sections) {
    const mp3 = await request.get(sec.audio);
    expect(mp3.status(), sec.audio).toBe(200);
    const cue = await (await request.get(sec.audio.replace(/\.mp3$/, '.tts.json'))).json();
    expect(cue.sentences.length, sec.audio + ' 문장 수').toBe(sec.sents);
  }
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
