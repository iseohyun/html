const { test, expect } = require('@playwright/test');

const WEB3FORMS_URL = 'https://api.web3forms.com/submit';

test.describe('로그인 · 문의 창 및 레일 아래쪽 기본 아이콘', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/index.html');
    await expect(page.locator('#nav-login')).toBeVisible();
  });

  test('레일 아래쪽 기본 아이콘은 설정 · 로그인 · 정보 3종이며, 우하단 버튼과 옛 아이콘은 없다', async ({ page }) => {
    await expect(page.locator('#kakao-fab-btn')).toHaveCount(0);
    await expect(page.locator('#nav-kakao-channel')).toHaveCount(0);
    await expect(page.locator('#nav-promo')).toHaveCount(0);
    await expect(page.locator('#nav-help')).toHaveCount(0);

    // 검색(설정 위) · 설정 · 로그인 · 정보 순서대로 배치
    const bottomIds = await page.locator('#sidebar-nav .nav-group').last().locator('.nav-item').evaluateAll(els => els.map(e => e.id));
    expect(bottomIds).toEqual(['nav-search', 'nav-settings', 'nav-login', 'nav-info']);

    // 설정 아이콘은 전체 설정 페이지로 바로 진입
    await page.locator('#nav-settings').click();
    await expect(page).toHaveURL(/#\/settings\.html$/);
    await expect(page.locator('.set-card[data-section="basic"]')).toBeVisible();

    // 정보 아이콘은 서랍(패널)을 열고 1. 사이트 소개 · 2. 사용된 오픈소스 · 3. 도움말과 버전 확인 버튼을 보여 주며, 기본적으로 QnA 페이지를 표시한다(표준)
    await page.locator('#nav-info').click();
    await expect(page.locator('#tab-info')).toBeVisible();
    await expect(page.locator('#panel-title')).toHaveText('정보');
    await expect(page).toHaveURL(/#\/qna\.html$/);
    await expect(page.locator('#header-title')).toHaveText('QnA');
    await expect(page.locator('.qna-q-text')).toHaveText(['어떻게 질문하나요?', '사이트 저작권 방침은 어떻게 되나요?']);
    await expect(page.locator('#tab-info .info-drawer-link')).toContainText(['1. 사이트 소개', '2. 사용된 오픈소스', '단축키', 'QnA']);
    const verBtn = page.locator('#panel-version-btn');
    await expect(verBtn).toBeVisible();
    await expect(verBtn).toContainText('v2.0.0');
    await verBtn.click();
    await expect(page.locator('#header-toast')).toContainText('최신 버전입니다');

    // 2. 사용된 오픈소스 클릭 시 별도 페이지(#/opensource.html)로 이동하며 본문 타이틀은 생략된다
    await page.locator('#tab-info a[href="#/opensource.html"]').click();
    await expect(page).toHaveURL(/#\/opensource\.html$/);
    await expect(page.locator('#header-title')).toHaveText('사용된 오픈소스');
    await expect(page.locator('#title-container')).toHaveCount(0);
    // 표준: 카테고리별 2열 표(| 항목 | 내용(출처+버전)+라이선스 |) + 지도(iseohyun/geo) · 교통(iseohyun/transit) · 라이브러리
    await expect(page.locator('article h2')).toHaveText(['지도 자료 · 출처', '교통 자료 · 출처', '라이브러리 · 아이콘 · 글꼴']);
    const osTables = page.locator('article table');
    await expect(osTables).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
      await expect(osTables.nth(i).locator('thead th')).toHaveText(['항목', '내용']);
    }
    await expect(osTables.nth(0)).toContainText('iseohyun/geo');
    await expect(osTables.nth(1)).toContainText('iseohyun/transit');
    await expect(osTables.nth(2)).toContainText('Highlight.js');

    // 3. 도움말 › QnA: 별도 QnA 페이지(#/qna.html)에 Q&A 2건과 페이지 내 검색이 동작한다
    await page.locator('#tab-info a[href="#/qna.html"]').click();
    await expect(page).toHaveURL(/#\/qna\.html$/);
    await expect(page.locator('#header-title')).toHaveText('QnA');
    await expect(page.locator('#title-container')).toHaveCount(0);
    await expect(page.locator('.qna-q-text')).toHaveText(['어떻게 질문하나요?', '사이트 저작권 방침은 어떻게 되나요?']);
    await page.locator('#qna-search-input').fill('저작권');
    await expect(page.locator('.qna-item:visible')).toHaveCount(1);
    await expect(page.locator('.qna-item:visible .qna-q-text')).toHaveText('사이트 저작권 방침은 어떻게 되나요?');
    await page.locator('#qna-search-input').fill('없는검색어xyz');
    await expect(page.locator('#qna-empty')).toBeVisible();

    // 3. 도움말 › 단축키: Alt 키 바인딩 배지 안내가 들어 있다
    await page.locator('#tab-info a[href="#/settings-keys.html"]').click();
    await expect(page).toHaveURL(/#\/settings-keys\.html$/);
    await expect(page.locator('article')).toContainText('단축키 배지 보기');
    await expect(page.locator('article')).toContainText('ALT');
  });

  test('로그인 아이콘을 누르면 로그인 플랫폼 버튼이 위쪽에, hr 아래에 추가 서비스(채팅 · 메일 · 문의하기)가 나온다', async ({ page }) => {
    const popover = page.locator('#contact-popover');
    await expect(popover).toBeHidden();

    await page.locator('#nav-login').click();
    await expect(popover).toBeVisible();
    await expect(popover.locator('#contact-login-providers')).toBeVisible();
    await expect(popover.locator('#contact-login-providers .contact-provider-name')).toHaveText(['Google 로그인', '네이버 로그인', '카카오 로그인']);
    await expect(popover.locator('hr.contact-divider')).toBeVisible();
    await expect(popover.locator('.contact-action:visible')).toHaveText(['카카오톡 1:1 채팅', '메일로 문의', '문의하기']);
    await expect(popover.locator('a.contact-action').nth(0)).toHaveAttribute('href', 'http://pf.kakao.com/_ETRrX/chat');
    await expect(popover.locator('a.contact-icon-action')).toHaveAttribute('href', 'http://pf.kakao.com/_ETRrX');

    // 메일 폼은 눌러야 옆의 대화창에 열린다
    await expect(page.locator('#contact-mail-form')).toBeHidden();
    await page.locator('#contact-mail-toggle').click();
    await expect(page.locator('#contact-mail-form')).toBeVisible();

    // Esc 는 대화창을 먼저 닫고, 한 번 더 누르면 로그인 · 문의 창을 닫는다
    await page.keyboard.press('Escape');
    await expect(page.locator('#contact-mail-window')).toBeHidden();
    await expect(popover).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(popover).toBeHidden();
  });

  test('좁은 화면에서도 로그인 플랫폼 목록과 추가 서비스가 창 안에 펼쳐진다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.locator('#header-menu-btn').click();
    await page.locator('#nav-login').click();
    const panel = page.locator('#contact-login-providers');
    await expect(panel).toBeVisible();
    const panelBox = await panel.boundingBox();
    expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(390);
  });

  test('메일: 앞서 난 오류는 다음에 보낼 때 진단으로 몰래 붙고, 보낸 뒤에는 비운다', async ({ page }) => {
    let fail = true;
    const sent = [];
    await page.route(WEB3FORMS_URL, route => {
      sent.push(route.request().postDataJSON());
      if (fail) route.fulfill({ status: 400, json: { success: false, message: 'Invalid access key' } });
      else route.fulfill({ json: { success: true, message: 'ok' } });
    });

    await page.locator('#nav-login').click();
    await page.locator('#contact-mail-toggle').click();
    await page.locator('#contact-message').fill('첫 번째 문의 내용');
    await page.locator('#contact-submit-btn').click();
    await expect(page.locator('#contact-result')).toContainText('보내지 못했습니다');

    fail = false;
    await page.locator('#contact-submit-btn').click();
    await expect(page.locator('#contact-result')).toContainText('보냈습니다');
    expect(sent[1].diagnostics).toContain('Invalid access key');
    expect(sent[1].diagnostics).toContain('빌드:');
    // 화면에는 진단이 보이지 않는다
    await expect(page.locator('#contact-mail-window')).not.toContainText('Invalid access key');

    await page.locator('#contact-message').fill('두 번째 문의 내용');
    await page.locator('#contact-submit-btn').click();
    await expect(page.locator('#contact-result')).toContainText('보냈습니다');
    expect(sent[2].diagnostics).toBeUndefined();
  });

  test('대화창: 메일 · 문의하기는 문의 창 오른쪽에 아래를 맞춰 하나씩 뜬다', async ({ page }) => {
    const popover = page.locator('#contact-popover');
    const mail = page.locator('#contact-mail-window');
    const chat = page.locator('#contact-chat-window');
    await page.locator('#nav-login').click();

    await page.locator('#contact-mail-toggle').click();
    await expect(mail).toBeVisible();
    await expect(page.locator('#contact-mail-toggle')).toHaveAttribute('aria-expanded', 'true');
    const box = await popover.boundingBox();
    const mailBox = await mail.boundingBox();
    expect(mailBox.x).toBeGreaterThanOrEqual(box.x + box.width);
    expect(mailBox.x - (box.x + box.width)).toBeLessThan(20);
    expect(Math.abs((mailBox.y + mailBox.height) - (box.y + box.height))).toBeLessThan(2);

    // 문의하기를 열면 메일 창은 닫힌다
    await page.locator('#contact-dm-toggle').click();
    await expect(chat).toBeVisible();
    await expect(mail).toBeHidden();
    await expect(chat).toContainText('로그인하면 관리자와 대화할 수 있어요');

    // 대화창 안을 눌러도 문의 창은 닫히지 않고, 바깥을 누르면 모두 닫힌다
    await chat.locator('.contact-window-title').click();
    await expect(popover).toBeVisible();
    await page.mouse.click(1200, 100);
    await expect(popover).toBeHidden();
    await expect(chat).toBeHidden();
  });

  test('대화창: 크게 보기 단추와 오른쪽 위 모서리 끌기로 크기를 바꾸고, 크기를 기억한다', async ({ page }) => {
    const mail = page.locator('#contact-mail-window');
    await page.locator('#nav-login').click();
    await page.locator('#contact-mail-toggle').click();
    const before = await mail.boundingBox();

    const max = mail.locator('.contact-window-max');
    await max.click();
    await expect(max).toHaveAttribute('aria-pressed', 'true');
    const big = await mail.boundingBox();
    expect(big.width).toBeGreaterThan(before.width + 100);
    expect(big.height).toBeGreaterThan(before.height);
    await max.click();
    await expect(max).toHaveAttribute('aria-pressed', 'false');
    const back = await mail.boundingBox();
    expect(Math.abs(back.width - before.width)).toBeLessThan(2);

    // 오른쪽 위 모서리를 오른쪽 · 위로 끌면 커지고, 아래 끝은 그대로다
    const grip = await mail.locator('.contact-window-grip').boundingBox();
    await page.mouse.move(grip.x + 8, grip.y + 8);
    await page.mouse.down();
    await page.mouse.move(grip.x + 108, grip.y - 52, { steps: 5 });
    await page.mouse.up();
    const dragged = await mail.boundingBox();
    expect(dragged.width).toBeGreaterThan(before.width + 80);
    expect(dragged.height).toBeGreaterThan(before.height + 30);
    expect(Math.abs((dragged.y + dragged.height) - (before.y + before.height))).toBeLessThan(2);

    // 다시 열어도 그 크기
    await page.reload();
    await page.locator('#nav-login').click();
    await page.locator('#contact-mail-toggle').click();
    const again = await mail.boundingBox();
    expect(Math.abs(again.width - dragged.width)).toBeLessThan(2);
  });

  test('대화창: 좁은 화면에서는 화면 가장자리에 맞춰 뜬다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.locator('#header-menu-btn').click();
    await page.locator('#nav-login').click();
    await page.locator('#contact-mail-toggle').click();
    const mail = page.locator('#contact-mail-window');
    await expect(mail).toBeVisible();
    const box = await mail.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(11);
    expect(box.x + box.width).toBeLessThanOrEqual(379);
    expect(box.height).toBeGreaterThan(700);
    await expect(mail.locator('.contact-window-grip')).toBeHidden();
    await expect(mail.locator('.contact-window-max')).toBeHidden();
  });

  test('레일의 로그인 아이콘은 노란색이 아니라 다른 레일 아이콘과 같은 강조색을 쓴다', async ({ page }) => {
    const contact = page.locator('#nav-login');
    await contact.click();
    await expect(contact).toHaveClass(/active/);
    const colors = await page.evaluate(() => {
      const contactEl = document.getElementById('nav-login');
      const other = Array.from(document.querySelectorAll('#sidebar-nav .nav-item')).find(n => n !== contactEl);
      other.classList.add('active');
      const result = { contact: getComputedStyle(contactEl).backgroundColor, other: getComputedStyle(other).backgroundColor };
      other.classList.remove('active');
      return result;
    });
    expect(colors.contact).not.toBe('rgb(254, 229, 0)');
    expect(colors.contact).toBe(colors.other);
  });

  test('카카오: 등록하지 않은 주소에서는 로그인 창을 열지 않고 이유를 보여 준다', async ({ page }) => {
    await page.locator('#nav-login').click();
    await page.locator('[data-provider="kakao"]').click();
    await expect(page.locator('#contact-auth-status')).toContainText('카카오 로그인을 쓸 수 없습니다');
    await expect(page.locator('#contact-auth-status')).toHaveClass(/is-error/);
  });

  // 카카오 · 네이버: 로그인 화면 → 콜백 페이지 → 로그인 함수까지 같은 흐름
  const OAUTH_CASES = [
    { id: 'kakao', name: '카카오', authorize: 'https://kauth.kakao.com/oauth/authorize', clientId: 'e10f5dba1343212a115708b84584dad0' },
    { id: 'naver', name: '네이버', authorize: 'https://nid.naver.com/oauth2.0/authorize', clientId: 'f1zKks6XzuAlapalQCEi' }
  ];
  for (const c of OAUTH_CASES) {
    test(`${c.name}: 로그인 창이 돌려준 인가 코드와 state 를 로그인 함수에 보낸다`, async ({ page, baseURL }) => {
      const origin = new URL(baseURL).origin;
      const endpoint = `https://login.test/${c.id}Login`;
      // 이 테스트 서버 주소를 허용하고, 이 로그인의 함수 주소를 가짜로 바꾼다
      await page.route('**/modules/core/site-config.js*', async route => {
        const res = await route.fetch();
        const text = (await res.text())
          .replace(/"http:\/\/localhost:8137"\]\)/g, `"http://localhost:8137", "${origin}"])`)
          .replace(new RegExp(`loginEndpoint: "[^"]+/${c.id}Login"`), `loginEndpoint: "${endpoint}"`);
        await route.fulfill({ response: res, body: text });
      });
      // 로그인 화면은 바로 콜백 페이지로 돌려보낸다
      let authorizeUrl = null;
      await page.context().route(`${c.authorize}**`, route => {
        authorizeUrl = new URL(route.request().url());
        const back = `${authorizeUrl.searchParams.get('redirect_uri')}?code=test-code&state=${authorizeUrl.searchParams.get('state')}`;
        route.fulfill({ status: 302, headers: { location: back } });
      });
      let sent = null;
      await page.route(endpoint, route => {
        sent = route.request().postDataJSON();
        route.fulfill({ status: 500, json: { error: '테스트 서버' } });
      });

      await page.goto('/index.html');
      await page.locator('#nav-login').click();
      const popupPromise = page.waitForEvent('popup');
      await page.locator(`[data-provider="${c.id}"]`).click();
      // 팝업은 콜백 페이지에서 곧바로 닫힌다. 닫힘 이벤트를 늦게 기다리면 놓칠 수 있어, 결과(상태 줄)로 확인한다
      await popupPromise;

      await expect(page.locator('#contact-auth-status')).toContainText('테스트 서버');
      expect(authorizeUrl.searchParams.get('client_id')).toBe(c.clientId);
      expect(authorizeUrl.searchParams.get('response_type')).toBe('code');
      expect(sent).toEqual({
        code: 'test-code',
        state: authorizeUrl.searchParams.get('state'),
        redirectUri: `${origin}/auth/${c.id}-callback.html`
      });
    });
  }

  test('메일: 내용이 짧거나 주소 모양이 틀리면 보내지 않는다', async ({ page }) => {
    let requestCount = 0;
    await page.route(WEB3FORMS_URL, route => { requestCount++; route.fulfill({ json: { success: true } }); });

    await page.locator('#nav-login').click();
    await page.locator('#contact-mail-toggle').click();

    await page.locator('#contact-message').fill('짧음');
    await page.locator('#contact-submit-btn').click();
    await expect(page.locator('#contact-result')).toContainText('5글자 이상');

    await page.locator('#contact-message').fill('충분히 긴 문의 내용입니다.');
    await page.locator('#contact-email').fill('주소아님');
    await page.locator('#contact-submit-btn').click();
    await expect(page.locator('#contact-result')).toContainText('주소의 모양');

    expect(requestCount).toBe(0);
  });

  test('메일: 성공하면 칸을 비우고, 보낸 값에 접근 키 · 내용 · 보던 페이지가 들어 있다', async ({ page }) => {
    let sent = null;
    await page.route(WEB3FORMS_URL, route => {
      sent = route.request().postDataJSON();
      route.fulfill({ json: { success: true, message: 'ok' } });
    });

    await page.locator('#nav-login').click();
    await page.locator('#contact-mail-toggle').click();
    await page.locator('#contact-message').fill('테스트 문의 내용입니다.');
    await page.locator('#contact-email').fill('reader@example.com');
    await page.locator('#contact-submit-btn').click();

    await expect(page.locator('#contact-result')).toContainText('보냈습니다');
    await expect(page.locator('#contact-message')).toHaveValue('');

    expect(sent.access_key).toBeTruthy();
    expect(sent.subject).toContain('iseohyun.com');
    expect(sent.message).toContain('테스트 문의 내용입니다.');
    expect(sent.message).toContain('주소: ');
    expect(sent.email).toBe('reader@example.com');
  });

  test('메일: 실패하면 내용을 남기고 짧은 안내만 보여 준다(자세한 이유는 콘솔에만)', async ({ page }) => {
    await page.route(WEB3FORMS_URL, route => route.fulfill({ status: 400, json: { success: false, message: 'Invalid access key' } }));

    await page.locator('#nav-login').click();
    await page.locator('#contact-mail-toggle').click();
    await page.locator('#contact-message').fill('실패해도 남아야 하는 내용');
    await page.locator('#contact-submit-btn').click();

    await expect(page.locator('#contact-result')).toContainText('보내지 못했습니다');
    await expect(page.locator('#contact-result')).not.toContainText('Invalid access key');
    await expect(page.locator('#contact-message')).toHaveValue('실패해도 남아야 하는 내용');
    await expect(page.locator('#contact-submit-btn')).toBeEnabled();
  });

  test('메일: 현재 페이지 정보는 기본으로 체크되어 있고, 읽기 전용 칸에 페이지 이름이 나온다', async ({ page }) => {
    let sent = null;
    await page.route(WEB3FORMS_URL, route => {
      sent = route.request().postDataJSON();
      route.fulfill({ json: { success: true } });
    });

    await page.evaluate(() => { window.location.hash = '#/info.html'; });
    await expect(page.locator('#header-title')).toHaveText('사이트 소개');

    await page.locator('#nav-login').click();
    await page.locator('#contact-mail-toggle').click();

    const check = page.locator('#contact-page-check');
    const pageName = page.locator('#contact-page-name');
    await expect(check).toBeChecked();
    await expect(pageName).toHaveValue('사이트 소개');
    await expect(pageName).toHaveAttribute('readonly', '');

    await page.locator('#contact-message').fill('페이지 정보가 붙는 문의');
    await page.locator('#contact-submit-btn').click();
    await expect(page.locator('#contact-result')).toContainText('보냈습니다');
    expect(sent.subject).toContain('사이트 소개');
    expect(sent.message).toContain('페이지: 사이트 소개');

    // 체크를 끄면 페이지 정보 없이 내용만 보낸다
    await check.uncheck();
    await page.locator('#contact-message').fill('페이지 정보 없이 보내는 문의');
    await page.locator('#contact-submit-btn').click();
    await expect(page.locator('#contact-result')).toContainText('보냈습니다');
    expect(sent.message).toBe('페이지 정보 없이 보내는 문의');
    expect(sent.subject).not.toContain('사이트 소개');
  });

  test('옛 로그인 모달 · 문서별 건의 칸은 없고, Firebase 를 불러오지 않는다', async ({ page }) => {
    const firebaseRequests = [];
    page.on('request', request => {
      if (/firebasejs|firestore.googleapis|identitytoolkit/.test(request.url())) firebaseRequests.push(request.url());
    });

    await page.goto('/index.html#/engineering/language/C/pointer.html');
    await expect(page.locator('article h1').first()).toBeVisible();
    await page.waitForTimeout(1500);

    await expect(page.locator('#login-modal-overlay')).toHaveCount(0);
    await expect(page.locator('#page-feedback-area')).toHaveCount(0);
    expect(firebaseRequests).toEqual([]);
  });
});
