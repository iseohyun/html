const { test, expect } = require('@playwright/test');

test.describe('헤더 탭과 홈의 리스트 보기', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
  });

  test('홈은 프로젝트(iseohyun.com)이고, 레일 달력 아이콘으로 이동하면 제목 「일정」에 잔디 · 달력 · 리스트 탭이 나오며, 햄버거 메뉴는 모바일에서만 보인다', async ({ page }) => {
    await page.goto('/index.html');
    const tabs = page.locator('#header-tabs .app-tab');
    await expect(page.locator('#promo-page-wrapper')).toBeVisible();
    await expect(page.locator('#header-title')).toHaveText('iseohyun.com');
    await expect(page.locator('#header-menu-btn')).toBeHidden();
    await expect(page.locator('#header-share-btn')).toBeHidden();
    await expect(tabs).toHaveCount(0);
    await expect(page.locator('#header-filter-btn')).toBeHidden();

    // 레일의 달력 아이콘으로 이동하면 제목은 「일정」, 본문 타이틀은 없고, 기본은 잔디(1년 보기), 헤더 탭은 잔디 · 달력 · 리스트
    await page.locator('#nav-calendar').click();
    await expect(page).toHaveURL(/#\/calendar$/);
    await expect(page.locator('#header-title')).toHaveText('일정');
    await expect(page.locator('#title-container')).toHaveCount(0);
    await expect(tabs).toHaveText(['잔디', '달력', '리스트']);
    await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.year-grass-section').first()).toBeVisible();

    // 잔디 칸을 누르면 그날의 상세 영역이 펼쳐진다
    const activeDay = page.locator('.year-grass-cell[data-count]:not([data-count="0"])').first();
    await activeDay.click();
    await expect(page.locator('.year-grass-detail:not([hidden])').first()).toBeVisible();

    // 달력(월간) 탭으로 전환
    await tabs.nth(1).click();
    await expect(page).toHaveURL(/#\/calendar\/month$/);
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.update-calendar-table')).toBeVisible();

    // 리스트 탭으로 전환
    await tabs.nth(2).click();
    await expect(page).toHaveURL(/#\/list$/);
    await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('table.list-data-table')).toBeVisible();
    await expect(page.locator('.update-calendar-table')).toHaveCount(0);

    // 홈으로 갔다가 레일의 달력 아이콘을 누르면 마지막으로 보던 리스트가 나온다
    await page.locator('#nav-home').click();
    await expect(page.locator('#promo-page-wrapper')).toBeVisible();
    await page.locator('#nav-calendar').click();
    await expect(page).toHaveURL(/#\/list$/);
    await expect(page.locator('table.list-data-table')).toBeVisible();

    // 모바일(600px 이하)에서는 레일이 숨으므로 상단 햄버거 메뉴가 노출된다
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(page.locator('#header-menu-btn')).toBeVisible();
  });

  test('잔디 표준: 상단 설정(요일표시 · 월 표시 · 휴일표시)과 전체·반화면 1~12월 한 줄 / 모바일 1~6 · 7~12 두 줄 배치', async ({ page }) => {
    await page.goto('/index.html#/calendar');
    const firstYear = page.locator('.year-grass-section').first();
    await expect(firstYear).toBeVisible();

    // 전체화면(1280px): 1~12월이 한 줄(.year-grass-half 1개), 가로 스크롤 없음
    await expect(firstYear.locator('.year-grass-half')).toHaveCount(1);
    await expect(firstYear.locator('.year-grass-months span')).toHaveCount(12);
    await expect(firstYear.locator('.year-grass-months')).toContainText('6월');
    const scrollInfo = await firstYear.locator('.year-grass-scroll').evaluate(el => ({ sw: el.scrollWidth, cw: el.clientWidth }));
    expect(scrollInfo.sw).toBeLessThanOrEqual(scrollInfo.cw + 1);

    // 반화면(900px)에서도 1~12월 한 줄
    await page.setViewportSize({ width: 900, height: 800 });
    await expect(firstYear.locator('.year-grass-half')).toHaveCount(1);
    await expect(firstYear.locator('.year-grass-months span')).toHaveCount(12);

    // 상단 설정 메뉴: 요일표시 · 월 표시(체크 해제 시 숫자만) · 휴일표시
    await page.locator('#header-settings-btn').click();
    await expect(page.locator('#header-drop [data-year-setting="showWeekday"]')).toBeChecked();
    await expect(page.locator('#header-drop [data-year-setting="showMonthUnit"]')).toBeChecked();
    await expect(page.locator('#header-drop [data-year-setting="showHoliday"]')).toBeChecked();

    await page.locator('#header-drop [data-year-setting="showWeekday"]').uncheck();
    await expect(firstYear.locator('.year-grass-dows')).toHaveCount(0);

    await page.locator('#header-drop [data-year-setting="showMonthUnit"]').uncheck();
    await expect(firstYear.locator('.year-grass-months span').nth(5)).toHaveText('6');

    await page.locator('#header-drop [data-year-setting="showHoliday"]').uncheck();
    await expect(firstYear.locator('.year-grass-cell[data-holiday="1"]')).toHaveCount(0);

    // 모바일(390px): 1~6월, 7~12월 두 줄로 분할
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(firstYear.locator('.year-grass-half')).toHaveCount(2);
    await expect(firstYear.locator('.year-grass-half').nth(0).locator('.year-grass-months span')).toHaveCount(6);
    await expect(firstYear.locator('.year-grass-half').nth(1).locator('.year-grass-months span')).toHaveCount(6);
  });

  test('지도 예시: 레일 지도 아이콘으로 이동해 양산 → 부산역 → 거제시청 → 통영시장 → 창원실내수영장 노트를 보고 조작한다', async ({ page }) => {
    await page.goto('/index.html');
    await page.locator('#nav-map').click();
    await expect(page).toHaveURL(/#\/map\.html$/);
    await expect(page.locator('#header-title')).toHaveText('지도');
    await expect(page.locator('#title-container')).toHaveCount(0);
    // 지도 사이드바는 「일정 목록」에 일정 제목만 표시(경유지 목록 · 부제 미표시)하며, 지도 준비 완료 39개국(한국 + 해외 38개국 3박 4일)이 나열된다
    await expect(page.locator('#tab-map-plans')).toHaveClass(/active/);
    await expect(page.locator('#panel-title')).toHaveText('일정 목록');
    await expect(page.locator('#tab-map-plans [data-side-stop]')).toHaveCount(0);
    await expect(page.locator('#tab-map-plans .map-side-plan-meta')).toHaveCount(0);
    await expect(page.locator('#tab-map-plans [data-side-plan]')).toHaveCount(39);
    await expect(page.locator('#tab-map-plans [data-side-plan]').first()).toHaveText('부울경 3일 여행 (BYOS 견본)');
    // 해외 나라(일본 · 프랑스) 3박 4일 가상 일정을 고르면 4일 · 7곳 · 3박 숙소로 전환되고 해외 지도 앱 링크는 구글 지도를 쓴다
    await page.locator('#tab-map-plans [data-country="jp"]').click();
    await expect(page.locator('.cg-map-stop')).toHaveCount(7);
    await expect(page.locator('.tl-date-btn strong')).toHaveText(['1일차', '2일차', '3일차', '4일차']);
    await expect(page.locator('.tl-entry-row.is-stay')).toHaveCount(3);
    await expect(page.locator('.tl-entry-row .tl-ico-btn').first()).toHaveAttribute('href', /google\.com\/maps/);
    await page.locator('.tl-entry-row.is-stay .tl-entry-btn').first().click();
    await expect(page.locator('.cg-bs-sheet')).toBeVisible();
    await page.locator('.cg-bs-sheet [data-stay-close]').click();
    await expect(page.locator('.cg-bs-sheet')).toHaveCount(0);
    // 재뽑기 버튼으로 38개국 랜덤 3박 4일 일정을 오류 없이 다시 뽑고, 한국 기본 견본으로 돌아온다
    await page.locator('#tab-map-plans [data-side-reroll]').click();
    await expect(page.locator('#tab-map-plans [data-side-plan]')).toHaveCount(39);
    await expect(page.locator('.tl-date-btn strong')).toHaveText(['1일차', '2일차', '3일차', '4일차']);
    await page.locator('#tab-map-plans [data-side-plan="geoje-3day-demo"]').click();
    await expect(page.locator('.cg-map-stop')).toHaveCount(5);
    await expect(page.locator('#header-action-edit')).toBeVisible();
    await expect(page.locator('#header-action-edit')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#header-share-btn')).toBeVisible();
    // 일정 본문에는 중복 제목("이동 노트 (3일 일정)") · 일차 필터 버튼 · 공유 바를 두지 않는다(상단 헤더에서 지원)
    await expect(page.locator('.map-notes-head')).toHaveCount(0);
    await expect(page.locator('#map-notes-heading')).toHaveCount(0);
    await expect(page.locator('#map-day-tabs')).toHaveCount(0);
    await expect(page.locator('.map-byos-bar')).toHaveCount(0);

    // 상단 헤더 공유 버튼을 누르면 표준 공유 서랍(원본 사용자 타이틀 · 공유방식 링크/파일복사 · 100% 폭 공유/취소)이 열린다
    await page.locator('#header-share-btn').click();
    await expect(page.locator('#map-share-sheet')).toBeVisible();
    // 원본 사용자 미등록(비로그인) 시 「사용자: 이름없음」 표시, 불필요한 장문 설명/소제목 미노출
    await expect(page.locator('#share-owner-login')).toHaveText('사용자: 이름없음');
    await expect(page.locator('#share-uplink-actions')).toBeHidden();
    await expect(page.locator('#map-share-sheet')).not.toContainText('공유하기 (BYOS)');
    await expect(page.locator('#map-share-sheet')).not.toContainText('전달 시점의 스냅샷');
    // 첫 번째 항목 공유방식(링크/파일복사) 및 방식별 설명 · 조건부 항목(유효기간 · 받는 사람)
    await expect(page.locator('#map-share-sheet [data-share-mode]')).toHaveText(['링크', '파일복사']);
    await expect(page.locator('#share-mode-desc')).toHaveText('사후 편집이 서로에게 업데이트 됩니다.');
    await expect(page.locator('#map-share-sheet [data-exp-chip]')).toHaveText(['1일', '7일', '30일', '끝날']);
    await expect(page.locator('#share-expiry-date')).toBeVisible();
    await expect(page.locator('#share-who-lbl')).toBeVisible();
    await expect(page.locator('#share-date-from')).toBeVisible();
    await expect(page.locator('#share-date-to')).toBeVisible();
    // 파일복사 선택 시 설명 변경 + 유효기간(기간) · 받는 사람 숨김
    await page.locator('[data-share-mode="file"]').click();
    await expect(page.locator('#share-mode-desc')).toHaveText('독립적인 일정으로 파일이 전달됩니다.');
    await expect(page.locator('#share-expiry-date')).toBeHidden();
    await expect(page.locator('#share-who-lbl')).toBeHidden();
    await expect(page.locator('#share-date-from')).toBeVisible();
    // 다시 링크 선택 시 복원 + 구글 계정 지정 유효성 검사
    await page.locator('[data-share-mode="link"]').click();
    await expect(page.locator('#share-expiry-date')).toBeVisible();
    await page.locator('[data-share-aud="emails"]').click();
    await expect(page.locator('#share-emails-input')).toBeVisible();
    await expect(page.locator('#share-sheet-submit')).toBeDisabled();
    await page.locator('[data-share-aud="anyone"]').click();
    await expect(page.locator('#share-sheet-submit')).toBeEnabled();
    // 가장 아래 행: 공유 · 취소 2개 버튼이 가로 폭 100%를 균등하게 채운다
    await expect(page.locator('.cg-sh-footer-actions button')).toHaveText(['공유', '취소']);
    const footerGeom = await page.evaluate(() => {
      const sheet = document.getElementById('map-share-sheet');
      const cs = getComputedStyle(sheet);
      const innerW = sheet.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const row = sheet.querySelector('.cg-sh-footer-actions');
      const [b1, b2] = [...row.querySelectorAll('button')].map((b) => b.getBoundingClientRect().width);
      return { innerW, rowW: row.getBoundingClientRect().width, b1, b2 };
    });
    expect(Math.abs(footerGeom.rowW - footerGeom.innerW)).toBeLessThan(3);
    expect(Math.abs(footerGeom.b1 - footerGeom.b2)).toBeLessThan(2);
    // 「사용자: 이름없음」 클릭 시 공유 서랍이 닫히고 로그인 창으로 유도한다
    await page.locator('#share-owner-login').click();
    await expect(page.locator('#map-share-sheet')).toHaveCount(0);
    await expect(page.locator('#contact-popover')).toBeVisible();
    await page.locator('#contact-close-btn').click();
    // 다시 열어 취소 버튼으로 닫힘 확인
    await page.locator('#header-share-btn').click();
    await expect(page.locator('#map-share-sheet')).toBeVisible();
    await page.locator('#share-sheet-cancel').click();
    await expect(page.locator('#map-share-sheet')).toHaveCount(0);

    // 5개 경유 지점이 지도 핀(.cg-map-stop)과 plans 2줄 세로 타임라인(.tl-wrap) · 범례에 표시된다
    await expect(page.locator('.cg-map-stop')).toHaveCount(5);
    await expect(page.locator('#map-demo-legend [data-legend-day] span')).toHaveText(['1일차', '2일차', '3일차']);
    await expect(page.locator('.tl-date-btn strong')).toHaveText(['1일차', '2일차', '3일차']);
    await expect(page.locator('.tl-day-summary')).toHaveText([
      '양산 → 부산역 → 거제시청',
      '거제시청 → 통영시장',
      '통영시장 → 창원실내수영장',
    ]);
    // 세로 지역명 · 이동 요약 · 아이콘 전용 지도/편집 버튼 · 날짜 접기/펼치기 · 상단 헤더 편집 모드 토글 및 인라인 편집 확인
    expect(await page.locator('.tl-area-label').count()).toBeGreaterThan(0);
    await expect(page.locator('.tl-move-row')).toHaveCount(4);
    await expect(page.locator('.tl-ico-btn svg.ico').first()).toBeVisible();
    await page.locator('[data-toggle-day="1"]').click();
    await expect(page.locator('[data-toggle-day="1"]')).toHaveAttribute('aria-expanded', 'false');
    await page.locator('[data-toggle-day="1"]').click();
    await expect(page.locator('[data-toggle-day="1"]')).toHaveAttribute('aria-expanded', 'true');
    // 읽기 모드에서는 각 행 편집 버튼과 하단 숨기기/삭제 영역이 노출되지 않으며, 편집 모드를 켜야 노출된다
    await expect(page.locator('[data-edit-key="1:yangsan"]')).toHaveCount(0);
    await expect(page.locator('#map-danger-zone')).toBeHidden();
    await page.locator('#header-action-edit').click();
    await expect(page.locator('#header-action-edit')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('[data-edit-key="1:yangsan"]').click();
    await expect(page.locator('.tl-editor-row')).toBeVisible();
    await page.locator('[data-cancel-edit]').click();
    await expect(page.locator('.tl-editor-row')).toHaveCount(0);

    // 편집 모드 하단: 「일정 숨기기」 토글 및 빨간색 「일정 삭제」(제목 재입력 확인)
    await expect(page.locator('#map-danger-zone')).toBeVisible();
    await expect(page.locator('#map-plan-hide-btn')).toHaveText('일정 숨기기');
    await expect(page.locator('#map-plan-delete-btn')).toHaveClass(/btn-danger/);
    await page.locator('#map-plan-hide-btn').click();
    await expect(page.locator('#map-plan-hide-btn')).toHaveText('일정 다시 보이기');
    await page.locator('#map-plan-hide-btn').click();
    await expect(page.locator('#map-plan-hide-btn')).toHaveText('일정 숨기기');

    await page.locator('#map-plan-delete-btn').click();
    await expect(page.locator('#map-delete-confirm')).toBeVisible();
    await expect(page.locator('#map-delete-confirm-btn')).toBeDisabled();
    await page.locator('#map-delete-input').fill('잘못된 제목');
    await expect(page.locator('#map-delete-confirm-btn')).toBeDisabled();
    await page.locator('#map-delete-input').fill('부울경 3일 여행 (BYOS 견본)');
    await expect(page.locator('#map-delete-confirm-btn')).toBeEnabled();
    await page.locator('#map-delete-confirm-btn').click();
    await expect(page.locator('.map-empty-plan')).toBeVisible();
    await expect(page.locator('.cg-map-stop')).toHaveCount(0);
    await expect(page.locator('#header-action-edit')).toHaveAttribute('aria-pressed', 'false');
    await page.locator('#map-restore-demo-btn').click();
    await expect(page.locator('.cg-map-stop')).toHaveCount(5);

    // 상단 헤더 필터 패널에서 일차를 고르면 해당 일차 외 경로가 흐려지고 필터 점이 켜진다
    await expect(page.locator('#header-filter-btn')).toBeVisible();
    await page.locator('#header-filter-btn').click();
    await page.locator('[data-hdr-day="2"]').click();
    await expect(page.locator('#header-filter-dot')).toBeVisible();
    await expect(page.locator('.tl-date-row')).toHaveCount(1);
    await expect(page.locator('.cg-map-stop.cg-map-dim')).toHaveCount(3);
    await page.locator('[data-hdr-day="0"]').click();
    await expect(page.locator('#header-filter-dot')).toBeHidden();
    await page.locator('#header-filter-btn').click();

    // 표준 리모컨 순서: 잠금 · 크게보기 · hr · 초기화 · 레이어 · 설정 · hr · 재생 (확대·축소 버튼 없음)
    const ctlIds = await page.locator('.cg-map-controls > button.cg-map-ctl').evaluateAll(els => els.map(e => e.id));
    expect(ctlIds).toEqual(['map-btn-lock', 'map-btn-full', 'map-btn-reset', 'map-btn-layer', 'map-btn-settings', 'map-btn-play']);
    await expect(page.locator('.cg-map-ctl svg.ico')).toHaveCount(6);
    await expect(page.locator('#map-btn-lock')).toHaveAttribute('aria-pressed', 'false');

    // 지도 타이틀바: 기본 켜기, 앞/뒤로 가기 버튼으로 일정 이동, 상단 설정에서 켜고 끔
    await expect(page.locator('#map-titlebar')).toBeVisible();
    await expect(page.locator('#map-tb-main')).toContainText('양산');
    await page.locator('#map-tb-next').click();
    await expect(page.locator('#map-tb-main')).toContainText('부산역');
    await page.locator('#map-tb-prev').click();
    await expect(page.locator('#map-tb-main')).toContainText('양산');

    // 지점을 누르면 해당 핀과 노트가 선택되고, 숙소(거제시청)는 하단 서랍(BottomSheet)이 열린다
    await page.locator('[data-select-stop="geoje-city-hall"]').first().click();
    await expect(page.locator('.cg-map-stop[data-stop-id="geoje-city-hall"]')).toHaveClass(/is-on/);
    const staySheet = page.locator('.cg-bs-sheet');
    await expect(staySheet).toBeVisible();
    await expect(staySheet).toContainText('거제시청 오션뷰 스테이 (가상 숙소)');
    await expect(staySheet).toContainText('AGD-2026-1221-8842');
    await staySheet.locator('[data-grip]').click();
    await expect(staySheet).toHaveClass(/is-full/);
    await expect(staySheet.locator('[data-stay-pin-val]')).toHaveText('••••');
    await staySheet.locator('[data-stay-pin-toggle]').click();
    await expect(staySheet.locator('[data-stay-pin-val]')).toHaveText('4910');
    await staySheet.locator('[data-stay-close]').click();
    await expect(staySheet).toHaveCount(0);

    // 휠 확대 · 최초 보기보다 더 축소(zoom < 1) 시에도 지도 레이블 화면 크기는 일정하게 유지된다(표준)
    const beforeVb = await page.locator('#map-demo-svg').getAttribute('viewBox');
    const lblH0 = await page.locator('.cg-map-stop-label').first().evaluate(el => el.getBoundingClientRect().height);
    await page.locator('#map-demo-svg').dispatchEvent('wheel', { deltaY: -120 });
    await page.locator('#map-demo-svg').dispatchEvent('wheel', { deltaY: -120 });
    const zoomedInVb = await page.locator('#map-demo-svg').getAttribute('viewBox');
    expect(zoomedInVb).not.toBe(beforeVb);
    const lblHIn = await page.locator('.cg-map-stop-label').first().evaluate(el => el.getBoundingClientRect().height);
    expect(Math.abs(lblHIn - lblH0)).toBeLessThan(2);
    await page.locator('#map-btn-reset').click();
    expect(await page.locator('#map-demo-svg').getAttribute('viewBox')).toBe(beforeVb);
    await page.locator('#map-demo-svg').dispatchEvent('wheel', { deltaY: 120 });
    await page.locator('#map-demo-svg').dispatchEvent('wheel', { deltaY: 120 });
    const zoomedOutVb = await page.locator('#map-demo-svg').getAttribute('viewBox');
    expect(Number(zoomedOutVb.split(' ')[2])).toBeGreaterThan(Number(beforeVb.split(' ')[2]));
    const lblHOut = await page.locator('.cg-map-stop-label').first().evaluate(el => el.getBoundingClientRect().height);
    expect(Math.abs(lblHOut - lblH0)).toBeLessThan(2);
    // 일정 크기 이상 축소하면 도로 배경(.cg-map-road)은 표시하지 않는다(표준)
    for (let i = 0; i < 6; i++) await page.locator('#map-demo-svg').dispatchEvent('wheel', { deltaY: 120 });
    await expect(page.locator('.cg-map-road')).toHaveCount(0);
    // 축소 시 행정 지도명(.cg-map-label)은 다른 행정 지도명이나 플랜 이름표(.cg-map-stop-label)와 겹치지 않는다(우선 회피 · 불가 시 생략)
    const overlapCount = await page.evaluate(() => {
      const rectsOf = (sel) => [...document.querySelectorAll(sel)]
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0);
      const admins = rectsOf('#map-demo-svg .cg-map-label');
      const stops = rectsOf('#map-demo-svg .cg-map-stop-label');
      const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      let clashes = 0;
      for (let i = 0; i < admins.length; i++) {
        for (let j = i + 1; j < admins.length; j++) if (hit(admins[i], admins[j])) clashes++;
        for (let k = 0; k < stops.length; k++) if (hit(admins[i], stops[k])) clashes++;
      }
      return clashes;
    });
    expect(overlapCount).toBe(0);
    await page.locator('#map-btn-reset').click();
    expect(await page.locator('#map-demo-svg').getAttribute('viewBox')).toBe(beforeVb);

    // 레이어 표시: 누름과 동시에 행정구역도 ↔ 위성지도 즉시 전환 (팝오버 없음)
    await expect(page.locator('#map-pop-layer')).toHaveCount(0);
    await expect(page.locator('#map-btn-layer')).toHaveAttribute('aria-pressed', 'false');

    // 설정 팝오버: 도로 표시 0 · 1 · 2 원형 아이콘만 표시(숨김 등 텍스트 없음) 및 범례 토글
    await page.locator('#map-btn-settings').click();
    await expect(page.locator('#map-pop-settings')).toBeVisible();
    await expect(page.locator('#map-pop-settings .cg-map-pop-circle')).toHaveText(['0', '1', '2']);
    await page.locator('[data-road-level="2"]').click();
    await expect(page.locator('[data-road-level="2"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#map-chk-legend').uncheck();
    await expect(page.locator('#map-demo-legend')).toBeHidden();

    // z-index 격리 체크리스트: 지도 카드 · 본체가 isolation: isolate로 가둬지고 리모컨 · 범례 z-index < 60(--z-header)
    const zInfo = await page.evaluate(() => {
      const cardCs = getComputedStyle(document.getElementById('map-demo-card'));
      const bodyCs = getComputedStyle(document.getElementById('map-demo-body'));
      const ctlCs = getComputedStyle(document.querySelector('.cg-map-controls'));
      const cornerCs = getComputedStyle(document.querySelector('.cg-map-corner'));
      return {
        cardIsolation: cardCs.isolation,
        bodyIsolation: bodyCs.isolation,
        ctlZ: Number(ctlCs.zIndex),
        cornerZ: Number(cornerCs.zIndex),
      };
    });
    expect(zInfo.cardIsolation).toBe('isolate');
    expect(zInfo.bodyIsolation).toBe('isolate');
    expect(zInfo.ctlZ).toBeLessThan(60);
    expect(zInfo.cornerZ).toBeLessThan(60);

    // 이름표는 plans 충돌 회피 알고리즘으로 끌줄(.cg-map-leader)과 함께 배치된다
    expect(await page.locator('.cg-map-leader').count()).toBeGreaterThan(0);

    // 상단 설정에서 지도 글자 크기 · 지도 타이틀바를 바꾸면 즉시 반영되고, 상세설정(settings.html)에서도 동기화된다
    await page.locator('#header-settings-btn').click();
    await page.locator('[data-hdr-map-font="inc"]').click();
    await expect(page.locator('[data-hdr-map-font-val]')).toHaveText('110%');
    await page.locator('[data-hdr-titlebar]').uncheck();
    await expect(page.locator('#map-titlebar')).toBeHidden();
    await page.locator('#nav-settings').click();
    await expect(page).toHaveURL(/#\/settings\.html$/);
    await expect(page.locator('#map-font-scale-value')).toHaveText('110%');
    await expect(page.locator('.set-card[data-section="map"] [data-setting="mapShowTitlebar"]')).not.toBeChecked();
    await page.locator('.set-card[data-section="map"] [data-setting="mapShowTitlebar"]').check();
    await expect(page.locator('.set-card[data-section="map"] [data-setting="mapRoadLevel"][data-value="2"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.set-card[data-section="calendar"] [data-year-setting="showWeekday"]')).toBeVisible();
    await page.locator('#nav-map').click();
    await expect(page).toHaveURL(/#\/map\.html$/);

    // 잠금 상태에서 이동(휠) 시도 시 잠금 안내 메시지가 출력된다
    await page.locator('#map-btn-lock').click();
    await expect(page.locator('#map-btn-lock')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#map-demo-svg').dispatchEvent('wheel', { deltaY: -120 });
    await expect(page.locator('#map-lock-toast')).toBeVisible();
    await page.locator('#map-unlock-quick').click();
    await expect(page.locator('#map-btn-lock')).toHaveAttribute('aria-pressed', 'false');

    await page.locator('#map-btn-play').click();
    await expect(page.locator('#map-btn-play')).toHaveAttribute('aria-pressed', 'true');
    // 재생 중 중지 버튼을 누르면 재시작하지 않고 정상 중지된다
    await page.locator('#map-btn-play').click();
    await expect(page.locator('#map-btn-play')).toHaveAttribute('aria-pressed', 'false');

    // 크게보기(정사각형 뷰포트)에서도 viewBox 위쪽의 경북 · 대구 육지가 컬링되지 않고 그려진다
    await page.setViewportSize({ width: 900, height: 900 });
    await page.locator('#map-btn-full').click();
    await expect(page.locator('#map-demo-card')).toHaveClass(/is-fullscreen/);
    // 실제 geo가 로드된 환경이라면 경북 · 대구 영역이 누락되지 않아야 한다
    const hasRealGeo = await page.locator('.cg-map-area[data-region="울산광역시"]').count();
    if (hasRealGeo > 0) {
      await expect(page.locator('.cg-map-area[data-region="경상북도"]')).toHaveCount(1);
      await expect(page.locator('.cg-map-area[data-region="대구광역시"]')).toHaveCount(1);
    }
    await page.locator('#map-btn-full').click();

    // 모바일(<=600px)에서는 잠금이 기본이고 세로보기가 기본이다
    await page.setViewportSize({ width: 390, height: 800 });
    await page.reload();
    await expect(page.locator('#map-btn-lock')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#map-demo-svg')).toHaveClass(/is-still/);
    await expect(page.locator('#map-demo-layout')).toHaveAttribute('data-layout', 'vertical');
    await expect(page.locator('#map-demo-layout')).toHaveAttribute('data-vorder', 'map-first');

    // 반쪽(960px)은 세로보기 기본이며, 일정 우선 전환 시 일정이 지도 위로 올라온다
    await page.setViewportSize({ width: 960, height: 900 });
    await expect(page.locator('#map-demo-layout')).toHaveAttribute('data-layout', 'vertical');
    await page.locator('#header-settings-btn').click();
    await page.locator('[data-hdr-vorder="plan-first"]').click();
    await expect(page.locator('#map-demo-layout')).toHaveAttribute('data-vorder', 'plan-first');
    const vOrderRects = await page.evaluate(() => ({
      mapTop: document.querySelector('#map-demo-card').getBoundingClientRect().top,
      notesTop: document.querySelector('.map-notes').getBoundingClientRect().top,
    }));
    expect(vOrderRects.notesTop).toBeLessThan(vOrderRects.mapTop);
    await page.locator('[data-hdr-vorder="map-first"]').click();

    // 전체(1400px)는 2단 보기 기본(왼쪽 지도 · 오른쪽 일정), 좌·우 전환 및 안쪽 하단 모서리 드래그 크기 조절 지원
    await page.setViewportSize({ width: 1400, height: 900 });
    await expect(page.locator('#map-demo-layout')).toHaveAttribute('data-layout', 'split');
    await expect(page.locator('#map-demo-layout')).toHaveAttribute('data-side', 'left');
    await expect(page.locator('#map-corner-resizer')).toBeVisible();
    const leftRects = await page.evaluate(() => ({
      mapLeft: document.querySelector('#map-demo-card').getBoundingClientRect().left,
      notesLeft: document.querySelector('.map-notes').getBoundingClientRect().left,
    }));
    expect(leftRects.mapLeft).toBeLessThan(leftRects.notesLeft);

    // 모서리 드래그로 지도 폭 · 높이 변경 및 더블클릭 초기화
    const beforeSize = await page.locator('#map-demo-body').boundingBox();
    const gripBox = await page.locator('#map-corner-resizer').boundingBox();
    await page.mouse.move(gripBox.x + gripBox.width / 2, gripBox.y + gripBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(gripBox.x - 80, gripBox.y - 60, { steps: 4 });
    await page.mouse.up();
    const afterSize = await page.locator('#map-demo-body').boundingBox();
    expect(afterSize.width).toBeLessThan(beforeSize.width - 40);
    expect(afterSize.height).toBeLessThan(beforeSize.height - 30);
    await page.locator('#map-corner-resizer').dblclick();

    // 전체보기 지도 위치를 오른쪽으로 바꾸면 일정이 왼쪽 · 지도가 오른쪽에 놓인다
    await page.locator('[data-hdr-side="right"]').click();
    await expect(page.locator('#map-demo-layout')).toHaveAttribute('data-side', 'right');
    const rightRects = await page.evaluate(() => ({
      mapLeft: document.querySelector('#map-demo-card').getBoundingClientRect().left,
      notesLeft: document.querySelector('.map-notes').getBoundingClientRect().left,
    }));
    expect(rightRects.notesLeft).toBeLessThan(rightRects.mapLeft);
    await page.locator('[data-hdr-side="left"]').click();
    await page.locator('#header-settings-btn').click();

    // 지도 출처 정보는 정보 > 사용된 오픈소스 페이지에 노출된다
    await page.goto('/index.html#/opensource.html');
    await expect(page.locator('article')).toContainText('통계청 SGIS');
    await expect(page.locator('article')).toContainText('OpenStreetMap');
  });

  test('리스트: 필터를 따르고, 설정에서 표/카드와 정렬을 바꾸면 기억한다', async ({ page }) => {
    await page.goto('/index.html#/list');
    const rows = page.locator('table.list-data-table tbody tr');
    await expect(rows.first()).toBeVisible();
    const total = await rows.count();
    expect(total).toBeGreaterThan(10);

    // 최신순이 기본: 첫 줄이 마지막 줄보다 늦은 날짜
    const firstDate = await rows.first().locator('.list-date-cell').textContent();
    const lastDate = await rows.last().locator('.list-date-cell').textContent();
    expect(firstDate > lastDate).toBe(true);

    // 필터는 달력과 같은 것을 쓴다
    await page.locator('#header-filter-btn').click();
    await page.locator('#cal-search-input').fill('수영');
    await expect.poll(() => rows.count()).toBeLessThan(total);
    await expect(page.locator('#header-filter-dot')).toBeVisible();
    await page.locator('#cal-search-input').fill('');
    await expect.poll(() => rows.count()).toBe(total);

    // 화면별 설정: 정렬을 오래된순으로, 보기를 카드로
    await page.locator('#header-settings-btn').click();
    await page.locator('.pill-btn', { hasText: '오래된순' }).click();
    const firstDateAsc = await rows.first().locator('.list-date-cell').textContent();
    expect(firstDateAsc).toBe(lastDate);

    await page.locator('.pill-btn', { hasText: '카드' }).click();
    await expect(page.locator('.list-card').first()).toBeVisible();
    await expect(page.locator('table.list-data-table')).toHaveCount(0);

    // 새로 열어도 고른 보기와 정렬이 남아 있다
    await page.reload();
    await expect(page.locator('.list-card').first()).toBeVisible();
    await expect(page.locator('.list-summary-hint')).toContainText('오래된순');

    // 항목을 누르면 상세 팝업이 열린다
    await page.locator('.list-card').first().click();
    await expect(page.locator('.cal-modal-overlay.active')).toBeVisible();
  });

  test('이어지는 문서는 같은 묶음의 문서가 탭으로 나오고, 켜진 탭이 현재 문서다', async ({ page }) => {
    await page.goto('/index.html#/engineering/language/C/pointer.html');
    await expect(page.locator('article h1').first()).toBeVisible();
    await expect(page.locator('#header-share-btn')).toBeVisible();

    const tabs = page.locator('#header-tabs .app-tab');
    await expect.poll(() => tabs.count()).toBeGreaterThanOrEqual(2);
    const selected = page.locator('#header-tabs .app-tab[aria-selected="true"]');
    await expect(selected).toHaveCount(1);
    await expect(selected).toHaveText(await page.locator('#header-title').textContent());

    // 다른 탭을 누르면 그 문서로 이동하고 탭 묶음은 그대로다
    const count = await tabs.count();
    const other = page.locator('#header-tabs .app-tab[aria-selected="false"]').first();
    const otherLabel = await other.textContent();
    await other.click();
    await expect(page.locator('#header-title')).toHaveText(otherLabel);
    await expect(tabs).toHaveCount(count);
  });

  test('독립 프로젝트와 묶음이 없는 문서에는 탭이 없다', async ({ page }) => {
    await page.goto('/index.html#/small-project/Bezier/index.html');
    await expect(page.locator('#header-title')).not.toHaveText('iseohyun.com');
    await expect(page.locator('#header-tabs .app-tab')).toHaveCount(0);
  });
});
