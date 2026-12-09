/**
 * @file tests/c-course.spec.js
 * @description 공학 > 프로그래밍 언어 > C (SH Standard 보고서 형식 9개 단원 전체) E2E 검증.
 *   16:9 비율·무클리핑·data-cue 무결성·모바일 반응형·컴팩트 첨부 코드보기·세로 막대(||||||||) 시뮬레이터를 검증한다.
 */
const { test, expect } = require('@playwright/test');

const C_CATEGORY_PATH = '공학 > 프로그래밍 언어 > C';
const C_CHAPTERS = [
  { file: 'start.html', page: 'c-start', title: '환경 설정', slides: 4, hasInlineAtt: false },
  { file: 'helloWorld.html', page: 'c-hello', title: '기본 문법', slides: 3, hasInlineAtt: true },
  { file: 'control.html', page: 'c-control', title: '제어문', slides: 3, hasInlineAtt: true },
  { file: 'function.html', page: 'c-function', title: '함수', slides: 3, hasInlineAtt: true },
  { file: 'pointer.html', page: 'c-pointer', title: '포인터, 구조체', slides: 3, hasInlineAtt: true },
  { file: 'reserved.html', page: 'c-reserved', title: 'C예약어', slides: 3, hasInlineAtt: true },
  { file: 'class.html', page: 'c-class', title: '클래스, 템플릿', slides: 3, hasInlineAtt: true },
  { file: 'exception.html', page: 'c-exception', title: '예외처리, 네임스페이스 외', slides: 3, hasInlineAtt: true },
  { file: 'windows.html', page: 'c-windows', title: '윈도우 프로그래밍', slides: 3, hasInlineAtt: true }
];
const C_TAB_TITLES = C_CHAPTERS.map(c => c.title);

async function goToCChapter(page, file) {
  const meta = C_CHAPTERS.find(c => c.file === file);
  await page.evaluate(f => {
    window.location.hash = `#/engineering/language/C/${f}`;
  }, file);
  await expect(page.locator(`article .slides-doc[data-page="${meta.page}"]`)).toBeVisible();
}

test.describe('C/C++ 강의 전체 검증 (공학 > 프로그래밍 언어 > C)', () => {
  test.beforeEach(async ({ page }) => {
    // 외부 이미지·유튜브·폰트 요청으로 인한 테스트 지연을 막기 위해 로컬 외 요청 차단
    await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, route => route.abort());
    await page.setViewportSize({ width: 1280, height: 800 });
  });

  test('분류 경로, 9개 장 탭, 함수 1p·2p 막대 인디케이터(||||||||), 컴팩트 첨부 코드 높이가 정상 동작한다', async ({ page }) => {
    await page.goto('/index.html');
    await goToCChapter(page, 'function.html');

    await expect(page.locator('#title-container .doc-path-text')).toHaveText(C_CATEGORY_PATH);
    await expect(page.locator('#header-tabs .app-tab')).toHaveText(C_TAB_TITLES);
    await expect(page.locator('#header-tabs .app-tab[aria-selected="true"]')).toHaveText('함수');

    // 1p(#fn-dots)와 2p(#cs-dots) 모두 원형(.fn-dot) 없이 세로 막대(.cs-bar)만 사용하며 활성 단계 1개만 켜진다
    await expect(page.locator('#fn-s1 .fn-dot, #fn-s2 .fn-dot')).toHaveCount(0);
    await expect(page.locator('#fn-dots .cs-bar')).toHaveCount(8);
    await expect(page.locator('#cs-dots .cs-bar')).toHaveCount(14);

    await page.locator('#fn-dots .cs-bar[data-step="4"]').click();
    await expect(page.locator('#fn-sim-step-label')).toHaveText('STEP 5 / 8');
    await expect(page.locator('#fn-dots .cs-bar.is-on')).toHaveCount(1);

    // 첨부(<details>) 펼쳤을 때 코드보기 줄 높이가 과도하지 않고 컴팩트한지 검증
    const syntaxDetails = page.locator('#fn-s1 .c-slide-att details').nth(1);
    await syntaxDetails.locator('summary').click();
    await expect(syntaxDetails).toHaveJSProperty('open', true);

    const codeMetrics = await page.evaluate(() => {
      const pre = document.querySelector('#fn-s1 .c-slide-att details[open] pre');
      const rect = pre.getBoundingClientRect();
      return { height: rect.height, lines: pre.textContent.trim().split('\n').length };
    });
    // 4줄 코드 블록 전체 높이가 100px 이하로 컴팩트하게 그려져야 한다 (기존 ~170px 대비 대폭 축소)
    expect(codeMetrics.height / Math.max(1, codeMetrics.lines)).toBeLessThan(24);
  });

  test('9개 단원 전체 슬라이드가 1280px 16:9 무클리핑·data-cue 무결성·420px 반응형을 만족한다', async ({ page }) => {
    const runtimeErrors = [];
    const hljsWarnings = [];
    page.on('pageerror', err => runtimeErrors.push(err.message));
    page.on('console', msg => {
      if (msg.text().includes('unescaped HTML')) hljsWarnings.push(msg.text());
    });

    await page.goto('/index.html');

    for (const ch of C_CHAPTERS) {
      await page.setViewportSize({ width: 1280, height: 800 });
      await goToCChapter(page, ch.file);
      await expect(page.locator('#title-container .doc-path-text')).toHaveText(C_CATEGORY_PATH);

      // 슬라이드 및 첨부 내부에 h1/h2 가 없어 목차가 오염되지 않아야 한다
      await expect(page.locator('.slides-doc .slide h1, .slides-doc .slide h2, .slides-doc .l-att h1, .slides-doc .l-att h2, .slides-doc .c-slide-att h1, .slides-doc .c-slide-att h2')).toHaveCount(0);

      const desktopReport = await page.evaluate(hasInlineAtt => {
        return Array.from(document.querySelectorAll('.slides-doc > section')).map(sec => {
          const slide = sec.querySelector('.slide');
          const body = sec.querySelector('.slide-body');
          const sr = slide.getBoundingClientRect();
          const clipped = [];
          sec.querySelectorAll('.slide-body *').forEach(el => {
            if (el.closest('.l-cue-hooks, .fn-cue-hooks') || el.hidden || el.closest('[hidden]')) return;
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden') return;
            const r = el.getBoundingClientRect();
            if (!r.width && !r.height) return;
            if (
              r.bottom > sr.bottom + 2 ||
              r.right > sr.right + 2 ||
              r.left < sr.left - 2 ||
              r.top < sr.top - 2
            ) {
              clipped.push(`${el.tagName.toLowerCase()}.${String(el.className).replace(/\s+/g, '.')}`);
            }
          });
          const missingCues = [];
          sec.querySelectorAll('.script [data-cue]').forEach(node => {
            node.dataset.cue.trim().split(/\s+/).forEach(tok => {
              if (!tok) return;
              const key = tok.split(':')[0];
              if (!sec.querySelector(`.slide [data-key~="${CSS.escape(key)}"]`)) missingCues.push(key);
            });
          });
          const dotCircles = sec.querySelectorAll('.slide .l-dot, .slide .fn-dot').length;
          return {
            id: sec.id,
            ratio: sr.width / sr.height,
            bodyFits: body.scrollHeight <= body.clientHeight + 2,
            clipped: clipped.slice(0, 5),
            missingCues,
            dotCircles,
            hasScript: sec.querySelectorAll('.script p:not(.meta)').length > 0,
            hasAttachment: !hasInlineAtt || sec.querySelectorAll('.l-att > details, .c-slide-att > details').length > 0
          };
        });
      }, ch.hasInlineAtt);

      expect(desktopReport, `${ch.file} 슬라이드 개수`).toHaveLength(ch.slides);
      for (const s of desktopReport) {
        expect(Math.abs(s.ratio - 16 / 9), `${ch.file}#${s.id} 16:9 비율`).toBeLessThan(0.02);
        expect(s.bodyFits, `${ch.file}#${s.id} 본문 높이 초과 없음`).toBe(true);
        expect(s.clipped, `${ch.file}#${s.id} 내부 클리핑 없음`).toEqual([]);
        expect(s.missingCues, `${ch.file}#${s.id} data-cue 대상 누락 없음`).toEqual([]);
        expect(s.dotCircles, `${ch.file}#${s.id} 원형 번호 대신 막대 인디케이터 사용`).toBe(0);
        expect(s.hasScript, `${ch.file}#${s.id} 스크립트 존재`).toBe(true);
        expect(s.hasAttachment, `${ch.file}#${s.id} 첨부(<details>) 존재`).toBe(true);
      }

      // 시뮬레이터 막대(.l-bar / .cs-bar)가 있는 모든 슬라이드에서 모든 단계 클릭 시 활성 막대 1개 유지 및 무클리핑 확인
      const barGroups = page.locator('.slides-doc .l-bars, .slides-doc .cs-bars');
      const groupCount = await barGroups.count();
      for (let g = 0; g < groupCount; g++) {
        const grp = barGroups.nth(g);
        const bars = grp.locator('.l-bar, .cs-bar');
        const bCount = await bars.count();
        expect(bCount, `${ch.file} 시뮬레이터 최소 단계 수`).toBeGreaterThanOrEqual(4);
        // 마지막 단계 점프 후 단일 하이라이트 및 슬라이드 경계 적합성 확인
        await bars.nth(bCount - 1).click();
        await expect(grp.locator('.is-on')).toHaveCount(1);
        const fitsLast = await grp.evaluate(el => {
          const slide = el.closest('.slide');
          const body = el.closest('.slide-body');
          return body.scrollHeight <= body.clientHeight + 2 && slide.getBoundingClientRect().height > 0;
        });
        expect(fitsLast, `${ch.file} 시뮬레이터#${g + 1} 마지막 단계 무클리핑`).toBe(true);
      }

      // 좁은 화면(420px): 가로 스크롤 없음
      await page.setViewportSize({ width: 420, height: 800 });
      const overflowsX = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      expect(overflowsX, `${ch.file} 420px 가로 넘침 없음`).toBe(false);
    }

    expect(hljsWarnings, 'Highlight.js 이스케이프 경고 0건').toEqual([]);
    expect(runtimeErrors, '런타임 JS 에러 0건').toEqual([]);
  });
});
