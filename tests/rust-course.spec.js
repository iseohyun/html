/**
 * @file tests/rust-course.spec.js
 * @description 공학 > 프로그래밍 언어 > Rust (SH Standard 보고서 형식 6개 단원 · 18개 슬라이드 · 6개 시뮬레이터) 검증.
 *   현재 hierarchy.json 에서 Rust 묶음은 "상태": "개발중" 이므로 비로그인 차단과 관리자(setShowDev) 열람을 모두 검증한다.
 */
const { test, expect } = require('@playwright/test');

const RUST_CATEGORY_PATH = '공학 > 프로그래밍 언어 > Rust';
const RUST_CHAPTERS = [
  { file: 'setup.html', page: 'rust-setup', title: '툴체인과 Cargo' },
  { file: 'syntax.html', page: 'rust-syntax', title: '문법 압축' },
  { file: 'ownership.html', page: 'rust-ownership', title: '소유권과 빌림' },
  { file: 'enums.html', page: 'rust-enums', title: '구조체와 열거형' },
  { file: 'traits.html', page: 'rust-traits', title: '트레이트와 에러 처리' },
  { file: 'concurrency.html', page: 'rust-concurrency', title: '스마트 포인터와 동시성' }
];
const RUST_TAB_TITLES = RUST_CHAPTERS.map(c => c.title);

async function enableDevDocs(page) {
  await page.goto('/index.html');
  await page.waitForFunction(() =>
    window.SiteModules &&
    window.SiteModules.Hierarchy &&
    Boolean(window.SiteModules.hierarchyListCached)
  );
  await page.evaluate(() => {
    window.SiteModules.Hierarchy.setShowDev(true);
  });
}

async function goToRustChapter(page, file) {
  const meta = RUST_CHAPTERS.find(c => c.file === file);
  await page.evaluate(f => {
    window.location.hash = `#/engineering/language/Rust/${f}`;
  }, file);
  await expect(page.locator(`article .slides-doc[data-page="${meta.page}"]`)).toBeVisible();
}

test.describe('Rust 강의 (공학 > 프로그래밍 언어 > Rust)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
  });

  test('비로그인 상태에서는 개발중 안내가 표시되고 사이트맵에 노출되지 않는다', async ({ page }) => {
    await page.goto('/index.html#/engineering/language/Rust/setup.html');
    await expect(page.locator('.error-state-title')).toHaveText('개발 중인 문서입니다');
    await expect(page.locator('article .slides-doc')).toHaveCount(0);

    await page.locator('#nav-sitemap').click();
    await expect(page.locator('#sitemap-tree')).toBeVisible();
    await expect(page.locator('#sitemap-tree a[href="/engineering/language/Rust/setup.html"]')).toHaveCount(0);
  });

  test('개발중 보기 활성화 시 분류 경로, 자동 개론, 6개 장 탭, 계통도 뷰어, 첨부 토글이 정상 동작한다', async ({ page }) => {
    await enableDevDocs(page);

    // 개론 파일이 없는 묶음이므로 자동 개론에서 6개 단원 목록을 보여 준다
    await page.evaluate(() => {
      window.location.hash = '#/sitemap/공학/프로그래밍 언어/Rust';
    });
    await expect(page.locator('article .auto-overview-pages a')).toHaveCount(6);
    await expect(page.locator('article .auto-overview-pages a')).toHaveText(RUST_TAB_TITLES);

    // 1장 진입 및 분류 경로·장 탭 검증
    await goToRustChapter(page, 'setup.html');
    await expect(page.locator('#title-container .doc-path-text')).toHaveText(RUST_CATEGORY_PATH);
    await expect(page.locator('#header-title')).toHaveText('툴체인과 Cargo');
    await expect(page.locator('#header-tabs .app-tab')).toHaveText(RUST_TAB_TITLES);
    await expect(page.locator('#header-tabs .app-tab[aria-selected="true"]')).toHaveText('툴체인과 Cargo');

    // 슬라이드 내부에는 h1/h2 를 두지 않아 목차가 오염되지 않는다
    await expect(page.locator('.slides-doc .slide h1, .slides-doc .slide h2')).toHaveCount(0);
    await expect(page.locator('#toc-tree a')).toHaveCount(4);

    // 1장 1번 슬라이드: data-img(language-lineage-map2.svg) 이미지 크게 보기 단추(.sl-img) 및 대화상자 동작
    await expect(page.locator('#ru1-s1 .slide-frame')).toHaveAttribute('data-img', '/engineering/language/svg/language-lineage-map2.svg');
    const imgBtn = page.locator('#ru1-s1 .sl-img');
    await expect(imgBtn).toBeVisible();
    await imgBtn.click();
    const viewer = page.locator('body > .sl-viewer');
    await expect(viewer).toBeVisible();
    await expect(viewer.locator('.sl-viewer-stage')).toHaveAttribute('data-src', /language-lineage-map2\.svg$/);
    await page.keyboard.press('Escape');
    await expect(page.locator('.sl-viewer')).toHaveCount(0);

    // 보조자료(<details>) 펼침/접힘 동작
    const firstDetails = page.locator('#ru1-s1 .l-att details').first();
    await expect(firstDetails).not.toHaveJSProperty('open', true);
    await firstDetails.locator('summary').click();
    await expect(firstDetails).toHaveJSProperty('open', true);
    await expect(firstDetails.locator('.l-att-body')).toBeVisible();
  });

  test('6개 단원 18개 슬라이드가 1280px 에서 16:9 비율·무클리핑·data-cue 무결성을 만족하고 420px 에서 가로 넘침이 없다', async ({ page }) => {
    const runtimeErrors = [];
    page.on('pageerror', err => runtimeErrors.push(err.message));

    await enableDevDocs(page);

    for (const ch of RUST_CHAPTERS) {
      await page.setViewportSize({ width: 1280, height: 800 });
      await goToRustChapter(page, ch.file);
      await expect(page.locator('#title-container .doc-path-text')).toHaveText(RUST_CATEGORY_PATH);

      const desktopReport = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('.slides-doc section')).map(sec => {
          const slide = sec.querySelector('.slide');
          const body = sec.querySelector('.slide-body');
          const sr = slide.getBoundingClientRect();
          const clipped = [];
          sec.querySelectorAll('.slide-body *').forEach(el => {
            if (el.closest('.l-cue-hooks') || el.hidden || el.closest('[hidden]')) return;
            const r = el.getBoundingClientRect();
            if (!r.width && !r.height) return;
            if (
              r.bottom > sr.bottom + 1.5 ||
              r.right > sr.right + 1.5 ||
              r.left < sr.left - 1.5 ||
              r.top < sr.top - 1.5
            ) {
              clipped.push(`${el.tagName.toLowerCase()}.${el.className}`);
            }
          });
          const missingCues = [];
          sec.querySelectorAll('.script [data-cue]').forEach(node => {
            node.dataset.cue.trim().split(/\s+/).forEach(tok => {
              const key = tok.split(':')[0];
              if (!sec.querySelector(`.slide [data-key="${key}"]`)) missingCues.push(key);
            });
          });
          return {
            id: sec.id,
            ratio: sr.width / sr.height,
            bodyFits: body.scrollHeight <= body.clientHeight + 1,
            clipped,
            missingCues,
            hasScript: sec.querySelectorAll('.script p:not(.meta)').length > 0,
            hasAttachment: sec.querySelectorAll('.l-att > details').length > 0
          };
        });
      });

      expect(desktopReport, `${ch.file} 슬라이드 수`).toHaveLength(3);
      for (const s of desktopReport) {
        expect(Math.abs(s.ratio - 16 / 9), `${ch.file}#${s.id} 16:9 비율`).toBeLessThan(0.02);
        expect(s.bodyFits, `${ch.file}#${s.id} 본문 높이 초과 없음`).toBe(true);
        expect(s.clipped, `${ch.file}#${s.id} 내부 클리핑 없음`).toEqual([]);
        expect(s.missingCues, `${ch.file}#${s.id} data-cue 대상 누락 없음`).toEqual([]);
        expect(s.hasScript, `${ch.file}#${s.id} 발표 스크립트 존재`).toBe(true);
        expect(s.hasAttachment, `${ch.file}#${s.id} 첨부 자료 존재`).toBe(true);
      }

      // 좁은 화면(420px): 가로 스크롤이 생기지 않고 16:9 고정이 풀려 세로로 쌓인다
      await page.setViewportSize({ width: 420, height: 800 });
      const overflowsX = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      expect(overflowsX, `${ch.file} 420px 가로 스크롤 없음`).toBe(false);
    }

    expect(runtimeErrors).toEqual([]);
  });

  test('핵심 인터랙티브 시뮬레이터 6종이 단계 이동·도움말 팝오버·1회 완주 정지 및 페이지 이탈 정리를 수행한다', async ({ page }) => {
    const runtimeErrors = [];
    page.on('pageerror', err => runtimeErrors.push(err.message));

    await enableDevDocs(page);

    // 1) 3장 소유권 Move 시뮬레이터: 팝오버 여닫기 + 1회 자동 실행 후 마지막 단계 정지
    await goToRustChapter(page, 'ownership.html');
    await expect(page.locator('#mv-step-label')).toHaveText('STEP 1 / 6');

    await page.locator('#mv-help-btn').click();
    await expect(page.locator('#mv-help-pop')).toBeVisible();
    await page.locator('#mv-help-close').click();
    await expect(page.locator('#mv-help-pop')).toBeHidden();

    // 4단계(E0382 에러 단계) 점프 확인 후 5단계에서 ▶ 실행 눌러 6단계에서 자동 정지 확인
    await page.locator('#mv-dots button[data-step="3"]').click();
    await expect(page.locator('#mv-step-label')).toHaveText('STEP 4 / 6');
    await expect(page.locator('#mv-badge')).toHaveAttribute('data-tone', 'err');

    await page.locator('#mv-dots button[data-step="4"]').click();
    await page.locator('#mv-play').click();
    await expect(page.locator('#mv-step-label')).toHaveText('STEP 6 / 6', { timeout: 3000 });
    await expect(page.locator('#mv-play')).toHaveText('↻ 다시 실행');

    // 같은 장의 Borrow Checker 시뮬레이터 단계 전환 확인
    await page.locator('#bw-dots button[data-step="2"]').click();
    await expect(page.locator('#bw-step-label')).toHaveText('STEP 3 / 5');
    await expect(page.locator('#bw-badge')).toHaveAttribute('data-tone', 'err');
    await page.locator('#bw-dots button[data-step="4"]').click();
    await expect(page.locator('#bw-step-label')).toHaveText('STEP 5 / 5');
    await expect(page.locator('#bw-badge')).toHaveAttribute('data-tone', 'mut');

    // 2) 나머지 4개 단원의 시뮬레이터 단계 진행 및 슬라이드 경계 적합성 확인
    const otherSims = [
      { file: 'syntax.html', root: '#expr-sim-root', next: '#ex-next', label: '#ex-step-label', endText: 'STEP 6 / 6' },
      { file: 'enums.html', root: '#opt-sim-root', next: '#op-next', label: '#op-step-label', endText: 'STEP 6 / 6' },
      { file: 'traits.html', root: '#res-sim-root', next: '#rs-next', label: '#rs-step-label', endText: 'STEP 6 / 6' },
      { file: 'concurrency.html', root: '#conc-sim-root', next: '#cc-next', label: '#cc-step-label', endText: 'STEP 6 / 6' }
    ];

    for (const sim of otherSims) {
      await goToRustChapter(page, sim.file);
      for (let i = 0; i < 5; i++) {
        await page.locator(sim.next).click();
      }
      await expect(page.locator(sim.label)).toHaveText(sim.endText);
      const fits = await page.evaluate(sel => {
        const rootEl = document.querySelector(sel);
        const slide = rootEl.closest('.slide');
        const body = rootEl.closest('.slide-body');
        const sr = slide.getBoundingClientRect();
        const rr = rootEl.getBoundingClientRect();
        return rr.bottom <= sr.bottom + 1.5 && body.scrollHeight <= body.clientHeight + 1;
      }, sim.root);
      expect(fits, `${sim.file} ${sim.root} 마지막 단계 무클리핑`).toBe(true);
    }

    // 다른 화면(홈)으로 떠날 때 onLeave 정리 후 오류가 남지 않는다
    await page.evaluate(() => { window.location.hash = '#/'; });
    await expect(page.locator('#header-title')).toHaveText('iseohyun.com');
    expect(runtimeErrors).toEqual([]);
  });
});
