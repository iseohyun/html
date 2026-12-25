#!/usr/bin/env node
/**
 * Common GUI 브라우저 계약 검증기 (Playwright) · v0.7.0
 *
 * 실제 Chromium 브라우저로 3개 뷰포트(전체 1920×1080 · 반쪽 960×1080 · 모바일 360×780)에서
 * 화면 틀 · 레일 · 헤더 · 설정 서랍 · 전체 설정 페이지의 핵심 표준 계약을 자동 검증한다.
 *
 * 사용법:
 *   node cg-contract.mjs <앱 폴더>                   로컬 폴더를 임시 HTTP 서버로 띄워 검증
 *   node cg-contract.mjs --url http://localhost:3000 이미 실행 중인 URL 검증
 *   --click <selector>                               진입 직후 클릭할 요소(예: #demo)
 *   --json                                           결과를 JSON으로 출력
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const opt = flag => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : null; };
const urlArg = opt('--url');
const clickSel = opt('--click');
const targetDir = urlArg ? null : path.resolve(args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--url' && args[i - 1] !== '--click') || '.');

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
let chromium;
try {
  ({ chromium } = require(path.resolve(here, '../../node_modules/@playwright/test')));
} catch {
  try { ({ chromium } = require('@playwright/test')); }
  catch { ({ chromium } = require('playwright')); }
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon'
};

function startServer(dir) {
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      const clean = decodeURIComponent((req.url || '/').split('?')[0]);
      let fp = path.resolve(dir, (clean === '/' ? 'index.html' : clean).replace(/^\/+/, ''));
      const rel = path.relative(dir, fp);
      if (rel.startsWith('..') || path.isAbsolute(rel)) { res.writeHead(403); res.end(); return; }
      if (fs.existsSync(fp) && fs.statSync(fp).isDirectory()) fp = path.join(fp, 'index.html');
      if (!fs.existsSync(fp)) { res.writeHead(404); res.end('Not Found'); return; }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      resolve({ srv, url: `http://127.0.0.1:${port}/` });
    });
  });
}

const checks = [];
const pass = (id, msg) => checks.push({ id, ok: true, msg });
const fail = (id, msg) => checks.push({ id, ok: false, msg });

const REQUIRED_THEMES = ['light', 'dark', 'gray', 'navy', 'contrast', 'brown', 'gold', 'purple', 'ivory', 'pink', 'custom', 'system'];

let srvObj = null;
let browser = null;
try {
  const targetUrl = urlArg || (srvObj = await startServer(targetDir)).url;
  browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on('pageerror', err => pageErrors.push(err.message || String(err)));

  await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForSelector('.cg-shell', { timeout: 10000 });
  if (clickSel) {
    const btn = page.locator(clickSel).first();
    if (await btn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await btn.click();
      await page.waitForTimeout(300);
    }
  } else {
    // 데모 버튼(#demo)이 보이면 자동 진입해 로그인 이후 화면(전체 설정 포함)까지 검증
    const demo = page.locator('#demo').first();
    if (await demo.isVisible({ timeout: 1200 }).catch(() => false)) {
      await demo.click();
      await page.waitForTimeout(400);
    }
  }

  // 1. 전체(1920×1080) 세 칸 축 · 리사이저
  const fullInfo = await page.evaluate(() => {
    const rail = document.querySelector('.cg-rail');
    const menu = document.querySelector('.cg-menu-btn');
    const resizer = document.querySelector('.cg-resizer');
    const railVis = !!rail && getComputedStyle(rail).display !== 'none' && rail.getBoundingClientRect().width > 0;
    const menuHidden = !menu || getComputedStyle(menu).display === 'none';
    return { railVis, menuHidden, hasResizer: !!resizer };
  });
  if (fullInfo.railVis && fullInfo.menuHidden) pass('axis-full-1920', '전체(1920px): 레일 표시 · 햄버거 메뉴 숨김');
  else fail('axis-full-1920', `전체(1920px) 위반: railVis=${fullInfo.railVis}, menuHidden=${fullInfo.menuHidden}`);
  if (fullInfo.hasResizer) pass('drawer-resizer', '패널 드래그 리사이저(.cg-resizer) 존재');
  else fail('drawer-resizer', '패널 드래그 리사이저(.cg-resizer) 없음');

  // 1-2. 지도 리모컨 버튼 border: 0 및 재생 버튼 타이틀바 배치 검증 (map-remote-no-border · map-titlebar-play-hud-and-mode-mover)
  const mapRemoteInfo = await page.evaluate(() => {
    const box = document.querySelector('.cg-map-controls');
    if (!box) return { present: false };
    const btns = [...box.querySelectorAll('button')];
    const bordered = btns.filter(b => {
      const st = getComputedStyle(b);
      return [st.borderTopWidth, st.borderRightWidth, st.borderBottomWidth, st.borderLeftWidth].some(w => parseFloat(w) > 0);
    }).length;
    const playInRemote = btns.some(b => /i-play|i-pause/.test(b.innerHTML));
    const tb = document.querySelector('.cg-map-titlebar');
    const tbHasSep = !!tb?.querySelector('.cg-map-tb-sep');
    const tbHasPlay = !!tb && [...tb.querySelectorAll('button')].some(b => /i-play|i-pause/.test(b.innerHTML));
    return { present: true, count: btns.length, bordered, playInRemote, hasTb: !!tb, tbHasSep, tbHasPlay };
  });
  if (mapRemoteInfo.present) {
    if (mapRemoteInfo.count > 0 && mapRemoteInfo.bordered === 0) pass('map-remote-no-border', `지도 리모컨 버튼 ${mapRemoteInfo.count}개 모두 테두리 없음(border: 0)`);
    else fail('map-remote-no-border', `지도 리모컨 버튼에 테두리(border) 존재: ${mapRemoteInfo.bordered}/${mapRemoteInfo.count}개 (.cg-map-ctl 클래스 확인)`);
    if (mapRemoteInfo.playInRemote) {
      fail('map-titlebar-play', '재생 버튼이 지도 리모컨(.cg-map-controls) 안에 남아 있음 → 지도 타이틀바 맨 오른쪽 `|` 뒤로 이동 필요');
    } else if (mapRemoteInfo.hasTb) {
      if (mapRemoteInfo.tbHasSep && mapRemoteInfo.tbHasPlay) {
        pass('map-titlebar-play', '재생 버튼이 리모컨에 없고 지도 타이틀바 맨 오른쪽 `|` 뒤에 배치됨');
      } else {
        fail('map-titlebar-play', `지도 타이틀바에 구분선(|) 또는 재생 버튼 누락: tbHasSep=${mapRemoteInfo.tbHasSep}, tbHasPlay=${mapRemoteInfo.tbHasPlay}`);
      }
    } else {
      pass('map-titlebar-play', '지도 리모컨에 재생 버튼 없음 (타이틀바 미사용 화면)');
    }
  }

  // 1-3. 지도 행정 레이블 겹침 방지 및 축소 시 생략 검증 (map-admin-label-avoid-omit)
  const mapSvg = page.locator('.cg-map-svg').first();
  if (await mapSvg.isVisible().catch(() => false)) {
    await page.waitForTimeout(900);
    const measureLabels = () => page.evaluate(() => {
      const els = [...document.querySelectorAll('.cg-map-svg .cg-map-label')];
      const boxes = els.map(el => {
        const r = el.getBoundingClientRect();
        return { text: (el.textContent || '').trim(), x0: r.left, y0: r.top, x1: r.right, y1: r.bottom };
      }).filter(b => b.x1 > b.x0 && b.y1 > b.y0);
      let overlaps = 0;
      const pairs = [];
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i], b = boxes[j];
          // 1px 테두리 여유 제외하고 실제 글자 면적이 겹치는지 검사
          if (a.x0 + 1 < b.x1 - 1 && b.x0 + 1 < a.x1 - 1 && a.y0 + 1 < b.y1 - 1 && b.y0 + 1 < a.y1 - 1) {
            overlaps++;
            if (pairs.length < 4) pairs.push(`${a.text}↔${b.text}`);
          }
        }
      }
      return { count: boxes.length, overlaps, pairs };
    });
    const baseLabels = await measureLabels();
    if (baseLabels.count > 0) {
      const box = await mapSvg.boundingBox();
      if (box) {
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        for (let k = 0; k < 10; k++) await page.mouse.wheel(0, 260);
        await page.waitForTimeout(300);
      }
      const zoomedOut = await measureLabels();
      // 초기화 버튼 클릭해 원복
      const resetBtn = page.locator('.cg-map-controls button[title*="초기화"], .cg-map-controls button[aria-label*="초기화"]').first();
      if (await resetBtn.isVisible().catch(() => false)) {
        await resetBtn.click();
        await page.waitForTimeout(200);
      }
      if (baseLabels.overlaps === 0 && zoomedOut.overlaps === 0) {
        pass('map-label-no-overlap', `지도 레이블 겹침 0건 (기본 ${baseLabels.count}개 → 축소 후 ${zoomedOut.count}개)`);
      } else {
        fail('map-label-no-overlap', `지도 레이블 겹침 발생: 기본 ${baseLabels.overlaps}쌍(${baseLabels.pairs.join(', ')}), 축소 후 ${zoomedOut.overlaps}쌍(${zoomedOut.pairs.join(', ')})`);
      }
    }
  }

  // 2. 레일 아이콘 전용 · 아래쪽 그룹 3종
  const railInfo = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('.cg-rail .cg-rail-btn')].filter(b => !b.hidden && getComputedStyle(b).display !== 'none');
    const noLabel = btns.filter(b => !b.getAttribute('title') && !b.getAttribute('aria-label')).length;
    const textBtns = btns.filter(b => {
      const clone = b.cloneNode(true);
      clone.querySelectorAll('svg, .rail-badge').forEach(x => x.remove());
      return clone.textContent.trim().length > 2;
    }).length;
    const groups = document.querySelectorAll('.cg-rail .cg-rail-group');
    const bottom = groups[groups.length - 1];
    const bTitles = bottom ? [...bottom.querySelectorAll('a, button')].map(x => (x.getAttribute('title') || x.getAttribute('aria-label') || '')).join(' | ') : '';
    return { count: btns.length, noLabel, textBtns, hasSettings: /설정/.test(bTitles), hasLogin: /로그인|계정|데모|관리자|직원|고객|인솔자/.test(bTitles), hasInfo: /정보|도움말/.test(bTitles) };
  });
  if (railInfo.count > 0 && railInfo.noLabel === 0 && railInfo.textBtns === 0) pass('rail-icon-only', `레일 버튼 ${railInfo.count}개 모두 아이콘 전용 + 접근성 이름(title/aria-label) 구비`);
  else fail('rail-icon-only', `레일 규칙 위반: noLabel=${railInfo.noLabel}, textBtns=${railInfo.textBtns}`);
  if (railInfo.hasSettings && railInfo.hasLogin && railInfo.hasInfo) pass('rail-bottom-3', '레일 아래쪽 그룹 3종(설정 · 로그인/계정 · 정보) 확인');
  else fail('rail-bottom-3', `레일 아래쪽 누락: 설정=${railInfo.hasSettings}, 로그인=${railInfo.hasLogin}, 정보=${railInfo.hasInfo}`);

  // 3. 헤더 설정 서랍 체크리스트
  const gearBtn = page.locator('.cg-header [data-act="settings"]').first();
  if (await gearBtn.isVisible().catch(() => false)) {
    await gearBtn.click();
    await page.waitForTimeout(300);
    const popInfo = await page.evaluate(reqThemes => {
      const pop = document.querySelector('#settings-pop, .cg-settings-panel');
      if (!pop) return { found: false };
      const r = pop.getBoundingClientRect();
      const fits = r.bottom <= window.innerHeight + 2 && r.height > 40;
      const themes = [...pop.querySelectorAll('.theme-icon[data-theme-icon]')].map(x => x.getAttribute('data-theme-icon'));
      const missingThemes = reqThemes.filter(t => !themes.includes(t));
      const detailLinks = [...pop.querySelectorAll('a, button')].filter(x => /상세 설정으로/.test(x.textContent || ''));
      return { found: true, fits, bottom: Math.round(r.bottom), vh: window.innerHeight, themeCount: themes.length, missingThemes, detailLinkCount: detailLinks.length };
    }, REQUIRED_THEMES);
    if (popInfo.found && popInfo.fits) pass('settings-drawer-fit', `설정 서랍 한 화면 안 표시 (${popInfo.bottom}px ≤ ${popInfo.vh}px)`);
    else fail('settings-drawer-fit', `설정 서랍 한 화면 제약 위반: ${JSON.stringify(popInfo)}`);
    if (popInfo.found && popInfo.missingThemes.length === 0) pass('settings-drawer-themes-12', `설정 서랍 테마 아이콘 12종 모두 존재`);
    else fail('settings-drawer-themes-12', `테마 12종 누락: ${(popInfo.missingThemes || []).join(', ')}`);
    if (popInfo.found && popInfo.detailLinkCount === 1) pass('settings-drawer-footer-link', '설정 서랍 하단 단독 「상세 설정으로 →」 1개 확인(중복 없음)');
    else fail('settings-drawer-footer-link', `「상세 설정으로 →」 개수 오류: ${popInfo.detailLinkCount}`);

    // 4. 전체 설정 페이지 진입 및 체크리스트
    const moreLink = page.locator('#settings-pop a:has-text("상세 설정으로")').first();
    if (await moreLink.isVisible().catch(() => false)) {
      await moreLink.click();
      await page.waitForTimeout(350);
      const spInfo = await page.evaluate(() => {
        const view = document.querySelector('.cg-main');
        const dupH1 = !![...view.querySelectorAll('h1')].find(h => /설정/.test(h.textContent || ''));
        const gear = document.querySelector('.cg-header [data-act="settings"]');
        const gearHidden = !gear || gear.hidden || getComputedStyle(gear).display === 'none';
        const back = document.querySelector('.cg-header [data-act="settings-back"]');
        const backVis = !!back && !back.hidden && getComputedStyle(back).display !== 'none';
        const details = [...view.querySelectorAll('details.set-group')];
        const borderZero = details.length > 0 && details.every(d => getComputedStyle(d).borderTopWidth === '0px');
        return { dupH1, gearHidden, backVis, sections: details.length, borderZero };
      });
      if (!spInfo.dupH1) pass('settings-no-dup-h1', '전체 설정 페이지 본문 중복 <h1> 없음');
      else fail('settings-no-dup-h1', '전체 설정 페이지 본문에 중복 <h1>설정</h1> 존재');
      if (spInfo.gearHidden && spInfo.backVis) pass('settings-back-undo', '전체 설정 헤더: 설정 아이콘 숨김 + 되돌아가기 아이콘 표시');
      else fail('settings-back-undo', `전체 설정 헤더 위반: gearHidden=${spInfo.gearHidden}, backVis=${spInfo.backVis}`);
      if (spInfo.sections >= 2 && spInfo.borderZero) pass('settings-sections', `전체 설정 접기/펼치기 섹션 ${spInfo.sections}개(border 없음) 확인`);
      else fail('settings-sections', `전체 설정 섹션 구조 위반: sections=${spInfo.sections}, borderZero=${spInfo.borderZero}`);

      // 레일 위치 토글 실측
      const sideBefore = await page.locator('.cg-shell').getAttribute('data-side');
      const flipTo = sideBefore === 'right' ? 'left' : 'right';
      const sideBtn = page.locator(`[data-railside="${flipTo}"]`).first();
      if (await sideBtn.isVisible().catch(() => false)) {
        await sideBtn.click();
        await page.waitForTimeout(150);
        const sideAfter = await page.locator('.cg-shell').getAttribute('data-side');
        if (sideAfter === flipTo) pass('rail-side-toggle', `레일 위치 전환 동작 확인 (${sideBefore} → ${sideAfter})`);
        else fail('rail-side-toggle', `레일 위치 전환 실패: expected ${flipTo}, got ${sideAfter}`);
        // 원복
        await page.locator(`[data-railside="${sideBefore}"]`).first().click();
        await page.waitForTimeout(100);
      }
    }
  } else {
    fail('settings-drawer-fit', '헤더 설정 버튼([data-act="settings"])을 찾지 못함');
  }

  // 4-2. 레일 정보(i-info) 클릭 시 기본 QnA 페이지 표시 (info-rail-default-qna)
  const infoBtn = page.locator('.cg-rail [data-act="info"]').first();
  if (await infoBtn.isVisible().catch(() => false)) {
    await infoBtn.click();
    await page.waitForTimeout(300);
    const qnaOk = await page.evaluate(() => /qna/i.test(location.hash) || !!document.querySelector('#qna-q, .qna-item, .qna-search'));
    if (qnaOk) pass('info-rail-default-qna', '레일 정보 클릭 시 기본 QnA 페이지 표시 확인');
    else fail('info-rail-default-qna', '레일 정보 클릭 시 기본 QnA 페이지가 열리지 않음');
  }

  // 5. 반쪽(960×1080)
  await page.setViewportSize({ width: 960, height: 1080 });
  await page.waitForTimeout(200);
  const halfInfo = await page.evaluate(() => {
    const rail = document.querySelector('.cg-rail');
    const menu = document.querySelector('.cg-menu-btn');
    return {
      railVis: !!rail && getComputedStyle(rail).display !== 'none' && rail.getBoundingClientRect().width > 0,
      menuHidden: !menu || getComputedStyle(menu).display === 'none'
    };
  });
  if (halfInfo.railVis && halfInfo.menuHidden) pass('axis-half-960', '반쪽(960px): 레일 표시 · 햄버거 메뉴 숨김');
  else fail('axis-half-960', `반쪽(960px) 위반: ${JSON.stringify(halfInfo)}`);

  // 6. 모바일(360×780)
  await page.setViewportSize({ width: 360, height: 780 });
  await page.waitForTimeout(200);
  const mobInfo = await page.evaluate(() => {
    const shell = document.querySelector('.cg-shell');
    const hdr = document.querySelector('.cg-header');
    const menu = document.querySelector('.cg-menu-btn');
    if (!menu || !hdr) return { menuVis: false };
    const mr = menu.getBoundingClientRect(), hr = hdr.getBoundingClientRect();
    const side = shell?.getAttribute('data-side') || 'left';
    const menuVis = getComputedStyle(menu).display !== 'none' && mr.width > 0;
    const sideOk = side === 'right' ? mr.left >= hr.left + hr.width / 2 : mr.left < hr.left + hr.width / 2;
    return { menuVis, side, sideOk, menuLeft: Math.round(mr.left), hdrWidth: Math.round(hr.width) };
  });
  if (mobInfo.menuVis && mobInfo.sideOk) pass('axis-mobile-360', `모바일(360px): 햄버거 메뉴 표시 · 레일 방향(${mobInfo.side}) 위치 일치`);
  else fail('axis-mobile-360', `모바일(360px) 위반: ${JSON.stringify(mobInfo)}`);

  // 7. 런타임 오류 0건
  if (pageErrors.length === 0) pass('page-errors', '런타임 페이지 오류 0건');
  else fail('page-errors', `페이지 오류 ${pageErrors.length}건: ${pageErrors.join(' | ')}`);
} finally {
  if (browser) await browser.close();
  if (srvObj) srvObj.srv.close();
}

const failed = checks.filter(c => !c.ok);
if (asJson) {
  console.log(JSON.stringify({ total: checks.length, passed: checks.length - failed.length, failed: failed.length, checks }, null, 2));
} else {
  console.log(`Common GUI 브라우저 계약 검증 (${urlArg || path.basename(targetDir)})`);
  for (const c of checks) console.log(`${c.ok ? '✓' : '✗'} [${c.id}] ${c.msg}`);
  console.log(`통과 ${checks.length - failed.length} · 실패 ${failed.length}`);
}
process.exit(failed.length ? 1 : 0);
