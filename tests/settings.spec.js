const { test, expect } = require('@playwright/test');

test.describe('전체 설정', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
  });

  test('헤더 설정 패널의 맨 아래 줄에서 전체 설정 페이지로 간다', async ({ page }) => {
    await page.goto('/index.html#/calendar/month');
    await expect(page.locator('.update-calendar-table')).toBeVisible();

    await page.locator('#header-settings-btn').click();
    // 홈에는 화면별 설정(달력)이 있고, 그 아래에 전체 설정 링크가 붙는다
    await expect(page.locator('#cal-bg-alpha-slider')).toBeVisible();
    await page.locator('#header-global-settings-link').click();

    await expect(page).toHaveURL(/#\/settings\.html$/);
    await expect(page.locator('#header-title')).toHaveText('전체 설정');
    await expect(page.locator('.set-card[data-section="basic"]')).toBeVisible();
    await expect(page.locator('#title-container')).toHaveCount(0);
    await expect(page.locator('#header-drop')).not.toHaveClass(/is-open/);

    // 세팅 화면: 상단 헤더의 세팅 아이콘은 숨고, 기존 설정 아이콘 자리에 유턴 되돌아가기 아이콘만 표시된다
    // 또한 전체 설정 페이지 활성화 중에는 레일의 설정 아이콘(#nav-settings)에 하이라이트가 표시된다(표준)
    await expect(page.locator('#header-settings-btn')).toBeHidden();
    await expect(page.locator('#nav-settings')).toHaveClass(/active/);
    await expect(page.locator('#nav-settings')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#nav-settings')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('.app-header-right #header-back-btn')).toBeVisible();
    await expect(page.locator('#header-back-btn')).toHaveText('');
    await expect(page.locator('#header-back-btn use')).toHaveAttribute('href', '#i-undo-2');
    // 세팅 목차에도 숫자(자동 순번)가 없다
    await expect(page.locator('#toc-tree a')).toHaveText(['기본세팅', '지도세팅', '일정세팅', '기타']);
    // 기타 섹션: BYOS 저장소 · BYOS JSON(가져오기/내보내기) · 되돌리기
    await expect(page.locator('#settings-byos-status')).toContainText('IndexedDB');
    await expect(page.locator('#settings-byos-import-btn')).toBeVisible();
    await expect(page.locator('#settings-byos-export-btn')).toBeVisible();
    // 지도세팅 plans 표준 UI: 바다색 스와치 5종 + SVG 미리보기 + 지도 미리 받기 세그먼트 + 기본 지도 앱 브랜드 마크
    await expect(page.locator('.set-sea-swatch')).toHaveCount(5);
    await expect(page.locator('.set-sea-preview')).toBeVisible();
    await expect(page.locator('.set-seg button[data-setting="mapPrefetch"]')).toHaveCount(3);
    await expect(page.locator('.set-map-app')).toHaveCount(4);
    await page.locator('.set-map-app[data-value="kakao"]').click();
    await expect(page.locator('.set-map-app[data-value="kakao"]')).toHaveClass(/is-on/);

    // 되돌아가기 버튼을 누르면 이전 화면(일정)으로 돌아오고, 헤더 세팅 아이콘이 다시 보이며 레일 설정 하이라이트는 꺼진다
    await page.locator('#header-back-btn').click();
    await expect(page.locator('.update-calendar-table')).toBeVisible();
    await expect(page.locator('#header-back-btn')).toBeHidden();
    await expect(page.locator('#header-settings-btn')).toBeVisible();
    await expect(page.locator('#nav-settings')).not.toHaveClass(/active/);
    await expect(page.locator('#nav-settings')).toHaveAttribute('aria-pressed', 'false');

    // 저장한 지도 자료: 나라별(행정지도 · 도로정보 · 교통정보) 3열 표 + 실제 iseohyun/geo · transit 경로 인식 + 해외/국경 도로 정확 분류
    await page.evaluate(async () => {
      const c = await caches.open('geo-v1');
      await c.put('https://iseohyun.github.io/geo/kr/provinces.json', new Response('{"features":[]}', {
        headers: { 'content-type': 'application/json', 'x-geo-bytes': String(2 * 1024 * 1024), 'x-geo-hash': 'abcdef1234567890' }
      }));
      await c.put('https://iseohyun.github.io/geo/countries/jp/prefs.json', new Response('{"features":[]}', {
        headers: { 'content-type': 'application/json', 'x-geo-bytes': String(1.5 * 1024 * 1024), 'x-geo-hash': 'fedcba1234567890' }
      }));
      await c.put('https://iseohyun.github.io/geo/countries/fr/adm1.json', new Response('{"features":[]}', {
        headers: { 'content-type': 'application/json', 'x-geo-bytes': String(1.1 * 1024 * 1024), 'x-geo-hash': '1122334455667788' }
      }));
      await c.put('https://iseohyun.github.io/geo/roads/35_128.json', new Response('{"n":[],"e":[]}', {
        headers: { 'content-type': 'application/json', 'x-geo-bytes': String(512 * 1024), 'x-geo-hash': '123456abcdef7890' }
      }));
      await c.put('https://iseohyun.github.io/geo/roads/34_129.json', new Response('{"n":[],"e":[]}', {
        headers: { 'content-type': 'application/json', 'x-geo-bytes': String(300 * 1024), 'x-geo-hash': '223456abcdef7890' }
      }));
      await c.put('https://iseohyun.github.io/geo/roads/48_2.json', new Response('{"n":[],"e":[]}', {
        headers: { 'content-type': 'application/json', 'x-geo-bytes': String(700 * 1024), 'x-geo-hash': '323456abcdef7890' }
      }));
      const tc = await caches.open('transit-v1');
      await tc.put('https://iseohyun.github.io/transit/catalog.json', new Response('{"ver":"2026-12-22","countries":{"kr":{"name":"대한민국","status":"ready","ver":"2026-12-22","core":{"gz":500000}}}}', {
        headers: { 'content-type': 'application/json' }
      }));
      await tc.put('https://iseohyun.github.io/transit/countries/kr/subway/tracks.json', new Response('{"tracks":[]}', {
        headers: { 'content-type': 'application/json', 'x-transit-bytes': String(1.2 * 1024 * 1024), 'x-transit-hash': 'aabbccdd11223344' }
      }));
    });
    await page.locator('#nav-settings').click();
    await expect(page).toHaveURL(/#\/settings\.html$/);
    await expect(page.locator('.set-geo-table thead th')).toHaveText(['', '행정지도', '도로정보', '교통정보']);
    const krRow = page.locator('.set-geo-table tr[data-geo-country="kr"]');
    await expect(krRow.locator('th')).toHaveText('한국');
    await expect(krRow.locator('td[data-geo-kind="admin"] .set-geo-meta')).toContainText('2.0MB');
    await expect(krRow.locator('td[data-geo-kind="roads"] .set-geo-meta')).toContainText('512KB');
    await expect(krRow.locator('td[data-geo-kind="transit"] .set-geo-meta')).toContainText('1.2MB');
    await expect(krRow.locator('td[data-geo-kind="transit"] .set-geo-meta')).toContainText('v2026-12-22');
    const jpRow = page.locator('.set-geo-table tr[data-geo-country="jp"]');
    await expect(jpRow.locator('th')).toHaveText('일본');
    await expect(jpRow.locator('td[data-geo-kind="admin"] .set-geo-meta')).toContainText('1.5MB');
    await expect(jpRow.locator('td[data-geo-kind="roads"] .set-geo-meta')).toContainText('300KB');
    const frRow = page.locator('.set-geo-table tr[data-geo-country="fr"]');
    await expect(frRow.locator('th')).toHaveText('프랑스');
    await expect(frRow.locator('td[data-geo-kind="admin"] .set-geo-meta')).toContainText('1.1MB');
    await expect(frRow.locator('td[data-geo-kind="roads"] .set-geo-meta')).toContainText('700KB');
    await expect(page.locator('.set-geo-table tr[data-geo-country="cn"]')).toHaveCount(0);
    await expect(krRow.locator('td[data-geo-kind="admin"] [data-geo-action="refresh"] svg.ico')).toHaveCount(1);
    await expect(krRow.locator('td[data-geo-kind="admin"] [data-geo-action="delete"] svg.ico')).toHaveCount(1);
    await expect(krRow.locator('td[data-geo-kind="transit"] [data-geo-action="refresh"] svg.ico')).toHaveCount(1);
    await expect(krRow.locator('td[data-geo-kind="transit"] [data-geo-action="delete"] svg.ico')).toHaveCount(1);
    // 도로정보만 삭제하면 도로정보 칸만 비워지고 행정지도 · 교통정보는 유지된다
    await krRow.locator('td[data-geo-kind="roads"] [data-geo-action="delete"]').click();
    await expect(krRow.locator('td[data-geo-kind="roads"]')).toHaveText('—');
    await expect(krRow.locator('td[data-geo-kind="admin"] .set-geo-meta')).toContainText('2.0MB');
    await expect(krRow.locator('td[data-geo-kind="transit"] .set-geo-meta')).toContainText('1.2MB');
    await page.evaluate(() => Promise.all([caches.delete('geo-v1'), caches.delete('transit-v1')]));

    // 사이트 소개 · 단축키 페이지도 본문 안에 타이틀(#title-container)을 중복 표시하지 않는다
    await page.evaluate(() => { window.location.hash = '#/info.html'; });
    await expect(page.locator('#header-title')).toHaveText('사이트 소개');
    await expect(page.locator('#title-container')).toHaveCount(0);
    await page.evaluate(() => { window.location.hash = '#/settings-keys.html'; });
    await expect(page.locator('#header-title')).toHaveText('단축키');
    await expect(page.locator('#title-container')).toHaveCount(0);
  });

  test('헤더 설정 서랍의 「테마」 줄과 가장 아래 「상세 설정으로 →」: 바로 바꾸고, 한 화면 세로 스크롤 · 중복 없음 체크리스트를 만족한다', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/index.html#/engineering/language/C/pointer.html');
    await expect(page.locator('article h1').first()).toBeVisible();
    await page.locator('#header-settings-btn').click();

    const themes = page.locator('#header-drop [data-header-theme]');
    await expect(themes).toHaveText(['밝게', '어둡게', '스톤', '네이비', '고대비', '브라운', '골드', '퍼플', '아이보리', '핑크', '사용자', '시스템']);
    await expect(page.locator('#header-drop [data-header-theme="system"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#header-global-settings-link')).toHaveText('상세 설정으로 →');
    // 체크리스트: 「상세 설정으로 →」는 설정 서랍 가장 아래 단독 행에만 있고, 테마 줄이나 다른 설정 안에는 중복이 없다
    const footerCheck = await page.evaluate(() => {
      const panel = document.querySelector('#header-drop .app-settings-panel');
      const last = panel && panel.lastElementChild;
      const allLinks = [...panel.querySelectorAll('a[href*="settings.html"]')];
      const inThemeRow = panel.querySelectorAll('.app-drop-foot a[href*="settings.html"]').length;
      return {
        isLastDetailRow: !!(last && last.classList.contains('app-drop-detail-row')),
        totalDetailLinks: allLinks.length,
        inThemeRow,
      };
    });
    expect(footerCheck).toEqual({ isLastDetailRow: true, totalDetailLinks: 1, inThemeRow: 0 });

    await page.locator('#header-drop [data-header-theme="navy"]').click();
    await expect(page.locator('html')).toHaveAttribute('data-skin', 'navy');
    await expect(page.locator('#header-drop [data-header-theme="navy"]')).toHaveAttribute('aria-pressed', 'true');

    // 「상세 설정으로 →」: 전체 설정 페이지로 가고, 그곳의 테마 단추도 같은 값이 눌려 있다
    await page.locator('#header-global-settings-link').click();
    await expect(page).toHaveURL(/#\/settings\.html$/);
    await expect(page.locator('.set-card [data-setting="theme"][data-value="navy"]')).toHaveAttribute('aria-pressed', 'true');

    // 전체 설정에서 바꾸면 다른 문서에서 헤더 패널을 열 때 그 값이 눌려 있다
    await page.locator('.set-card [data-setting="theme"][data-value="light"]').click();
    await page.locator('#header-back-btn').click();
    await expect(page.locator('#header-settings-btn')).toBeVisible();
    await page.locator('#header-settings-btn').click();
    await expect(page.locator('#header-drop [data-header-theme="light"]')).toHaveAttribute('aria-pressed', 'true');

    // 체크리스트: 항목이 많은 지도 설정 서랍을 낮은 화면(360px)에서 열어도 한 화면 안에 들어오고 세로 스크롤이 활성화된다
    await page.setViewportSize({ width: 960, height: 360 });
    await page.goto('/index.html#/map.html');
    await expect(page.locator('#map-demo-svg')).toBeVisible();
    await page.locator('#header-settings-btn').click();
    await expect(page.locator('#header-drop')).toHaveClass(/is-open/);
    const fitInfo = await page.evaluate(() => {
      const drop = document.getElementById('header-drop');
      const inner = drop.querySelector('.app-drop-inner');
      const panel = drop.querySelector('.app-settings-panel');
      const link = document.getElementById('header-global-settings-link');
      const dropRect = drop.getBoundingClientRect();
      const linkRect = link.getBoundingClientRect();
      const otherDetailLinks = [...panel.children]
        .filter((el) => !el.classList.contains('app-drop-detail-row'))
        .reduce((acc, el) => acc + el.querySelectorAll('a[href*="settings.html"]').length, 0);
      return {
        dropBottom: dropRect.bottom,
        linkBottom: linkRect.bottom,
        vh: window.innerHeight,
        overflowY: getComputedStyle(inner).overflowY,
        scrollH: inner.scrollHeight,
        clientH: inner.clientHeight,
        isLastDetailRow: panel.lastElementChild.classList.contains('app-drop-detail-row'),
        otherDetailLinks,
      };
    });
    expect(fitInfo.dropBottom).toBeLessThanOrEqual(fitInfo.vh + 1);
    expect(fitInfo.linkBottom).toBeLessThanOrEqual(fitInfo.vh + 1);
    expect(fitInfo.overflowY).toBe('auto');
    expect(fitInfo.scrollH).toBeGreaterThan(fitInfo.clientH);
    expect(fitInfo.isLastDetailRow).toBe(true);
    expect(fitInfo.otherDetailLinks).toBe(0);
  });

  test('테마 단추는 모든 화면에서 아이콘만 보이고(이름은 title · 읽어 주기), 바꾼 테마는 토스트로만 알린다', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/index.html#/engineering/language/C/pointer.html');
    await expect(page.locator('article h1').first()).toBeVisible();
    await page.locator('#header-settings-btn').click();

    // 아이콘: 동그라미, 테두리는 지름의 1/8, 밝은 테마는 흰 테두리 · 어두운 테마는 어두운 테두리에 테마색 알맹이
    const navyIcon = page.locator('#header-drop [data-header-theme="navy"] .theme-icon');
    const look = await navyIcon.evaluate(el => {
      const box = el.getBoundingClientRect();
      const core = getComputedStyle(el, '::after');
      return { w: box.width, h: box.height, radius: getComputedStyle(el).borderRadius, ring: getComputedStyle(el).backgroundColor, core: core.backgroundColor, inset: parseFloat(core.top) };
    });
    expect(look.w).toBe(24);
    expect(look.h).toBe(24);
    expect(look.radius).toBe('50%');
    expect(look.inset).toBe(3);
    expect(look.ring).toBe('rgb(20, 22, 21)');
    expect(look.core).toBe('rgb(44, 74, 124)');
    await expect(page.locator('#header-drop [data-header-theme="light"] .theme-icon')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(page.locator('#header-drop .theme-icon')).toHaveCount(12);

    // 넓은 화면에서도 아이콘만 보이고, 이름은 mouseover(title) · 읽어 주기로만 남는다
    const wideNameBox = await page.locator('#header-drop [data-header-theme="navy"] .theme-name').boundingBox();
    expect(wideNameBox.width).toBeLessThanOrEqual(1);
    await expect(page.locator('#header-drop [data-header-theme="navy"]')).toHaveAttribute('title', '네이비');
    await page.locator('#header-drop [data-header-theme="navy"]').click();
    await expect(page.locator('#header-toast')).toBeVisible();
    await expect(page.locator('#header-toast')).toHaveText('테마: 네이비');
    await expect(page.locator('#header-drop [data-header-theme="navy"] .theme-icon')).toHaveCSS('outline-style', 'solid');
    await expect(page.locator('#header-toast')).toBeHidden({ timeout: 4000 });

    // 좁은 화면: 아이콘이 32px로 커진다
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(page.locator('#header-drop [data-header-theme="gray"] .theme-icon')).toHaveCSS('width', '32px');
    const nameBox = await page.locator('#header-drop [data-header-theme="gray"] .theme-name').boundingBox();
    expect(nameBox.width).toBeLessThanOrEqual(1);
    await expect(page.getByRole('button', { name: '스톤' })).toHaveAttribute('title', '스톤');

    // 전체 설정 페이지의 테마 줄도 같은 아이콘 12개이고, 바꾸면 토스트로 알린다
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/index.html#/settings.html');
    await expect(page.locator('.set-card [data-setting="theme"] .theme-icon')).toHaveCount(12);
    await page.locator('.set-card [data-setting="theme"][data-value="dark"]').click();
    await expect(page.locator('html')).toHaveAttribute('data-skin', 'dark');
    await expect(page.locator('#header-toast')).toHaveText('테마: 어둡게');
  });

  test('테마: 고르면 뼈대 색이 바뀌고, 새로 열어도 남아 있으며, 문서 본문도 테마를 따른다', async ({ page }) => {
    await page.goto('/index.html#/settings.html');
    const rail = page.locator('#sidebar-nav');
    await expect(page.locator('.set-card[data-section="basic"]')).toBeVisible();
    const lightBg = await rail.evaluate(el => getComputedStyle(el).backgroundColor);

    await page.locator('.pill-btn[data-setting="theme"][data-value="navy"]').click();
    await expect(page.locator('html')).toHaveAttribute('data-skin', 'navy');
    const navyBg = await rail.evaluate(el => getComputedStyle(el).backgroundColor);
    expect(navyBg).not.toBe(lightBg);

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-skin', 'navy');
    await expect(page.locator('.pill-btn[data-setting="theme"][data-value="navy"]')).toHaveAttribute('aria-pressed', 'true');

    // 문서 본문도 테마의 글자색 · 종이색(표면)을 따른다
    await page.evaluate(() => { window.location.hash = '#/engineering/language/C/pointer.html'; });
    await expect(page.locator('#header-title')).not.toHaveText('전체 설정');
    const article = page.locator('#app-main > article');
    expect(await article.evaluate(el => getComputedStyle(el).color)).toBe('rgb(230, 237, 247)');
    expect(await article.evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(22, 38, 61)');

    // 밝게로 돌아오면 본문은 예전 그대로(흰 종이 · 짙은 회색 글자)
    await page.evaluate(() => window.SiteModules.Settings.set('theme', 'light'));
    expect(await article.evaluate(el => getComputedStyle(el).color)).toBe('rgb(68, 68, 68)');
    expect(await article.evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(255, 255, 255)');
  });

  test('기본세팅: 번호 없는 접기/펼치기 섹션, border 없음, 글자 크기 중첩·수치, 글꼴, 팔레트 색 포함, 단축키 없음', async ({ page }) => {
    await page.goto('/index.html#/settings.html');
    const basicWrap = page.locator('details.set-section[data-section-wrap="basic"]');
    const basic = basicWrap.locator('.set-card[data-section="basic"]');
    await expect(basic).toBeVisible();
    await expect(basicWrap.locator('.set-section-title')).toHaveText('기본세팅');
    await expect(basic).toHaveCSS('border-top-width', '0px');
    // 단축키 링크는 세팅에 없고, 팔레트 색은 기본세팅 안에 있다
    await expect(page.locator('article a[href="#/settings-keys.html"]')).toHaveCount(0);
    await expect(basic.locator('.pal-chip')).toHaveCount(5);

    // 접기/펼치기
    await basicWrap.locator('summary').click();
    await expect(basicWrap).not.toHaveAttribute('open', '');
    await basicWrap.locator('summary').click();
    await expect(basicWrap).toHaveAttribute('open', '');

    // 글자 크기: 더 크게 · 더 작게 중첩 + 수치 표시
    const rootSize = () => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    const base = await rootSize();
    await expect(page.locator('#font-scale-value')).toHaveText('100%');
    await page.locator('[data-setting="fontScale"][data-action="increase"]').click();
    await expect(page.locator('#font-scale-value')).toHaveText('110%');
    await page.locator('[data-setting="fontScale"][data-action="increase"]').click();
    await expect(page.locator('#font-scale-value')).toHaveText('120%');
    expect(await rootSize()).toBeCloseTo(base * 1.2, 1);
    await page.locator('[data-setting="fontScale"][data-action="decrease"]').click();
    await expect(page.locator('#font-scale-value')).toHaveText('110%');

    // 글꼴 3종: 기본 · 고딕 · 명조
    await expect(basic.locator('[data-setting="fontFamily"]')).toHaveText(['기본', '고딕', '명조']);
    await page.locator('.pill-btn[data-setting="fontFamily"][data-value="serif"]').click();
    await expect(page.locator('html')).toHaveAttribute('data-font', 'serif');

    // 사용자 테마 선택 시 색 고르기 패널이 열린다
    await expect(page.locator('#custom-theme-box')).toBeHidden();
    await page.locator('.pill-btn[data-setting="theme"][data-value="custom"]').click();
    await expect(page.locator('html')).toHaveAttribute('data-skin', 'custom');
    await expect(page.locator('#custom-theme-box')).toBeVisible();

    // 기본값으로 되돌리기
    await page.locator('#settings-reset-btn').click();
    expect(await rootSize()).toBeCloseTo(base, 1);
    await expect(page.locator('#font-scale-value')).toHaveText('100%');
    await expect(page.locator('html')).not.toHaveAttribute('data-font', /.+/);
    await expect(page.locator('html')).not.toHaveAttribute('data-skin', /.+/);
  });

  test('레일 위치: 오른쪽으로 바꾸면 레일 · 패널 · 헤더 메뉴 아이콘이 오른쪽으로 가고, 목차 서랍은 왼쪽에 열리며, 새로 열어도 남는다', async ({ page }) => {
    await page.goto('/index.html#/settings.html');
    await expect(page.locator('.set-card[data-section="basic"]')).toBeVisible();
    await expect(page.locator('.pill-btn[data-setting="railSide"][data-value="left"]')).toHaveAttribute('aria-pressed', 'true');
    expect((await page.locator('#sidebar-nav').boundingBox()).x).toBeLessThan(10);

    await page.locator('.pill-btn[data-setting="railSide"][data-value="right"]').click();
    await expect(page.locator('html')).toHaveAttribute('data-rail-side', 'right');
    await expect(page.locator('.pill-btn[data-setting="railSide"][data-value="right"]')).toHaveAttribute('aria-pressed', 'true');
    // 레일이 오른쪽 끝, 헤더 메뉴 아이콘이 오른쪽 묶음 안으로 이동
    const railBox = await page.locator('#sidebar-nav').boundingBox();
    expect(railBox.x + railBox.width).toBeCloseTo(1280, 0);
    await expect(page.locator('.app-header-right #header-menu-btn')).toHaveCount(1);

    // 새로고침해도 유지된다
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-rail-side', 'right');
    await expect(page.locator('.app-header-right #header-menu-btn')).toHaveCount(1);

    // 문서에서 목차 사이드바를 열면 반대쪽(왼쪽)에 열린다
    await page.evaluate(() => { window.location.hash = '#/engineering/language/C/pointer.html'; });
    await expect(page.locator('#header-toc-btn')).toBeVisible();
    await page.locator('#header-toc-btn').click();
    await expect(page.locator('#toc-drawer')).toHaveClass(/open/);
    expect((await page.locator('#toc-drawer').boundingBox()).x).toBeLessThan(5);

    // 기본값으로 되돌리면 다시 왼쪽으로 돌아온다
    await page.evaluate(() => { window.location.hash = '#/settings.html'; });
    await expect(page.locator('#settings-reset-btn')).toBeVisible();
    await page.locator('#settings-reset-btn').click();
    await expect(page.locator('html')).not.toHaveAttribute('data-rail-side', /.+/);
    await expect(page.locator('.app-header-left #header-menu-btn')).toHaveCount(1);
    expect((await page.locator('#sidebar-nav').boundingBox()).x).toBeLessThan(10);
  });

  test('저장된 값이 어긋나 있으면 그 항목만 기본값으로 둔다', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('iseohyun_settings_v1', JSON.stringify({ theme: '없는테마', fontScale: '1.1' }));
    });
    await page.goto('/index.html#/settings.html');
    await expect(page.locator('.set-card[data-section="basic"]')).toBeVisible();
    // 테마의 기본값은 "시스템", fontScale 1.1 은 110% 로 유지
    await expect(page.locator('.pill-btn[data-setting="theme"][data-value="system"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#font-scale-value')).toHaveText('110%');
  });
});

test.describe('단축키', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/index.html#/calendar');
    await expect(page.locator('#site-history')).toBeVisible();
    // 전체 칸(1280 이상)은 패널이 열린 채 시작한다(세 칸 축). 단축키 시험은 닫힌 패널에서 시작한다
    await page.locator('#panel-close-btn').click();
    await expect(page.locator('#sidebar-panel')).toHaveClass(/collapsed/);
  });

  test('기본 단축키: M 은 패널, F 는 필터, 쉼표는 설정, ] 는 다음 탭', async ({ page }) => {
    const panel = page.locator('#sidebar-panel');
    await expect(panel).toHaveClass(/collapsed/);
    await page.keyboard.press('m');
    await expect(panel).not.toHaveClass(/collapsed/);
    await page.keyboard.press('m');
    await expect(panel).toHaveClass(/collapsed/);

    await page.keyboard.press('f');
    await expect(page.locator('#header-filter-btn')).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press(',');
    await expect(page.locator('#header-settings-btn')).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');

    await page.keyboard.press(']');
    // 일정 탭은 잔디 · 달력 · 리스트 셋이다
    await expect(page.locator('#header-tabs .app-tab[aria-selected="true"]')).toHaveText('달력');
    await page.keyboard.press('[');
    await expect(page.locator('#header-tabs .app-tab[aria-selected="true"]')).toHaveText('잔디');
  });

  test('입력 칸에 글자를 넣는 중에는 단축키가 동작하지 않는다', async ({ page }) => {
    await page.locator('#header-filter-btn').click();
    await page.locator('#cal-search-input').fill('');
    await page.locator('#cal-search-input').type('mf');
    await expect(page.locator('#cal-search-input')).toHaveValue('mf');
    await expect(page.locator('#sidebar-panel')).toHaveClass(/collapsed/);
  });

  test('Alt 를 누르는 동안 버튼에 단축키 배지가 보인다', async ({ page }) => {
    await page.keyboard.down('Alt');
    await expect(page.locator('body')).toHaveClass(/show-keys/);
    await expect(page.locator('#header-menu-btn')).toHaveAttribute('data-key', 'm');
    await expect(page.locator('#nav-sitemap')).toHaveAttribute('data-key', '1');
    const badge = await page.locator('#header-menu-btn').evaluate(el => {
      const cs = getComputedStyle(el, '::after');
      return { content: cs.content, opacity: cs.opacity };
    });
    expect(badge.content).toBe('"m"');
    await expect.poll(() => page.locator('#header-menu-btn').evaluate(el => getComputedStyle(el, '::after').opacity)).toBe('1');
    await page.keyboard.up('Alt');
    await expect(page.locator('body')).not.toHaveClass(/show-keys/);
  });

  test('단축키 바꾸기: 새 키로 바뀌고 기억되며, 이미 쓰는 키는 받지 않고, 기본값으로 되돌릴 수 있다', async ({ page }) => {
    await page.evaluate(() => { window.location.hash = '#/settings-keys.html'; });
    await expect(page.locator('#header-title')).toHaveText('단축키');
    const menuKey = page.locator('.key-cap[data-action="menu"]');
    await expect(menuKey).toHaveText('M');

    // 이미 쓰는 키(F)는 받지 않고 어디서 쓰는지 알려 준다
    await menuKey.click();
    await page.keyboard.press('f');
    await expect(page.locator('#keys-message')).toContainText('필터 여닫기');
    // 같은 대기 상태에서 다른 키(K)를 누르면 바뀐다
    await page.keyboard.press('k');
    await expect(page.locator('.key-cap[data-action="menu"]')).toHaveText('K');

    // 바꾼 키로 동작하고, 예전 키는 동작하지 않는다
    const panel = page.locator('#sidebar-panel');
    await page.keyboard.press('m');
    await expect(panel).toHaveClass(/collapsed/);
    await page.keyboard.press('k');
    await expect(panel).not.toHaveClass(/collapsed/);
    await page.keyboard.press('k');

    // 새로 열어도 남아 있다
    await page.reload();
    await expect(page.locator('.key-cap[data-action="menu"]')).toHaveText('K');

    // Esc 는 취소, 기본값으로 되돌리기
    await page.locator('.key-cap[data-action="menu"]').click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.key-cap[data-action="menu"]')).toHaveText('K');
    await page.locator('#keys-reset-btn').click();
    await expect(page.locator('.key-cap[data-action="menu"]')).toHaveText('M');
  });
});

test.describe('기본 테마', () => {
  test('처음 온 방문자는 기기의 밝게/어둡게 설정을 따른다', async ({ browser }) => {
    const dark = await browser.newContext({ colorScheme: 'dark' });
    const darkPage = await dark.newPage();
    await darkPage.goto('/index.html');
    await expect(darkPage.locator('html')).toHaveAttribute('data-skin', 'dark');
    await dark.close();

    const light = await browser.newContext({ colorScheme: 'light' });
    const lightPage = await light.newPage();
    await lightPage.goto('/index.html');
    await expect(lightPage.locator('#header-title')).toHaveText('iseohyun.com');
    await expect(lightPage.locator('html')).not.toHaveAttribute('data-skin', /.+/);
    await light.close();
  });
});

test.describe('팔레트 색', () => {
  test('전체 설정의 「팔레트 색」 줄: 5칸 미리보기와 기본값, 저장한 팔레트는 UniPalette 를 불러오지 않고 적용된다', async ({ page }) => {
    const saved = [
      ['#102030', '#405060', '#A0B0C0'], ['#112233', '#445566', '#AABBCC'], ['#123456', '#456789', '#ABCDEF'],
      ['#203040', '#506070', '#B0C0D0'], ['#213243', '#546576', '#BACBDC']
    ];
    await page.addInitScript(p => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      // 예전 「슬라이드 색」 키에 있던 값은 새 키로 옮겨 쓴다
      localStorage.setItem('iseohyun_slides_palette_v1', JSON.stringify(p));
    }, saved);
    await page.goto('/index.html#/settings.html');
    const row = page.locator('.set-card [data-palette-row]');
    await expect(row).toBeVisible();
    await expect(row.locator('.pal-chip')).toHaveCount(5);
    await expect(row.locator('[data-pal="reset"]')).toHaveAttribute('aria-pressed', 'false');
    expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--sp1-d'))).toBe('#102030');
    expect(await page.evaluate(() => typeof window.UniPalette)).toBe('undefined');
    expect(await page.evaluate(() => localStorage.getItem('iseohyun_palette_v1'))).not.toBeNull();
    expect(await page.evaluate(() => localStorage.getItem('iseohyun_slides_palette_v1'))).toBeNull();

    // 기본값: 저장값을 지우고 CSS 기본 5×3 으로
    await row.locator('[data-pal="reset"]').click();
    await expect(row.locator('[data-pal="reset"]')).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--sp1-d'))).toBe('');
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sp1-d').trim().toUpperCase())).toBe('#5B1F0B');
  });

  test('테마에는 UniPalette 가 없고, 예전에 저장한 알 수 없는 테마는 기본(시스템)으로 돌아간다', async ({ page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('iseohyun_settings_v1', JSON.stringify({ theme: 'unipalette', fontScale: '1' }));
    });
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/index.html#/settings.html');
    await expect(page.locator('.set-card[data-section="basic"]')).toBeVisible();
    await expect(page.locator('[data-setting="theme"][data-value="unipalette"]')).toHaveCount(0);
    await expect(page.locator('[data-setting="theme"][data-value="system"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('html')).not.toHaveAttribute('data-skin', /.+/);
  });

  test('어두운 테마에서는 팔레트의 면과 글자 역할이 바뀐다', async ({ page }) => {
    await page.goto('/index.html#/settings.html');
    await page.locator('.pill-btn[data-setting="theme"][data-value="dark"]').click();
    const roles = await page.evaluate(() => {
      const cs = getComputedStyle(document.documentElement);
      return { fill: cs.getPropertyValue('--sp1-fill').trim(), d: cs.getPropertyValue('--sp1-d').trim() };
    });
    expect(roles.fill.toUpperCase()).toBe(roles.d.toUpperCase());
  });
});

test.describe('하이라이트 · 인터페이스 색', () => {
  test('다른 테마에서도 후보색으로 강제하고, 새로 열어도 남으며, 자동으로 되돌린다', async ({ page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('iseohyun_settings_v1', JSON.stringify({ theme: 'light', fontScale: '1' }));
    });
    await page.goto('/index.html#/settings.html');
    await expect(page.locator('.set-card[data-section="basic"]')).toBeVisible();

    const accentRow = page.locator('[data-accent-row="accent"]');
    const uiRow = page.locator('[data-accent-row="ui"]');
    await expect(accentRow.locator('.color-swatch')).toHaveCount(8);
    await expect(uiRow.locator('.color-swatch')).toHaveCount(8);
    const rootStyle = name => page.evaluate(n => document.documentElement.style.getPropertyValue(n), name);
    expect(await rootStyle('--active')).toBe('');

    // 하이라이트 = 파랑: 선택 면이 옅은 파랑으로. 비활성 탭은 그대로 테마의 음영
    const idleTabBg = () => page.evaluate(() => {
      const tab = document.querySelector('.app-tab:not([aria-selected="true"])');
      return tab ? getComputedStyle(tab).backgroundColor : null;
    });
    const tabBefore = await idleTabBg();
    await accentRow.locator('[data-value="#1E88E5"]').click();
    await expect(accentRow.locator('[data-value="#1E88E5"]')).toHaveAttribute('aria-pressed', 'true');
    const face = await rootStyle('--active');
    expect(face).toMatch(/^#[0-9A-F]{6}$/);
    if (tabBefore) {
      expect(await idleTabBg()).toBe(tabBefore);
    }

    // 인터페이스 = 주황: 켜진 메뉴 글자가 선택 면 위에서 4.5:1 이상
    await uiRow.locator('[data-value="#FB8C00"]').click();
    const text = await rootStyle('--sidebar-active-color');
    expect(text).toMatch(/^#[0-9A-F]{6}$/);
    const ratio = await page.evaluate(([a, b]) => window.SiteModules.ColorMath.contrast(a, b), [text, face]);
    expect(ratio).toBeGreaterThanOrEqual(4.5);

    // 새로 열어도 남는다 (화면을 그리기 전에 먼저 적용)
    await page.reload();
    await expect(page.locator('.set-card[data-section="basic"]')).toBeVisible();
    expect(await rootStyle('--active')).toBe(face);
    expect(await rootStyle('--sidebar-active-color')).toBe(text);

    // 어둡게로 바꾸면 같은 후보가 어두운 면으로 다시 계산된다
    await page.locator('[data-setting="theme"][data-value="dark"]').click();
    const darkFace = await rootStyle('--active');
    expect(darkFace).not.toBe(face);
    await expect(page.locator('[data-accent-row="accent"] [data-value="#1E88E5"]')).toHaveAttribute('aria-pressed', 'true');

    // 자동으로 되돌리면 테마의 값으로
    await page.locator('[data-accent-row="accent"] [data-value="auto"]').click();
    await page.locator('[data-accent-row="ui"] [data-value="auto"]').click();
    expect(await rootStyle('--active')).toBe('');
    expect(await rootStyle('--sidebar-active-color')).toBe('');
    expect(await page.evaluate(() => localStorage.getItem('iseohyun_accent_tokens_v1'))).toBeNull();
  });
});
