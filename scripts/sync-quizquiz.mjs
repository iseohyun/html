#!/usr/bin/env node
/**
 * @file scripts/sync-quizquiz.mjs
 * @description QuizQuiz 계열 단일 원본(shared/) ↔ 자매 앱(CharQuiz · CountryQuiz · VocaQuiz · NameQuiz)
 *   자동 동기화 · 역추출(--pull) · 드리프트 검사(--check) · 캐시 버스팅(--bump-bust) 도구.
 *
 * 사용법:
 *   node scripts/sync-quizquiz.mjs                 # shared/ → 모든 앱 동기화 + 문법 검사
 *   node scripts/sync-quizquiz.mjs --bump-bust     # 동기화 + 변경된 앱의 CACHE_BUST 자동 갱신
 *   node scripts/sync-quizquiz.mjs --pull CharQuiz # CharQuiz의 공통 모듈을 shared/로 역추출 후 전 앱 동기화
 *   node scripts/sync-quizquiz.mjs --check         # 수정 없이 전 앱 드리프트(불일치) 검사만 수행
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERIES_DIR = path.resolve(__dirname, '..', 'sh-standard', 'webapp-common-gui', 'series', 'quizquiz');
const REGISTRY_PATH = path.join(SERIES_DIR, 'series-registry.json');

const CSS_START_MARKER = '/* === QUIZQUIZ_SHARED_START === */';
const CSS_END_MARKER = '/* === QUIZQUIZ_SHARED_END === */';

function parseArgs(argv) {
  const args = { check: false, bumpBust: false, pullApp: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--check') args.check = true;
    else if (a === '--bump-bust') args.bumpBust = true;
    else if (a === '--pull' && argv[i + 1]) args.pullApp = argv[++i];
  }
  return args;
}

function normalizeEol(str) {
  return String(str).replace(/\r\n/g, '\n');
}

function applyTokens(template, app) {
  return template
    .replaceAll('{{APP_ID}}', app.appId)
    .replaceAll('{{PREFIX}}', app.prefix)
    .replaceAll('{{APP_NAME}}', app.name);
}

function tokenizeFromApp(content, app) {
  return content
    .replaceAll(`${app.appId}-web`, '{{APP_ID}}-web')
    .replaceAll(`APP_ID = '${app.appId}'`, "APP_ID = '{{APP_ID}}'")
    .replaceAll(`${app.prefix}_AUTO_RELOAD_TARGET`, '{{PREFIX}}_AUTO_RELOAD_TARGET');
}

function getTodayYmd() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function bumpCacheBustInHtml(html) {
  const today = getTodayYmd();
  return html.replace(/window\.CACHE_BUST\s*=\s*["'](\d{8})v(\d+)["']/, (match, ymd, seq) => {
    const nextSeq = ymd === today ? Number(seq) + 1 : 1;
    return `window.CACHE_BUST = "${today}v${nextSeq}"`;
  });
}

function ensureImportMapEntries(html, componentNames) {
  const match = html.match(/(const\s+componentModules\s*=\s*\[)([\s\S]*?)(\];)/);
  if (!match) return { html, changed: false };
  const body = match[2];
  const missing = componentNames.filter((name) => !new RegExp(`["']${name}["']`).test(body));
  if (!missing.length) return { html, changed: false };
  const additions = missing.map((n) => `"${n}"`).join(', ');
  const trimmedEnd = body.trimEnd();
  const needsComma = trimmedEnd.length > 0 && !trimmedEnd.endsWith(',');
  const nextBody = `${trimmedEnd}${needsComma ? ',' : ''} ${additions}\n      `;
  const nextHtml = html.replace(match[0], `${match[1]}${nextBody}${match[3]}`);
  return { html: nextHtml, changed: true };
}

function syncSharedCssBlock(existingCss, sharedCssContent) {
  const block = `${CSS_START_MARKER}\n${normalizeEol(sharedCssContent).trim()}\n${CSS_END_MARKER}`;
  const norm = normalizeEol(existingCss);

  // 1) 이미 마커가 있으면 마커 사이만 멱등 교체
  const startIdx = norm.indexOf(CSS_START_MARKER);
  const endIdx = norm.indexOf(CSS_END_MARKER);
  if (startIdx >= 0 && endIdx > startIdx) {
    const before = norm.slice(0, startIdx);
    const after = norm.slice(endIdx + CSS_END_MARKER.length);
    return `${before}${block}${after}`;
  }

  // 2) 마커가 없고 기존 수동 복사본(.byos-studio-modal / .app-version-box.is-clickable)이 있으면 정리 후 마커 블록으로 치환
  let cleaned = norm;
  const legacyByosMarker = '/* =====================================================================\n * BYOS 문제 만들기 스튜디오';
  const legacyByosIdx = cleaned.indexOf(legacyByosMarker);
  if (legacyByosIdx >= 0) {
    cleaned = cleaned.slice(0, legacyByosIdx).trimEnd();
  }
  const legacyClickableIdx = cleaned.indexOf('.app-version-box.is-clickable');
  const legacyToastEndIdx = cleaned.indexOf('/* 학습 모드 연속 정답 Combo');
  if (legacyClickableIdx >= 0 && legacyToastEndIdx > legacyClickableIdx) {
    cleaned = cleaned.slice(0, legacyClickableIdx).trimEnd() + '\n\n' + cleaned.slice(legacyToastEndIdx);
  } else if (legacyClickableIdx >= 0 && legacyByosIdx < 0) {
    cleaned = cleaned.slice(0, legacyClickableIdx).trimEnd();
  }

  return `${cleaned.trimEnd()}\n\n${block}\n`;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));
  const sharedDir = path.join(SERIES_DIR, registry.sharedDir);
  const sharedCompDir = path.join(sharedDir, 'components');

  // --pull <AppName>: 기준 앱에서 공통 컴포넌트를 shared/로 역추출
  if (args.pullApp) {
    const srcApp = registry.apps.find((a) => a.name.toLowerCase() === args.pullApp.toLowerCase());
    if (!srcApp) {
      console.error(`[sync-quizquiz] 알 수 없는 앱: ${args.pullApp}`);
      process.exit(1);
    }
    const srcAppDir = path.resolve(SERIES_DIR, srcApp.dir);
    for (const comp of registry.sharedComponents) {
      const srcFile = path.join(srcAppDir, 'components', `${comp}.js`);
      if (!fs.existsSync(srcFile)) continue;
      const raw = normalizeEol(fs.readFileSync(srcFile, 'utf8'));
      const tokenized = tokenizeFromApp(raw, srcApp);
      fs.writeFileSync(path.join(sharedCompDir, `${comp}.js`), tokenized, 'utf8');
      console.log(`[pull] ${srcApp.name}/components/${comp}.js -> shared/components/${comp}.js`);
    }
  }

  const sharedCssPath = path.join(sharedDir, registry.sharedCss);
  const sharedCss = fs.existsSync(sharedCssPath) ? fs.readFileSync(sharedCssPath, 'utf8') : '';

  let driftCount = 0;
  let syntaxFailed = 0;

  for (const app of registry.apps) {
    const appDir = path.resolve(SERIES_DIR, app.dir);
    if (!fs.existsSync(appDir)) {
      console.warn(`[skip] 경로 없음: ${app.name} (${appDir})`);
      continue;
    }

    let appChanged = false;

    // 1) 공통 JS 컴포넌트 동기화 / 검사
    for (const comp of registry.sharedComponents) {
      const tplPath = path.join(sharedCompDir, `${comp}.js`);
      const dstPath = path.join(appDir, 'components', `${comp}.js`);
      const expected = normalizeEol(applyTokens(fs.readFileSync(tplPath, 'utf8'), app));
      const current = fs.existsSync(dstPath) ? normalizeEol(fs.readFileSync(dstPath, 'utf8')) : null;

      if (current !== expected) {
        if (args.check) {
          console.error(`[DRIFT] ${app.name}/components/${comp}.js`);
          driftCount++;
        } else {
          fs.writeFileSync(dstPath, expected, 'utf8');
          console.log(`[sync] ${app.name}/components/${comp}.js`);
          appChanged = true;
        }
      }
    }

    // 2) 공통 CSS 블록 동기화 / 검사
    if (sharedCss) {
      const cssPath = path.join(appDir, 'common.css');
      if (fs.existsSync(cssPath)) {
        const currentCss = normalizeEol(fs.readFileSync(cssPath, 'utf8'));
        const nextCss = syncSharedCssBlock(currentCss, sharedCss);
        if (currentCss !== nextCss) {
          if (args.check) {
            console.error(`[DRIFT] ${app.name}/common.css (shared block)`);
            driftCount++;
          } else {
            fs.writeFileSync(cssPath, nextCss, 'utf8');
            console.log(`[sync] ${app.name}/common.css (shared block)`);
            appChanged = true;
          }
        }
      }
    }

    // 3) index.html importmap 누락 검사/보강 및 CACHE_BUST 갱신
    const htmlPath = path.join(appDir, 'index.html');
    if (fs.existsSync(htmlPath)) {
      const currentHtml = fs.readFileSync(htmlPath, 'utf8');
      const { html: withImports, changed: importsChanged } = ensureImportMapEntries(currentHtml, registry.sharedComponents);
      if (importsChanged) {
        if (args.check) {
          console.error(`[DRIFT] ${app.name}/index.html (importmap 누락)`);
          driftCount++;
        } else {
          appChanged = true;
        }
      }
      if (!args.check && (importsChanged || (args.bumpBust && appChanged))) {
        const finalHtml = (args.bumpBust && appChanged) ? bumpCacheBustInHtml(withImports) : withImports;
        fs.writeFileSync(htmlPath, finalHtml, 'utf8');
        console.log(`[sync] ${app.name}/index.html${args.bumpBust && appChanged ? ' (CACHE_BUST 갱신)' : ''}`);
      }
    }

    // 4) JS 문법 검증 (node --check)
    if (!args.check) {
      for (const comp of registry.sharedComponents) {
        const dstPath = path.join(appDir, 'components', `${comp}.js`);
        try {
          execFileSync(process.execPath, ['--check', dstPath], { stdio: 'pipe' });
        } catch (err) {
          console.error(`[SYNTAX ERROR] ${dstPath}\n${err.stderr?.toString() || err.message}`);
          syntaxFailed++;
        }
      }
      const mainPath = path.join(appDir, 'main.js');
      if (fs.existsSync(mainPath)) {
        try {
          execFileSync(process.execPath, ['--check', mainPath], { stdio: 'pipe' });
        } catch (err) {
          console.error(`[SYNTAX ERROR] ${mainPath}\n${err.stderr?.toString() || err.message}`);
          syntaxFailed++;
        }
      }
    }
  }

  if (args.check) {
    if (driftCount > 0) {
      console.error(`\n[sync-quizquiz] 드리프트 ${driftCount}건 발견. 'npm.cmd run sync:quizquiz'로 동기화하세요.`);
      process.exit(1);
    }
    console.log('[sync-quizquiz] 모든 QuizQuiz 앱이 shared/ 단일 원본과 100% 일치합니다.');
    return;
  }

  if (syntaxFailed > 0) {
    console.error(`\n[sync-quizquiz] 문법 오류 ${syntaxFailed}건 발생.`);
    process.exit(1);
  }
  console.log('\n[sync-quizquiz] 전 앱 동기화 및 문법 검증 완료 (0 errors).');
}

main();
