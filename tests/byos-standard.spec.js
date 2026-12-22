const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const ShByos = require('../sh-standard/byos/client/byos.js');

const BYOS_DIR = path.join(__dirname, '..', 'sh-standard', 'byos');

test.describe('SH BYOS 데이터 표준 (sh-byos/1.0)', () => {
  test('스키마 4종과 견본 2종이 유효하고, 공유 사본은 PIN · 개인정보 · Base64를 차단한다', async () => {
    const schemaFiles = [
      'envelope.v1.schema.json',
      'plan.v1.schema.json',
      'quiz-deck.v1.schema.json',
      'quiz-progress.v1.schema.json',
    ];
    for (const file of schemaFiles) {
      const parsed = JSON.parse(fs.readFileSync(path.join(BYOS_DIR, 'schemas', file), 'utf8'));
      expect(parsed.$schema).toContain('json-schema.org');
      expect(parsed.$id).toContain(file);
    }

    const planDoc = JSON.parse(fs.readFileSync(path.join(BYOS_DIR, 'examples', 'geoje-3day.plan.json'), 'utf8'));
    const quizDoc = JSON.parse(fs.readFileSync(path.join(BYOS_DIR, 'examples', 'jlpt-n2.quiz.json'), 'utf8'));
    const charQuizDoc = JSON.parse(fs.readFileSync(path.join(BYOS_DIR, 'examples', 'charquiz-dakuten.quiz.json'), 'utf8'));

    expect(ShByos.validateEnvelope(planDoc, 'plan').ok).toBe(true);
    expect(ShByos.validateEnvelope(quizDoc, 'quiz-deck').ok).toBe(true);
    expect(ShByos.validateEnvelope(charQuizDoc, 'quiz-deck').ok).toBe(true);
    expect(ShByos.isValidUuid(charQuizDoc.meta.uuid)).toBe(true);

    // quiz-deck 생성 시 불변 UUID 자동 부여 및 잘못된 UUID 거부
    const newDeck = ShByos.createEnvelope({
      kind: 'quiz-deck',
      id: 'custom-1',
      title: '내 커스텀 문제집',
      visibility: 'public',
      data: { app: 'charquiz', items: [{ id: 'q-1', prompt: 'あ', answer: 'あ' }] },
    });
    expect(ShByos.isValidUuid(newDeck.meta.uuid)).toBe(true);
    expect(ShByos.validateEnvelope(newDeck, 'quiz-deck').ok).toBe(true);

    const badUuidDeck = JSON.parse(JSON.stringify(newDeck));
    badUuidDeck.meta.uuid = 'not-a-uuid';
    expect(ShByos.validateEnvelope(badUuidDeck, 'quiz-deck').ok).toBe(false);

    // #s/q/{uuid} 서버 기본 정보 경유 참조 파싱 및 리졸버 로드
    const parsedQ = ShByos.parseShareRef(`#s/q/${charQuizDoc.meta.uuid}`);
    expect(parsedQ).toEqual({ type: 'q', value: charQuizDoc.meta.uuid });
    const loadedFromQ = await ShByos.loadSharedJson(`q:${charQuizDoc.meta.uuid}`, {
      expectedKind: 'quiz-deck',
      resolveQuizDeckRef: async (uuid) => (uuid === charQuizDoc.meta.uuid ? { doc: charQuizDoc } : null),
    });
    expect(loadedFromQ.meta.uuid).toBe(charQuizDoc.meta.uuid);
    expect(loadedFromQ.data.domains[0].id).toBe('dakuten-ga');

    // 기본 공유 사본: private 전체(PIN · 전화번호 · 예약번호 · 이메일) 제외
    const defaultShare = ShByos.buildShareCopy(planDoc);
    expect(defaultShare.meta.visibility).toBe('public');
    expect(defaultShare.data.stays[0].private).toBeUndefined();

    // booking: true 공유 사본에서도 pin · bookingUrl · email 은 절대 제외
    const bookingShare = ShByos.buildShareCopy(planDoc, { booking: true });
    expect(bookingShare.data.stays[0].private.bookingNo).toBe('AGD-2026-1221-8842');
    expect(bookingShare.data.stays[0].private.pin).toBeUndefined();
    expect(bookingShare.data.stays[0].private.bookingUrl).toBeUndefined();
    expect(bookingShare.data.stays[0].private.email).toBeUndefined();

    // quiz-progress 는 공유 거부
    const progDoc = ShByos.createEnvelope({
      kind: 'quiz-progress',
      id: 'prog-1',
      title: '내 학습 기록',
      visibility: 'private',
      data: { deckId: 'jlpt-n2-sample', records: {} },
    });
    expect(() => ShByos.buildShareCopy(progDoc)).toThrow();

    // JSON 내부 Base64 이미지 거부
    const badDoc = JSON.parse(JSON.stringify(quizDoc));
    badDoc.data.items[0].imageAsset = 'data:image/png;base64,' + 'A'.repeat(300);
    expect(ShByos.validateEnvelope(badDoc, 'quiz-deck').ok).toBe(false);

    // Deflate + Base64URL 왕복
    const encoded = await ShByos.encodeShareHash(defaultShare);
    const decoded = await ShByos.decodeShareHash(encoded);
    expect(decoded.id).toBe(planDoc.id);
    expect(decoded.data.entries.length).toBe(5);
    expect(decoded.data.stays[0].private).toBeUndefined();
  });

  test('지도 예시에서 헤더 공유 서랍으로 BYOS 공유 링크(#s/z/ 및 #s/url/)를 만들고 연동 상태를 확인한다', async ({ page }) => {
    await page.goto('/index.html#/map.html');
    await expect(page.locator('#header-share-btn')).toBeVisible();

    // 헤더 공유 서랍 열기 -> 공유방식(링크)에서 공유 실행
    await page.locator('#header-share-btn').click();
    await expect(page.locator('#map-share-sheet')).toBeVisible();
    await expect(page.locator('#share-mode-desc')).toHaveText('사후 편집이 서로에게 업데이트 됩니다.');
    await page.locator('#share-sheet-submit').click();
    await expect(page.locator('#map-share-sheet')).toHaveCount(0);

    const shareUrl = await page.locator('#header-share-btn').getAttribute('data-last-share-url');
    expect(shareUrl).toContain('#/map.html?s=z:');

    // 생성된 압축 공유 링크 열기
    const hashPart = shareUrl.slice(shareUrl.indexOf('#'));
    await page.goto('/index.html' + hashPart);
    await expect(page.locator('#map-byos-banner')).toBeVisible();
    await expect(page.locator('#map-byos-banner')).toContainText('공유받은 BYOS 일정');

    // 공유받은 숙소 하단 서랍에는 PIN(4910) · 예약번호가 노출되지 않아야 한다
    await page.locator('.tl-entry-row[data-stop-id="geoje-city-hall"] [data-open-stay="geoje-city-hall"]').first().click();
    const sheet = page.locator('.cg-bs-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet).not.toContainText('4910');
    await expect(sheet).not.toContainText('AGD-2026-1221-8842');
    await sheet.locator('[data-stay-close]').click();

    // 링크로 받은 일정(#s/url/) 열기 -> 로컬 자동 저장 + 업링크 기억 -> 공유 서랍 타이틀에 원본 사용자 + (새로고침)(링크) 아이콘 + 끊기 확인
    await page.goto('/index.html#/map.html?s=url:' + encodeURIComponent('/sh-standard/byos/examples/geoje-3day.plan.json'));
    await expect(page.locator('#map-byos-banner')).toContainText('원본 링크 연동 중');
    await expect(page.locator('#map-byos-banner use[href="#i-link"]')).toHaveCount(1);

    await page.locator('#header-share-btn').click();
    await expect(page.locator('#map-share-sheet')).toBeVisible();
    await expect(page.locator('#share-owner-label')).toHaveText('사용자:정서현(iseohyun@hanm...)');
    await expect(page.locator('#share-uplink-refresh use[href="#i-refresh-cw"]')).toHaveCount(1);
    await expect(page.locator('#share-uplink-toggle use[href="#i-link"]')).toHaveCount(1);
    // 새로고침 아이콘 클릭 -> 업링크 재확인
    await page.locator('#share-uplink-refresh').click();
    await expect(page.locator('#share-uplink-actions')).toBeVisible();
    // 링크 아이콘 클릭 -> 링크를 끊을지 묻고, 끊기 확정 시 업링크 아이콘 · 배너 해제
    await page.locator('#share-uplink-toggle').click();
    await expect(page.locator('#share-unlink-confirm')).toBeVisible();
    await page.locator('#share-unlink-yes').click();
    await expect(page.locator('#share-uplink-actions')).toBeHidden();
    await expect(page.locator('#map-byos-banner')).toBeHidden();
    await page.locator('#share-sheet-cancel').click();

    // 전체 설정 페이지의 기타 섹션에 BYOS 저장소 · BYOS JSON UI가 표준대로 표시된다
    await page.goto('/index.html#/settings.html');
    await expect(page.locator('#settings-byos-status')).toContainText('IndexedDB');
    await expect(page.locator('#settings-byos-import-btn')).toBeVisible();
    await expect(page.locator('#settings-byos-export-select')).toBeVisible();
    await expect(page.locator('#settings-byos-export-btn')).toBeVisible();

    // BYOS 표준 문서가 정상 렌더링된다
    await page.goto('/index.html#/sh-standard/byos/rules/overview.md');
    await expect(page.locator('article')).toContainText('BYOS(Bring Your Own Storage)');
    await expect(page.locator('article')).toContainText('SH Standard > BYOS 데이터 > 규칙');

    // QuizQuiz 계열 BYOS 설계 문서가 정상 렌더링된다
    await page.goto('/index.html#/sh-standard/webapp-common-gui/series/quizquiz/rules/byos.md');
    await expect(page.locator('article')).toContainText('불변 UUID 추적과 지속 업데이트');
    await expect(page.locator('article')).toContainText('quiz_decks/{uuid}');
  });
});
