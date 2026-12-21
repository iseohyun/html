/**
 * @file tests/narrow-screen-boxes.spec.js
 * @description 좁은 화면(600px 이하)에서는 본문 안에 상자를 겹치지 않는다 (WebApp Common GUI 「본문 안에 상자를 겹치지 않기」).
 *   - 전체 설정 · 단축키 페이지의 줄 묶음(.set-card): 테두리 · 바탕 · 양옆 안쪽 여백 · 둥근 모서리를 걷고 본문 폭을 다 쓴다.
 *     문서 맨 앞에 있어 윗선은 제목 밑줄에 맡기고 아랫선만 남는다
 *   - 견본(구조 탭)의 줄 묶음도 같은 규칙을 따르고, 앞에 글이 있으므로 위아래 선이 모두 남는다
 *   - 사이트 본문의 상자(지도 노트 · 회색 상자 · 요약 점선 상자 · 마크다운 인용 · 자동 개론 카드 · 항목 카드 ·
 *     프로젝트 탭 묶음 · 강의 첨부 · 초등 수학 예제 · 견본 글 상자)도 같은 규칙으로 걷고, 표 · 문단은 양옆 바깥 여백을 뺀다
 *   - 코드 상자는 상자를 두고 바깥 여백 · 줄 번호 표의 테두리만 걷는다. 명령 창 · 경고 상자는 그대로
 *   - 넓은 화면(601px 이상)에서는 지금처럼 상자로 보인다. 어두운 테마에서도 바탕이 남지 않는다
 */
const { test, expect } = require('@playwright/test');

// 줄 묶음의 테두리 · 안쪽 여백 · 모서리 · 바탕, 그리고 본문(article) 양옆과의 틈
async function cardBox(page, selector) {
  return page.locator(selector).first().evaluate(card => {
    const article = document.querySelector('#app-main > article');
    const cs = getComputedStyle(card);
    const a = article.getBoundingClientRect();
    const c = card.getBoundingClientRect();
    return {
      border: [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].join(' '),
      padSides: cs.paddingLeft + ' ' + cs.paddingRight,
      radius: cs.borderTopLeftRadius,
      bg: cs.backgroundColor,
      gapLeft: Math.round(c.left - a.left),
      gapRight: Math.round(a.right - c.right)
    };
  });
}

const TRANSPARENT = 'rgba(0, 0, 0, 0)';

test.describe('좁은 화면: 본문 안에 상자를 겹치지 않기', () => {
  for (const doc of [
    { hash: '#/settings.html', name: '전체 설정' },
    { hash: '#/settings-keys.html', name: '단축키' }
  ]) {
    test(`${doc.name}: 600px 이하에서는 줄 묶음의 상자를 걷고 아랫선만 남기며, 601px 이상에서는 카드로 보인다`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/index.html' + doc.hash);
      await expect(page.locator('.set-card')).toBeVisible();

      const narrow = await cardBox(page, '.set-card');
      expect(narrow).toEqual({ border: '0px 0px 1px 0px', padSides: '0px 0px', radius: '0px', bg: TRANSPARENT, gapLeft: 0, gapRight: 0 });

      await page.setViewportSize({ width: 600, height: 844 });
      expect((await cardBox(page, '.set-card')).border).toBe('0px 0px 1px 0px');

      await page.setViewportSize({ width: 601, height: 844 });
      const wide = await cardBox(page, '.set-card');
      expect(wide.border).toBe('1px 1px 1px 1px');
      expect(wide.padSides).toBe('16px 16px');
      expect(wide.radius).toBe('12px');
      expect(wide.bg).not.toBe(TRANSPARENT);
    });
  }

  test('견본(구조 탭): 좁은 화면에서는 줄 묶음의 위아래 선만 남고, 넓은 화면에서는 카드로 보인다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/index.html#/sh-standard/webapp-common-gui/architecture.html');
    await expect(page.locator('.cg-doc[data-cg-ready="1"]')).toBeVisible();

    const narrow = await cardBox(page, '#arch-demo .set-card');
    expect(narrow).toEqual({ border: '1px 0px 1px 0px', padSides: '0px 0px', radius: '0px', bg: TRANSPARENT, gapLeft: 0, gapRight: 0 });

    await page.setViewportSize({ width: 1280, height: 800 });
    const wide = await cardBox(page, '#arch-demo .set-card');
    expect(wide.border).toBe('1px 1px 1px 1px');
    expect(wide.padSides).toBe('16px 16px');
    expect(wide.bg).not.toBe(TRANSPARENT);
  });
});

// 상자 하나의 모양: 테두리(위 오른쪽 아래 왼쪽) · 양옆 바깥 여백 · 양옆 안쪽 여백 · 모서리 · 바탕이 비었는지
async function boxOf(page, selector) {
  return page.locator(selector).first().evaluate(el => {
    const cs = getComputedStyle(el);
    return {
      border: [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].join(' '),
      marginSides: cs.marginLeft + ' ' + cs.marginRight,
      padSides: cs.paddingLeft + ' ' + cs.paddingRight,
      radius: cs.borderTopLeftRadius,
      clear: cs.backgroundColor === 'rgba(0, 0, 0, 0)'
    };
  });
}

const SETTINGS_MD = '#/sh-standard/webapp-common-gui/rules/settings.md';
const VM_STORY = '#/column/ai/where-we-go/vm-story.html';
const C_POINTER = '#/engineering/language/C/pointer.html';
const CG_READY = '.cg-doc[data-cg-ready="1"]';

// narrow: 390px 에서의 모양, wide: 1280px 에서의 모양. same: 두 폭에서 모양이 같아야 하는 상자(그대로 두는 것)이고,
// 값은 스타일이 붙었는지 알아보는 표시. edge: 600px 은 좁은 화면, 601px 은 넓은 화면으로 보는지도 확인
const BOXES = [
  { name: '지도 노트', hash: '#/math/elementary/5-2.html', sel: 'details.teacher-note', edge: true,
    narrow: { border: '1px 0px 1px 0px', padSides: '0px 0px', radius: '0px', clear: true },
    wide: { border: '1px 1px 1px 4px', padSides: '16px 16px', clear: false } },
  { name: '회색 상자', hash: '#/engineering/certificate/ipe/database/database.html', sel: 'div.simple-box',
    narrow: { border: '1px 0px 1px 0px', marginSides: '0px 0px', padSides: '0px 0px', radius: '0px' },
    wide: { border: '1px 1px 1px 1px', marginSides: '10px 10px', radius: '5px' } },
  { name: '요약 점선 상자', hash: '#/math/high/algebra/log.html', sel: 'div.summary',
    narrow: { border: '2px 0px 2px 0px', marginSides: '0px 0px', padSides: '0px 0px' },
    wide: { border: '2px 2px 2px 2px', marginSides: '50px 50px' } },
  { name: '코드 상자(상자는 두고 바깥 여백만 걷음)', hash: '#/engineering/web/CSS/basic.html', sel: 'blockquote:has(pre code.hljs)',
    narrow: { border: '0px 0px 0px 4px', marginSides: '0px 0px', padSides: '12px 12px', clear: false },
    wide: { border: '0px 0px 0px 4px', marginSides: '40px 40px', padSides: '20px 20px', clear: false } },
  { name: '코드 상자 안의 줄 번호 표', hash: '#/engineering/web/CSS/basic.html', sel: 'blockquote table.hljs-ln',
    narrow: { border: '0px 0px 0px 0px' },
    wide: { border: '1px 1px 1px 1px' } },
  { name: '명령 창(그대로)', hash: '#/engineering/tools/git/init.html', sel: 'blockquote.shell',
    same: { clear: false } },
  { name: '마크다운 인용', hash: SETTINGS_MD, sel: 'blockquote.md-quote',
    narrow: { border: '0px 0px 0px 4px', marginSides: '0px 0px', padSides: '12px 0px', radius: '0px', clear: true },
    wide: { marginSides: '40px 40px', padSides: '20px 20px', clear: false } },
  { name: '마크다운 표', hash: SETTINGS_MD, sel: 'table.md-table',
    narrow: { marginSides: '0px 0px' },
    wide: { marginSides: '20px 20px' } },
  { name: '문단', hash: SETTINGS_MD, sel: 'article p:not([class])',
    narrow: { marginSides: '0px 0px' },
    wide: { marginSides: '10px 30px' } },
  { name: '자동 개론 카드', hash: '#/sitemap/공학', sel: 'a.auto-overview-card',
    narrow: { border: '0px 0px 1px 0px', radius: '0px', clear: true },
    wide: { border: '1px 1px 1px 1px', radius: '12px', clear: false } },
  { name: '항목 카드(실선)', hash: VM_STORY, sel: '.slides-doc .note:not(.claude)',
    narrow: { border: '1px 0px 1px 0px', padSides: '0px 0px', radius: '0px', clear: true },
    wide: { border: '1px 1px 1px 1px', padSides: '20px 20px', clear: false } },
  { name: '항목 카드(점선)', hash: VM_STORY, sel: '.slides-doc .note.claude',
    narrow: { border: '1px 0px 1px 0px', padSides: '0px 0px', radius: '0px' },
    wide: { border: '1px 1px 1px 1px', padSides: '20px 20px' } },
  { name: '프로젝트 탭 묶음', hash: '#/promo.html', sel: '.promo-icon-group',
    narrow: { border: '0px 0px 0px 0px', padSides: '0px 0px', radius: '0px', clear: true },
    wide: { border: '1px 1px 1px 1px', radius: '14px', clear: false } },
  { name: '강의 첨부', hash: C_POINTER, sel: '.l-att > details',
    narrow: { border: '1px 0px 1px 0px', radius: '0px', clear: true },
    wide: { border: '1px 1px 1px 1px', radius: '8px', clear: false } },
  { name: '강의 첨부(둘째부터는 윗선 없이 선 하나로 가름)', hash: C_POINTER, sel: '.l-att > details + details',
    narrow: { border: '0px 0px 1px 0px' },
    wide: { border: '1px 1px 1px 1px' } },
  { name: '초등 수학 예제(3학년 1학기)', hash: '#/math/elementary/3-1.html', sel: '.m31-example',
    narrow: { border: '1px 0px 1px 0px', marginSides: '0px 0px', padSides: '0px 0px', clear: true },
    wide: { border: '1px 1px 1px 4px', clear: false } },
  { name: '초등 수학 예제(3학년 2학기)', hash: '#/math/elementary/3-2.html', sel: '.m32-example',
    narrow: { border: '1px 0px 1px 0px', marginSides: '0px 0px', padSides: '0px 0px', clear: true },
    wide: { border: '1px 1px 1px 4px', clear: false } },
  { name: '초등 수학 예제(4학년 2학기)', hash: '#/math/elementary/4-2.html', sel: '.m42-example',
    narrow: { border: '1px 0px 1px 0px', marginSides: '0px 0px', padSides: '0px 0px', clear: true },
    wide: { border: '1px 1px 1px 4px', clear: false } },
  { name: '초등 수학 경고 상자(그대로)', hash: '#/math/elementary/4-2.html', sel: '.m42-warn-box',
    same: { border: '1px 1px 1px 4px' } },
  { name: '견본 글 상자', hash: '#/sh-standard/webapp-common-gui/screen.html', sel: '.cg .port-note', ready: CG_READY,
    narrow: { border: '1px 0px 1px 0px', padSides: '0px 0px', radius: '0px', clear: true },
    wide: { border: '1px 1px 1px 3px', padSides: '14px 14px', clear: false } },
  { name: '견본 알림 글', hash: '#/sh-standard/webapp-common-gui/architecture.html', sel: '.cg .note', ready: CG_READY,
    narrow: { border: '1px 0px 1px 0px', padSides: '0px 0px', radius: '0px' },
    wide: { border: '1px 1px 1px 1px', padSides: '14px 14px' } }
];

test.describe('좁은 화면: 사이트 본문의 상자', () => {
  for (const box of BOXES) {
    const what = box.same ? '두 폭에서 그대로다' : '좁은 화면에서는 상자를 걷고, 넓은 화면에서는 상자로 보인다';
    test(`${box.name}: ${what}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/index.html' + box.hash);
      if (box.ready) await expect(page.locator(box.ready)).toBeVisible();
      await page.locator(box.sel).first().waitFor({ state: 'attached' });

      // 문서의 스타일시트는 문서를 넣은 뒤에 붙으므로 기다리며 읽는다
      await expect.poll(() => boxOf(page, box.sel)).toMatchObject(box.same || box.narrow);

      // 폭을 바꾼 뒤에도 기다리며 읽는다: 자동 개론 카드처럼 바탕색 전환(transition)이 있는 상자는 바로 읽으면 바뀌는 중의 값이 나온다
      if (box.same) {
        const narrow = await boxOf(page, box.sel);
        await page.setViewportSize({ width: 1280, height: 800 });
        await expect.poll(() => boxOf(page, box.sel)).toEqual(narrow);
        return;
      }

      if (box.edge) {
        await page.setViewportSize({ width: 600, height: 844 });
        await expect.poll(() => boxOf(page, box.sel)).toMatchObject(box.narrow);
        await page.setViewportSize({ width: 601, height: 844 });
        await expect.poll(() => boxOf(page, box.sel)).toMatchObject(box.wide);
      }

      await page.setViewportSize({ width: 1280, height: 800 });
      await expect.poll(() => boxOf(page, box.sel)).toMatchObject(box.wide);
    });
  }

  test('코드 상자: 좁은 화면에서는 코드가 상자 폭을 다 쓴다(넓은 화면은 90%)', async ({ page }) => {
    const codeRatio = () => page.locator('blockquote pre:has(code.hljs)').first().evaluate(pre =>
      Math.round(pre.querySelector('code.hljs').getBoundingClientRect().width / pre.getBoundingClientRect().width * 100));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/index.html#/engineering/web/CSS/basic.html');
    await page.locator('blockquote pre code.hljs').first().waitFor({ state: 'attached' });
    await expect.poll(codeRatio).toBe(100);

    await page.setViewportSize({ width: 1280, height: 800 });
    await expect.poll(codeRatio).toBe(90);
  });

  test('어두운 테마: 좁은 화면에서 지도 노트 · 마크다운 인용의 바탕이 남지 않고, 자동 개론의 선은 테마 선 색을 쓴다', async ({ page }) => {
    await page.addInitScript(() => {
      try { localStorage.setItem('iseohyun_settings_v1', JSON.stringify({ theme: 'dark' })); } catch (e) {}
    });
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto('/index.html#/math/elementary/5-2.html');
    await expect(page.locator('html')).toHaveAttribute('data-skin', 'dark');
    await page.locator('details.teacher-note').first().waitFor({ state: 'attached' });
    await expect.poll(() => boxOf(page, 'details.teacher-note')).toMatchObject({ border: '1px 0px 1px 0px', clear: true });

    await page.goto('/index.html' + SETTINGS_MD);
    await page.locator('blockquote.md-quote').first().waitFor({ state: 'attached' });
    await expect.poll(() => boxOf(page, 'blockquote.md-quote')).toMatchObject({ marginSides: '0px 0px', clear: true });

    await page.goto('/index.html#/sitemap/공학');
    await page.locator('.auto-overview-grid').first().waitFor({ state: 'attached' });
    const lines = await page.locator('.auto-overview-grid').first().evaluate(grid => {
      const probe = document.createElement('div');
      probe.style.borderTop = '1px solid var(--line)';
      grid.appendChild(probe);
      const line = getComputedStyle(probe).borderTopColor;
      probe.remove();
      return { grid: getComputedStyle(grid).borderTopColor, card: getComputedStyle(grid.querySelector('a.auto-overview-card')).borderBottomColor, line };
    });
    expect(lines.grid).toBe(lines.line);
    expect(lines.card).toBe(lines.line);
  });
});
