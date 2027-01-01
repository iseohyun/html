const { test, expect } = require('@playwright/test');

test.describe('프로젝트 탭 (promo)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/index.html#/promo.html');
    await expect(page.locator('.promo-section').first()).toBeVisible();
  });

  test('보기 전환과 검색은 헤더의 설정 아이콘 안에 있다', async ({ page }) => {
    // 떠 있던 보기 전환 버튼은 없다
    await expect(page.locator('#promo-view-toggle-btn')).toHaveCount(0);
    await expect(page.locator('#header-filter-btn')).toBeHidden();

    const settingsBtn = page.locator('#header-settings-btn');
    await expect(settingsBtn).toBeVisible();
    await settingsBtn.click();

    // 보기: 아이콘(기본) -> 카드
    await expect(page.locator('.pill-btn[data-view="icon"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.promo-icon-grid').first()).toBeVisible();
    await page.locator('.pill-btn[data-view="card"]').click();
    await expect(page.locator('.promo-grid').first()).toBeVisible();
    await expect(page.locator('.promo-icon-grid')).toHaveCount(0);

    // 검색: 맞는 프로젝트만 남고, 없으면 안내가 나온다
    const total = await page.locator('.promo-grid > *').count();
    await page.locator('#promo-search-input').fill('movie');
    await expect.poll(() => page.locator('.promo-grid > *').count()).toBeLessThan(total);
    await expect(page.locator('.promo-grid')).toContainText('Movie Player');
    await page.locator('#promo-search-input').fill('zzz-없는-검색어');
    await expect(page.locator('.promo-empty')).toBeVisible();

    // 고른 보기는 새로 열어도 남아 있다
    await page.reload();
    await expect(page.locator('.promo-grid').first()).toBeVisible();
  });

  test('분류 안에서는 최근에 업데이트된 프로젝트가 앞에 온다', async ({ page }) => {
    const mismatches = await page.evaluate(async () => {
      const data = await (await fetch('/promo.json')).json();
      const latest = item => {
        if (Array.isArray(item.items)) return Math.max(0, ...item.items.map(latest));
        const log = [].concat(item.changelog || item.변경이력 || []);
        let best = 0;
        log.forEach(entry => {
          const text = typeof entry === 'string' ? entry : ((entry && (entry.date || entry.날짜)) || '');
          const m = /(\d{4})[.\-\/]\s*(\d{1,2})[.\-\/]\s*(\d{1,2})/.exec(String(text));
          if (m) best = Math.max(best, new Date(+m[1], +m[2] - 1, +m[3]).getTime());
        });
        return best;
      };
      const sectionEls = [...document.querySelectorAll('.promo-section')];
      const problems = [];
      data.sections.filter(sec => (sec.items || []).length).forEach((sec, i) => {
        const expected = sec.items.map((item, index) => ({ title: item.title, time: latest(item), index }))
          .sort((a, b) => (b.time - a.time) || (a.index - b.index)).map(x => x.title);
        const shown = [...sectionEls[i].querySelectorAll('.promo-icon-item, .promo-icon-group')].map(el => el.textContent.trim());
        expected.forEach((title, k) => { if (!shown[k] || !shown[k].includes(title)) problems.push(`${sec.title}: ${k}번째 기대 "${title}" / 실제 "${shown[k]}"`); });
      });
      return problems;
    });
    expect(mismatches).toEqual([]);
  });

  test('묶음 항목은 앱 아이콘을 2열 격자로 보인다 (3~4개 2x2, 2개 2x1)', async ({ page }) => {
    const groups = await page.evaluate(() => [...document.querySelectorAll('.promo-icon-group')].map(g => {
      const cells = [...g.querySelectorAll('.promo-icon-group-cell')].map(c => c.getBoundingClientRect());
      return {
        label: g.querySelector('.promo-icon-group-label').textContent,
        cols: new Set(cells.map(r => Math.round(r.left))).size,
        rows: new Set(cells.map(r => Math.round(r.top))).size,
        names: [...g.querySelectorAll('.promo-icon-label')].map(n => n.textContent)
      };
    }));
    const byLabel = Object.fromEntries(groups.map(g => [g.label, g]));
    expect(Object.keys(byLabel).sort()).toEqual(['정보', '모듈', '취미', '퀴즈퀴즈', '편의 기능', '수영', '홍보', '크롤링', '수강신청'].sort());
    // 단어 암기는 개발중이라 로그인하지 않으면 빠진다 (3개도 2열이라 2x2 자리)
    expect(byLabel['퀴즈퀴즈']).toMatchObject({ cols: 2, rows: 2 });
    expect([...byLabel['퀴즈퀴즈'].names].sort()).toEqual(['문자 암기', '지도 퀴즈', '캐릭터 퀴즈'].sort());
    expect(byLabel['정보']).toMatchObject({ cols: 2, rows: 3 });
    expect([...byLabel['정보'].names].sort()).toEqual(['둘레길', '이슈', '일본 행사', '행사', '홈쇼핑'].sort());

    // 정보 · 퀴즈퀴즈의 각 앱을 열면 해당 앱의 개별 링크(CNAME + GitHub)만 중복 없이 표시된다
    await page.locator('.promo-icon-group', { hasText: '정보' }).locator('.promo-icon-group-cell', { hasText: '둘레길' }).click();
    await expect(page.locator('#promo-detail-modal')).toHaveClass(/active/);
    await expect(page.locator('#promo-detail-title-group .promo-detail-link-btn')).toHaveCount(2);
    await expect(page.locator('#promo-detail-title-group a[href="https://dullegil.iseohyun.com/"]')).toBeVisible();
    await expect(page.locator('#promo-detail-title-group a[href="https://github.com/iseohyun/dullegil"]')).toBeVisible();
    await expect(page.locator('#promo-detail-title-group a[href="https://homeshopping.iseohyun.com/"]')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('#promo-detail-modal')).not.toHaveClass(/active/);

    await page.locator('.promo-icon-group', { hasText: '퀴즈퀴즈' }).locator('.promo-icon-group-cell', { hasText: '문자 암기' }).click();
    await expect(page.locator('#promo-detail-modal')).toHaveClass(/active/);
    await expect(page.locator('#promo-detail-title-group .promo-detail-link-btn')).toHaveCount(2);
    await expect(page.locator('#promo-detail-title-group a[href="https://charquiz.iseohyun.com/"]')).toBeVisible();
    await expect(page.locator('#promo-detail-title-group a[href="https://github.com/iseohyun/CharQuiz"]')).toBeVisible();
    await expect(page.locator('#promo-detail-title-group a[href="https://namequiz.iseohyun.com/"]')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('#promo-detail-modal')).not.toHaveClass(/active/);
    expect(byLabel['모듈']).toMatchObject({ cols: 2, rows: 2 });
    expect(byLabel['편의 기능']).toMatchObject({ cols: 2, rows: 2, names: expect.arrayContaining(['Music Player', '영상음악 재생기', 'Virtual Mouse', 'Plans']) });
    expect(byLabel['수영']).toMatchObject({ cols: 2, rows: 2 });
    expect([...byLabel['수영'].names].sort()).toEqual(['Swimmers', 'Take Your Mark', '훈련용 오디오 생성기'].sort());
    expect([...byLabel['홍보'].names].sort()).toEqual(['거제몽꾸', '야호트래블', '해풍단'].sort());
    expect(byLabel['취미'].names.length).toBe(3);
    expect(byLabel['크롤링']).toMatchObject({ cols: 2, rows: 1, names: ['네이버페이 결제내역', '쿠팡 결제내역'] });
    expect(byLabel['수강신청']).toMatchObject({ cols: 1, rows: 1, names: ['수영장 수강신청 도우미'] });

    // 반화면(700px)에서도 묶음은 2열을 유지하고, 긴 앱 이름은 약 한글 5자·영문 10자(10ch) 폭에서 줄바꿈된다
    await page.setViewportSize({ width: 700, height: 800 });
    const halfCheck = await page.evaluate(() => {
      const mod = [...document.querySelectorAll('.promo-icon-group')]
        .find(g => g.querySelector('.promo-icon-group-label')?.textContent === '모듈');
      const cells = [...mod.querySelectorAll('.promo-icon-group-cell')].map(c => c.getBoundingClientRect());
      const longLabel = [...mod.querySelectorAll('.promo-icon-label')]
        .find(el => el.textContent.includes('카톡 대화 애니메이션'));
      const cs = getComputedStyle(longLabel);
      return {
        cols: new Set(cells.map(r => Math.round(r.left))).size,
        labelWidth: Math.round(longLabel.getBoundingClientRect().width),
        labelHeight: Math.round(longLabel.getBoundingClientRect().height),
        lineHeight: parseFloat(cs.lineHeight)
      };
    });
    expect(halfCheck.cols).toBe(2);
    expect(halfCheck.labelHeight).toBeGreaterThan(halfCheck.lineHeight * 1.4);
  });

  test('크롬 확장 대분류에 크롤링 · 수강신청 묶음이 있다', async ({ page }) => {
    const section = page.locator('.promo-section', { has: page.locator('.promo-section-heading', { hasText: '크롬 확장' }) });
    await expect(section).toHaveCount(1);
    expect((await section.locator('.promo-icon-group-label').allTextContents()).sort()).toEqual(['수강신청', '크롤링'].sort());
  });

  test('분류 이름(Web App 등)은 없고, 프로젝트 묶음의 칸을 누르면 그 프로젝트의 상세 창이 열린다', async ({ page }) => {
    await expect(page.locator('.promo-section-heading', { hasText: /Web App|Desktop App|Android App/ })).toHaveCount(0);
    const cell = page.locator('.promo-icon-group', { hasText: '모듈' }).locator('.promo-icon-group-cell', { hasText: 'Webpointer' });
    await cell.click();
    await expect(page.locator('#promo-detail-title-group')).toContainText('Webpointer');
  });

  test('카드 보기에서는 프로젝트 묶음을 풀어 프로젝트마다 카드 한 장', async ({ page }) => {
    await page.locator('#header-settings-btn').click();
    await page.locator('.pill-btn[data-view="card"]').click();
    await expect(page.locator('.promo-card', { hasText: 'Webpointer' })).toHaveCount(1);
    await expect(page.locator('.promo-card', { hasText: '거시배 몽꾸와 야르' })).toHaveCount(1);
  });

  test('분류 머리의 화살표는 오른쪽 끝에 붙는다', async ({ page }) => {
    const gap = await page.locator('.promo-section-header').first().evaluate(header => {
      const chevron = header.querySelector('.promo-section-chevron');
      const padRight = parseFloat(getComputedStyle(header).paddingRight);
      return header.getBoundingClientRect().right - padRight - chevron.getBoundingClientRect().right;
    });
    expect(Math.abs(gap)).toBeLessThan(3);
  });

  test('상세 창: 링크는 프로젝트 배지 바로 뒤에 있고, 창이 열린 동안 뒤의 페이지는 스크롤되지 않는다', async ({ page }) => {
    await page.locator('.promo-icon-group-cell', { hasText: '영상음악 재생기' }).first().click();
    const modal = page.locator('#promo-detail-modal');
    await expect(modal).toHaveClass(/active/);

    // 배지 다음 형제가 링크 버튼
    const nextIsLink = await page.locator('.promo-detail-project-badge').evaluate(badge =>
      !!badge.nextElementSibling && badge.nextElementSibling.classList.contains('promo-detail-link-btn'));
    expect(nextIsLink).toBe(true);
    await expect(page.locator('.promo-detail-body .promo-detail-link-btn')).toHaveCount(0);

    // 상세 창 위에서 휠을 끝까지 굴려도 페이지는 그대로다
    const scrollTop = () => page.evaluate(() => document.getElementById('app-main').scrollTop);
    const before = await scrollTop();
    await page.locator('.promo-detail-body').hover();
    for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 900);
    await page.waitForTimeout(300);
    expect(await scrollTop()).toBe(before);
    expect(await page.evaluate(() => getComputedStyle(document.getElementById('app-main')).overflowY)).toBe('hidden');

    // 닫으면 다시 스크롤된다
    await page.keyboard.press('Escape');
    await expect(modal).not.toHaveClass(/active/);
    expect(await page.evaluate(() => getComputedStyle(document.getElementById('app-main')).overflowY)).not.toBe('hidden');
  });

  test('개발중 프로젝트(내 AI비서 · 단어 암기)는 로그인하지 않으면 보이지 않고, 로그인하면 빨간 점과 함께 보인다', async ({ page }) => {
    const label = text => page.locator('.promo-icon-label', { hasText: new RegExp('^' + text + '$') });
    await expect(label('Virtual Mouse')).toBeVisible();
    await expect(label('내 AI비서')).toHaveCount(0);
    await expect(label('단어 암기')).toHaveCount(0);
    await expect(label('문자 암기')).toBeVisible();

    // 로그인한 사용자(관리자가 아니어도): 보이고 이름 뒤에 빨간 점
    await page.evaluate(() => {
      window.SiteModules.Auth.isSignedIn = () => true;
      window.__promoRerender();
    });
    await expect(label('내 AI비서')).toBeVisible();
    await expect(label('내 AI비서').locator('.promo-dev-dot')).toHaveCount(1);
    await expect(label('단어 암기').locator('.promo-dev-dot')).toHaveCount(1);
    await expect(label('Virtual Mouse').locator('.promo-dev-dot')).toHaveCount(0);
  });

  test('서브사이트 지도 탭: CNAME 서브사이트 SVG 트리를 그리고 노드 클릭 시 상세 정보와 링크를 표시한다', async ({ page }) => {
    const tabs = page.locator('#header-tabs .app-tab');
    await expect(tabs).toHaveText(['Welcome', '프로젝트', '서브사이트 지도']);
    await tabs.nth(2).click();
    await expect(page).toHaveURL(/#\/subsites\.html$/);
    await expect(page.locator('#header-title')).toHaveText('iseohyun.com');
    await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');

    const svg = page.locator('#subsites-map-svg');
    await expect(svg).toBeVisible();
    await expect(svg.locator('.sm-root-node')).toContainText('iseohyun.com');
    expect(await svg.locator('.sm-site-node').count()).toBeGreaterThanOrEqual(20);

    // 노드 클릭 시 상세 카드에 CNAME 매핑과 링크가 표시된다
    const charNode = svg.locator('.sm-site-node[data-host="charquiz.iseohyun.com"]');
    await expect(charNode).toBeVisible();
    await charNode.click();
    await expect(page.locator('#sm-detail-card')).toContainText('charquiz.iseohyun.com → iseohyun.github.io');
    await expect(page.locator('#sm-detail-card a[href="https://charquiz.iseohyun.com/"]')).toBeVisible();

    // 검색 입력 시 일치하지 않는 노드는 흐려진다
    await page.locator('#sm-search-input').fill('dullegil');
    await expect(svg.locator('.sm-site-node[data-host="dullegil.iseohyun.com"]')).not.toHaveClass(/is-dim/);
    await expect(charNode).toHaveClass(/is-dim/);

    // 검색 초기화 후 「CNAME 서브사이트 지도」 카드 펼치기 → 둥근 표에 https:// 생략 + sub-site 강조 + A-Z 정렬 출력
    await page.locator('#sm-search-input').fill('');
    const toggleBtn = page.locator('#sm-list-toggle');
    await expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    await toggleBtn.click();
    await expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#sm-toolbar-card')).toHaveClass(/is-expanded/);
    await expect(page.locator('#sm-address-table')).toBeVisible();

    const addrs = await page.locator('#sm-address-list .sm-addr-link').allTextContents();
    expect(addrs.length).toBeGreaterThanOrEqual(20);
    expect(addrs.every(a => /^https:\/\/[a-z0-9-]+\.iseohyun\.com/.test(a.trim()))).toBe(true);
    const sortedAddrs = [...addrs].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
    expect(addrs).toEqual(sortedAddrs);
    await expect(page.locator('#sm-address-list .sm-addr-sub').first()).toBeVisible();

    // 다시 클릭하면 접힌다
    await toggleBtn.click();
    await expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
  });
});

test.describe('헤더 탭의 색과 자동 스크롤', () => {
  test('탭 글자색은 방문 여부와 상관없이 같고, 켜진 탭이 보이는 곳으로 스크롤된다', async ({ page }) => {
    await page.setViewportSize({ width: 700, height: 800 });
    // 초등수학 13편: 탭 줄이 화면보다 길다
    await page.goto('/index.html#/math/elementary/5-1.html');
    await expect(page.locator('#header-title')).toHaveText('5학년 1학기');

    const nav = page.locator('#header-tabs');
    const selected = page.locator('#header-tabs .app-tab[aria-selected="true"]');
    await expect(selected).toHaveCount(1);
    expect(await nav.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);

    // 켜진 탭이 탭 줄 안에 온전히 보인다
    const visible = await selected.evaluate(tab => {
      const navRect = tab.parentElement.getBoundingClientRect();
      const rect = tab.getBoundingClientRect();
      return rect.left >= navRect.left - 1 && rect.right <= navRect.right + 1;
    });
    expect(visible).toBe(true);

    // 방문한 문서의 탭과 방문하지 않은 문서의 탭 색이 같다 (이전 탭을 눌러 방문 기록을 만든 뒤 비교)
    const tabs = page.locator('#header-tabs .app-tab[aria-selected="false"]');
    const clickedLabel = await tabs.first().textContent();
    await tabs.first().click();
    // 누른 탭의 문서로 바뀔 때까지 기다린다 (켜진 탭 수 1은 바뀌기 전 탭 줄에서도 맞아서 기다림이 되지 않는다)
    await expect(page.locator('#header-tabs .app-tab[aria-selected="true"]')).toHaveText(clickedLabel);
    // 마우스를 탭 줄 밖(본문)으로 옮긴다: 누른 자리에 두면 제목이 짧아져 밀려온 옆 탭이 호버 색(0.15초 전환)이 된다
    await page.mouse.move(350, 600);
    // 호버가 풀리는 전환이 끝나 색이 하나로 모일 때까지 기다린다. 탭 찾기와 색 읽기는 한 번의 evaluate 안에서 한다
    // (locator.evaluateAll은 둘 사이에 탭 줄이 바뀌면 떨어져 나간 탭의 빈 색 ""만 읽고 그냥 통과한다)
    await expect.poll(() => page.evaluate(() =>
      [...new Set([...document.querySelectorAll('#header-tabs .app-tab[aria-selected="false"]')].map(el => getComputedStyle(el).color))]
    )).toHaveLength(1);
  });
});

test.describe('헤더 탭 줄의 스크롤 버튼과 끌어서 밀기', () => {
  test('탭이 다 보이면 스크롤 버튼이 없다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/index.html#/calendar');
    await expect(page.locator('#header-tabs .app-tab')).toHaveCount(3);
    await expect(page.locator('#header-tabs-prev')).toBeHidden();
    await expect(page.locator('#header-tabs-next')).toBeHidden();
  });

  test('탭이 넘치면 가려진 쪽에 버튼이 생기고, 누르면 그쪽으로 밀린다', async ({ page }) => {
    await page.setViewportSize({ width: 700, height: 800 });
    // 초등 수학의 개론: 탭 줄(개론 + 12편)이 넘치고 켜진 탭은 맨 앞에 있다
    await page.goto('/index.html#/math/elementary/index.html');
    await expect(page.locator('#header-tabs .app-tab[aria-selected="true"]')).toHaveCount(1);

    const nav = page.locator('#header-tabs');
    const prev = page.locator('#header-tabs-prev');
    const next = page.locator('#header-tabs-next');
    await expect(next).toBeVisible();
    await expect(prev).toBeHidden();

    const before = await nav.evaluate(el => el.scrollLeft);
    await next.click();
    await expect.poll(() => nav.evaluate(el => el.scrollLeft)).toBeGreaterThan(before + 50);
    await expect(prev).toBeVisible();

    // 끝까지 가면 뒤쪽 버튼은 사라진다
    await nav.evaluate(el => el.scrollTo({ left: el.scrollWidth, behavior: 'instant' }));
    await expect(next).toBeHidden();
    await expect(prev).toBeVisible();
  });

  test('탭 줄을 마우스로 끌어서 밀 수 있고, 끌다가 놓아도 탭이 눌리지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 700, height: 800 });
    await page.goto('/index.html#/math/elementary/index.html');
    await expect(page.locator('#header-tabs .app-tab[aria-selected="true"]')).toHaveCount(1);

    const nav = page.locator('#header-tabs');
    const box = await nav.boundingBox();
    const startX = box.x + box.width - 30;
    const y = box.y + box.height / 2;
    const before = await nav.evaluate(el => el.scrollLeft);
    const urlBefore = page.url();

    await page.mouse.move(startX, y);
    await page.mouse.down();
    await page.mouse.move(startX - 80, y, { steps: 4 });
    await page.mouse.move(startX - 220, y, { steps: 6 });
    await page.mouse.up();

    await expect.poll(() => nav.evaluate(el => el.scrollLeft)).toBeGreaterThan(before + 150);
    await page.waitForTimeout(300);
    expect(page.url()).toBe(urlBefore);

    // 끌지 않고 그냥 누르면 평소처럼 그 탭으로 이동한다
    const other = page.locator('#header-tabs .app-tab[aria-selected="false"]').last();
    const label = await other.textContent();
    await other.scrollIntoViewIfNeeded();
    await other.click();
    await expect(page.locator('#header-title')).toHaveText(label);
  });
});
