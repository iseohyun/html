#!/usr/bin/env node
/**
 * Common GUI 자동 동기화 · 변경 등급 분류 도구 · v0.7.0
 *
 *   node sync-app.mjs <앱 폴더>             드라이런: 공유 파일 차이 + 미반영 항목을 auto / ask 등급으로 분류 출력
 *   node sync-app.mjs <앱 폴더> --apply     공유 파일(tokens.css · shell.css · theme-icon.css · map.css · icon-roles.json 등)을 표준 원본으로 자동 복사
 *   node sync-app.mjs <앱 폴더> --json      결과를 JSON으로 출력 (CI · 에이전트 연동용)
 *
 * 변경 등급:
 *   auto  공유 파일 · 토큰 · 아이콘 · 설정/레일/지도 체크리스트 정합성 → 관리자 확인 없이 자동 반영 대상
 *   ask   백엔드/저장소(BYOS) · 편집 모드 · 신규 대형 기능 · 권고 항목 → 관리자에게 적용 여부를 묻는 대상
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const doApply = args.includes('--apply');
const asJson = args.includes('--json');
const appDir = path.resolve(args.find(a => !a.startsWith('--')) || '.');
const here = path.dirname(fileURLToPath(import.meta.url));

const lf = s => s.replace(/\r\n/g, '\n');
const hashOf = s => crypto.createHash('sha256').update(lf(s), 'utf8').digest('hex').slice(0, 16);

// 기획/아키텍처 판단이 필요한 ask 등급 규칙 (그 밖의 UI 정합성 · 체크리스트 · 공유 파일 항목은 auto)
const ASK_PATTERNS = [
  /^byos-/, /^share-sheet/, /^read-edit-mode$/, /^timeline-transport-popover$/,
  /^docs-standard$/, /^narrow-no-box$/, /^home-stack$/, /^right-sidebar$/, /^header-order$/,
  /^push$/, /^report/, /^slide-/, /^slides-/, /^caption-/, /^speech-/, /^sentence-/, /^cue-/, /^autoplay-/, /^image-viewer$/, /^native-overlays$/, /^item-cards$/
];
const classify = id => (ASK_PATTERNS.some(re => re.test(id)) ? 'ask' : 'auto');

function listFiles(dir) {
  try {
    const top = execFileSync('git', ['-C', dir, 'rev-parse', '--show-toplevel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (path.resolve(top).toLowerCase() !== path.resolve(dir).toLowerCase()) throw new Error('not top');
    const out = execFileSync('git', ['-C', dir, 'ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] });
    return out.split('\0').filter(Boolean);
  } catch {
    const found = [];
    (function walk(rel) {
      for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
        if (['node_modules', '.git', 'dist', 'build', 'out'].includes(e.name)) continue;
        const r = rel ? rel + '/' + e.name : e.name;
        if (e.isDirectory()) walk(r); else found.push(r);
      }
    })('');
    return found;
  }
}

function readRecord() {
  const recPath = path.join(appDir, '.agents', 'rules', 'common-gui.md');
  const rec = { exists: false, decisions: {}, frame: null, series: null, checked: null, seriesVer: null };
  if (!fs.existsSync(recPath)) return rec;
  rec.exists = true;
  for (const line of lf(fs.readFileSync(recPath, 'utf8')).split('\n')) {
    const cells = line.split('|').map(c => c.trim().replace(/`/g, ''));
    const m = /^[a-z0-9][a-z0-9-]*$/.test(cells[1] || '') && cells.find(c => /^(적용|적용 안 함|해당 없음|보류)$/.test(c));
    if (m) rec.decisions[cells[1]] = m;
    const fr = line.match(/^- 화면 틀:\s*(씀|쓰지 않음)/); if (fr) rec.frame = fr[1] === '씀';
    const se = line.match(/^- 계열:\s*(Plans|QuizQuiz|없음)/i); if (se) rec.series = /없음/.test(se[1]) ? null : se[1].toLowerCase();
    const ck = line.match(/^- 확인한 판:\s*(v[\d.]+)/); if (ck) rec.checked = ck[1];
    const sv = line.match(/^- 계열 판:\s*(v[\d.]+)/); if (sv) rec.seriesVer = sv[1];
  }
  return rec;
}

function splitMdRow(line) {
  const cells = [];
  let cur = '', inCode = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '\\' && line[i + 1] === '|') { cur += '|'; i++; continue; }
    if (ch === '`') { inCode = !inCode; cur += ch; continue; }
    if (ch === '|' && !inCode) { cells.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

function parseChanges(mdPath, scope) {
  if (!fs.existsSync(mdPath)) return [];
  const items = [];
  for (const line of lf(fs.readFileSync(mdPath, 'utf8')).split('\n')) {
    if (!line.startsWith('|')) continue;
    const cells = splitMdRow(line);
    const id = (cells[1] || '').replace(/`/g, '');
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) continue;
    const ver = cells[2] || '';
    const date = cells[3] || '';
    const kind = cells[4] || '';
    const what = (cells[5] || '').replace(/\*\*/g, '').slice(0, 120);
    items.push({ scope, id, ver, date, kind, grade: classify(id), what });
  }
  return items;
}

const manifest = JSON.parse(fs.readFileSync(path.join(here, 'manifest.json'), 'utf8'));
const rec = readRecord();
const appFiles = listFiles(appDir);

function defaultTargetDir(baseName) {
  if (baseName.endsWith('.css')) return 'css';
  if (baseName.endsWith('.js') || baseName.endsWith('.mjs')) return 'js';
  if (baseName.endsWith('.svg')) return 'assets';
  return 'config';
}

// 1. 공유 파일 동기화 상태 점검 (및 --apply 시 자동 복사)
const sharedPlan = [];
const isSameRepo = path.resolve(appDir).toLowerCase() === path.resolve(here, '../..').toLowerCase();
for (const sf of manifest.files) {
  const baseName = path.basename(sf.file);
  if (sf.need === 'series' && rec.series !== sf.series) continue;
  const srcPath = path.join(here, sf.file);
  if (!fs.existsSync(srcPath)) continue;
  const srcText = fs.readFileSync(srcPath, 'utf8');
  const srcHash = hashOf(srcText);
  const existing = appFiles.filter(f => {
    if (isSameRepo && f.startsWith('sh-standard/webapp-common-gui/')) return false;
    return path.basename(f) === baseName;
  });
  if (existing.length) {
    if (baseName === 'icons.svg') continue; // 앱의 icons.svg는 계열/고유 심볼을 합쳐 쓰므로 덮어쓰지 않고 check-app에서 심볼별 검증
    for (const rel of existing) {
      const dstPath = path.join(appDir, rel);
      const curHash = hashOf(fs.readFileSync(dstPath, 'utf8'));
      if (curHash !== srcHash) {
        if (doApply) fs.copyFileSync(srcPath, dstPath);
        sharedPlan.push({ file: sf.file, target: rel, action: doApply ? 'updated' : 'needs-update', version: sf.version });
      }
    }
  } else {
    const featureOptedIn = sf.need === 'feature' && sf.feature !== 'cg-shell' && Array.isArray(sf.items) && sf.items.some(id => rec.decisions[id] === '적용');
    const mustHave = sf.need === 'always' || sf.need === 'series' || (sf.need === 'frame' && rec.frame !== false) || featureOptedIn;
    if (mustHave) {
      const dstRel = path.posix.join(defaultTargetDir(baseName), baseName);
      if (doApply) {
        fs.mkdirSync(path.dirname(path.join(appDir, dstRel)), { recursive: true });
        fs.copyFileSync(srcPath, path.join(appDir, dstRel));
      }
      sharedPlan.push({ file: sf.file, target: dstRel, action: doApply ? 'added' : 'missing', version: sf.version });
    }
  }
}

// 2. changes.md 미반영 / 보류 항목을 auto vs ask 등급으로 분류
const allChanges = [
  ...parseChanges(path.join(here, 'rules', 'changes.md'), 'common'),
  ...(rec.series ? parseChanges(path.join(here, 'series', rec.series, 'rules', 'changes.md'), rec.series) : [])
];
const pending = allChanges.filter(it => {
  const d = rec.decisions[it.id];
  return !d || d === '보류';
}).map(it => ({ ...it, status: rec.decisions[it.id] || '미확인' }));

const autoItems = pending.filter(it => it.grade === 'auto');
const askItems = pending.filter(it => it.grade === 'ask');

if (asJson) {
  console.log(JSON.stringify({
    app: path.basename(appDir),
    apply: doApply,
    sharedFiles: sharedPlan,
    autoCount: autoItems.length,
    askCount: askItems.length,
    autoItems,
    askItems
  }, null, 2));
} else {
  console.log(`Common GUI 동기화 점검 · ${path.basename(appDir)} (${doApply ? '적용 모드' : '미리보기'})`);
  console.log(`공유 파일: ${sharedPlan.length ? `${sharedPlan.length}건 ${doApply ? '동기화 완료' : '갱신 필요'}` : '모두 최신'}`);
  for (const s of sharedPlan) console.log(`  [${s.action}] ${s.target} ← ${s.file} (${s.version || ''})`);
  console.log(`\n자동 반영 대상 (auto · ${autoItems.length}건 — 관리자 확인 불필요):`);
  for (const it of autoItems) console.log(`  • [${it.scope}/${it.status}] ${it.id} (${it.ver}) — ${it.what}`);
  if (!autoItems.length) console.log('  (없음)');
  console.log(`\n관리자 결정 필요 (ask · ${askItems.length}건):`);
  for (const it of askItems) console.log(`  ? [${it.scope}/${it.status}] ${it.id} (${it.ver}) — ${it.what}`);
  if (!askItems.length) console.log('  (없음)');
}
