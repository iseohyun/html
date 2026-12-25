#!/usr/bin/env node
/**
 * Common GUI 적합성 검사 · v0.8.0
 *
 *   node check-app.mjs <앱 폴더>                 이 파일 옆의 manifest.json(표준 저장소 사본)과 견준다
 *   node check-app.mjs <앱 폴더> --base <주소>   공개본과 견준다. 예: --base https://iseohyun.com/sh-standard/webapp-common-gui/
 *   --json                                       결과를 JSON으로
 *
 * 앱 CI에서는 이 파일을 받아 돌린다(바깥 패키지 없음, Node 18 이상).
 *   curl -fsSLO https://iseohyun.com/sh-standard/webapp-common-gui/check-app.mjs
 *   node check-app.mjs . --base https://iseohyun.com/sh-standard/webapp-common-gui/
 *
 * 보는 것(뜻은 rules/screen.md 「적합성 검사」)
 *   shared-files   공유 파일 사본이 표준과 같은지(hash), 받아야 할 파일이 있는지
 *   icons          앱의 아이콘 그림(symbol)이 같은 id의 표준 그림과 같은지
 *   rail-icon-only 레일 단추에 이름 글자를 다는 코드
 *   icon-roles     로그인을 i-login(log-in), 설정을 i-sliders(sliders)로 그리는 코드
 *   screen-axis    옛 960px 경계(세 칸 축은 600 · 1280px)
 *   series         옛 계열 기록 파일(mobile- · plans- · quizapp-common-gui.md)
 *
 * 수준: 앱 기록(.agents/rules/common-gui.md)에서 그 항목이 「적용」이면 오류(✗), 정하지 않았거나 「보류」면
 * 주의(!), 「적용 안 함」·「해당 없음」이면 보지 않는다. 오류가 하나라도 있으면 exit 1.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const baseAt = args.indexOf('--base');
const base = baseAt >= 0 ? args[baseAt + 1].replace(/\/?$/, '/') : null;
const appDir = path.resolve(args.find((a, i) => !a.startsWith('--') && (baseAt < 0 || i !== baseAt + 1)) || '.');
const here = path.dirname(fileURLToPath(import.meta.url));

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', 'coverage', 'test-results', 'playwright-report', '.next', '.vite', '.claude',
  // 표준을 담은 저장소(html)에서 돌릴 때: 검사 도구 자신과 그 시험 견본은 일부러 틀린 예를 담고 있으므로 보지 않는다
  'check-app-fixture']);
const SKIP_FILES = new Set(['check-app.mjs']);
const TEXT_EXT = new Set(['.html', '.htm', '.css', '.scss', '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.vue', '.svelte', '.svg', '.json']);

async function readStd(rel) {
  if (base) {
    const res = await fetch(new URL(rel, base));
    if (!res.ok) throw new Error(`표준 파일을 받지 못함: ${rel} (${res.status})`);
    return await res.text();
  }
  return fs.readFileSync(path.join(here, rel), 'utf8');
}
const lf = s => s.replace(/\r\n/g, '\n');
const hashOf = s => crypto.createHash('sha256').update(lf(s), 'utf8').digest('hex').slice(0, 16);
const verOf = s => (lf(s).slice(0, 300).match(/·\s*(v\d+\.\d+\.\d+)/) || lf(s).match(/"version":\s*"(v[\d.]+)"/) || [])[1] || null;
const cmpVer = (a, b) => { const x = a.slice(1).split('.').map(Number), y = b.slice(1).split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };

function listFiles(dir) {
  try {
    // 앱 폴더가 저장소 맨 위일 때만 git 목록을 쓴다(다른 저장소 안의 폴더면 그 저장소의 무시 규칙에 가려질 수 있음)
    const top = execFileSync('git', ['-C', dir, 'rev-parse', '--show-toplevel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (path.resolve(top).toLowerCase() !== path.resolve(dir).toLowerCase()) throw new Error('not top');
    const out = execFileSync('git', ['-C', dir, 'ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] });
    return out.split('\0').filter(Boolean).filter(f => !f.split('/').some(p => SKIP_DIRS.has(p)) && !SKIP_FILES.has(f.split('/').pop()));
  } catch {
    const found = [];
    (function walk(rel) {
      for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
        if (SKIP_DIRS.has(e.name)) continue;
        const r = rel ? rel + '/' + e.name : e.name;
        if (e.isDirectory()) walk(r); else if (!SKIP_FILES.has(e.name)) found.push(r);
      }
    })('');
    return found;
  }
}

// 앱 기록: 항목 ID → 결정, 화면 틀, 계열
function readRecord(files) {
  const rec = { decisions: {}, frame: null, series: null, checked: null, legacy: [] };
  const recFiles = files.filter(f => /^\.agents\/rules\/(common-gui|mobile-common-gui|plans-common-gui|quizapp-common-gui)\.md$/.test(f));
  for (const f of recFiles) {
    const name = path.basename(f);
    if (name !== 'common-gui.md') {
      rec.legacy.push(f);
      rec.series ??= name.startsWith('quizapp') ? 'quizquiz' : 'plans';
    }
    for (const line of lf(fs.readFileSync(path.join(appDir, f), 'utf8')).split('\n')) {
      const cells = line.split('|').map(c => c.trim().replace(/`/g, ''));
      const m = /^[a-z0-9][a-z0-9-]*$/.test(cells[1] || '') && cells.find(c => /^(적용|적용 안 함|해당 없음|보류)$/.test(c));
      if (m && !(cells[1] in rec.decisions && name !== 'common-gui.md')) rec.decisions[cells[1]] = m;
      if (name === 'common-gui.md') {
        const fr = line.match(/^- 화면 틀:\s*(씀|쓰지 않음)/); if (fr) rec.frame = fr[1] === '씀';
        const se = line.match(/^- 계열:\s*(Plans|QuizQuiz|없음)/i); if (se) rec.series = /없음/.test(se[1]) ? null : se[1].toLowerCase();
        const ck = line.match(/^- 확인한 판:\s*(v[\d.]+)/); if (ck) rec.checked = ck[1];
      }
    }
  }
  return rec;
}

const findings = [];
function report(item, rec, msg, where = [], { soft = false } = {}) {
  const d = rec.decisions[item];
  if (d === '적용 안 함' || d === '해당 없음') return;
  findings.push({ level: d === '적용' && !soft ? 'error' : 'warn', item, decision: d || '없음', msg, where });
}

function symbols(svg) {
  const map = new Map();
  for (const m of lf(svg).matchAll(/<symbol\b([^>]*)>([\s\S]*?)<\/symbol>/g)) {
    const id = (m[1].match(/\bid="([^"]+)"/) || [])[1];
    if (id) map.set(id, m[2].replace(/\s+/g, ' ').replace(/> </g, '><').trim());
  }
  return map;
}

function grepFiles(files, re, { skip } = {}) {
  const hits = [];
  for (const f of files) {
    if (skip && skip(f)) continue;
    const text = lf(fs.readFileSync(path.join(appDir, f), 'utf8'));
    text.split('\n').forEach((line, i) => { if (re.test(line) && !/<symbol\b/.test(line)) hits.push(`${f}:${i + 1}`); });
  }
  return hits;
}

const manifest = JSON.parse(await readStd('manifest.json'));
const isStdHostRepo = path.resolve(appDir).toLowerCase() === path.resolve(here, '../..').toLowerCase();
const all = listFiles(appDir).filter(f => !(isStdHostRepo && f.startsWith('sh-standard/webapp-common-gui/')));
const rec = readRecord(all);
const text = all.filter(f => TEXT_EXT.has(path.extname(f).toLowerCase()) && fs.statSync(path.join(appDir, f)).size < 2 << 20);
const sharedNames = new Set(manifest.files.map(f => path.basename(f.file)));
const isSharedCopy = f => sharedNames.has(path.basename(f));

// shared-files: 사본이 있으면 hash, 받아야 하는데 없으면 알림
for (const sf of manifest.files) {
  const name = path.basename(sf.file);
  if (name === 'icons.svg') continue;                            // 아이콘은 아래 icons에서 그림마다 견준다
  if (sf.need === 'series' && rec.series !== sf.series) continue;
  const copies = text.filter(f => path.basename(f) === name);
  const want = sf.hash;
  const hostUsesStd = isStdHostRepo && text.some(f => lf(fs.readFileSync(path.join(appDir, f), 'utf8')).includes(`sh-standard/webapp-common-gui/${sf.file}`));
  const same = copies.filter(f => hashOf(fs.readFileSync(path.join(appDir, f), 'utf8')) === want);
  const item = name === 'theme-icon.css' ? 'theme-icon'
    : name === 'map.css' ? 'map-display-standard'
    : name === 'cg-shell.js' ? 'cg-shell'
    : (name === 'sheet.css' || name === 'cg-sheet.js') ? 'cg-sheet'
    : name === 'cg-update.js' ? 'cg-update'
    : name === 'tokens.json' ? 'tokens-json'
    : name.endsWith('icon-roles.json') ? 'icon-roles'
    : 'shared-files';
  if (hostUsesStd) continue;
  if (copies.length && !same.length) {
    const older = [], changed = [];
    for (const f of copies) {
      const v = verOf(fs.readFileSync(path.join(appDir, f), 'utf8'));
      (sf.version && v && cmpVer(v, sf.version) < 0 ? older : changed).push(v ? `${f} (${v})` : f);
    }
    if (older.length) report(item, rec, `${sf.file} 사본이 옛 판(표준 ${sf.version}) → 동기화로 새 파일 받기`, older, { soft: true });
    if (changed.length) report(item, rec, `${sf.file} 사본을 앱에서 고침(표준 ${sf.version || ''}과 판은 같거나 모르는데 내용이 다름) → 원본 그대로 두고 앱만의 모양은 앱 css에서 덮기`, changed, { soft: name === 'cg-shell.js' && rec.decisions['cg-shell'] !== '적용' });
  } else if (!copies.length) {
    const need = sf.need === 'always' || sf.need === 'series' || (sf.need === 'frame' && rec.frame !== false);
    if (need) report(item, rec, `${sf.file} 파일이 없음(${sf.need === 'frame' ? '화면 틀을 쓰는 앱' : sf.need === 'series' ? '계열 앱' : '모든 앱'}이 받는 공유 파일)`, [], { soft: true });
    else if (rec.decisions[item] === '적용') report(item, rec, `${sf.file} 파일이 없음(「적용」으로 적혀 있음)`);
  }
}

// icons: 같은 id인데 그림이 다르면 뜻이 흔들린다
const stdIcons = symbols(await readStd('icons.svg'));
if (rec.series) for (const sf of manifest.files.filter(f => f.need === 'series' && f.series === rec.series && f.file.endsWith('.svg')))
  for (const [k, v] of symbols(await readStd(sf.file))) stdIcons.set(k, v);
const iconDiff = [];
for (const f of text.filter(f => f.endsWith('.svg') || f.endsWith('.html'))) {
  for (const [id, body] of symbols(fs.readFileSync(path.join(appDir, f), 'utf8')))
    if (stdIcons.has(id) && stdIcons.get(id) !== body) iconDiff.push(`${f} #${id}`);
}
if (iconDiff.length) report('shared-files', rec, '표준과 같은 id인데 그림이 다른 아이콘', iconDiff);

const code = text.filter(f => !isSharedCopy(f) && !f.endsWith('.json') && !/\.(test|spec)\.[jt]sx?$/.test(f) && !f.startsWith('tests/'));

// rail-icon-only
const rail = grepFiles(code, /\brail[-_]?(lbl|label|text|caption|name)\b|\brail(Lbl|Label|Text|Caption)\b/);
if (rail.length) report('rail-icon-only', rec, '레일 단추에 이름 글자를 다는 코드(레일은 아이콘만, 이름은 title · aria-label로)', rail);

// icon-roles
const login = grepFiles(code, /#i-login\b|['"]i-login['"]|\bLogIn\b|['"]log-in['"]/);
if (login.length) report('icon-roles', rec, '로그인을 i-login(log-in)으로 그림 → 사람 i-user(user)', login);
const sliders = grepFiles(code, /#i-sliders\b|['"]i-sliders['"]|\bSliders(Horizontal|Vertical)?\b|['"]sliders(-horizontal|-vertical)?['"]/);
if (sliders.length) report('icon-roles', rec, '설정을 i-sliders(조절기)로 그림 → 톱니 i-gear(settings)', sliders);

// screen-axis: 옛 960px 경계 + 비표준 매직 브레이크포인트 린터 (yahotravel-admin/version.mjs 패턴 역채택)
const w960 = grepFiles(code, /(max|min)-width\s*:\s*96[01]px|matchMedia\([^)]*96[01]px/);
if (w960.length) report('screen-axis', rec, '옛 960px 경계(세 칸 축: 모바일 ≤600 · 반쪽 601~1279 · 전체 ≥1280)', w960);
const STD_BP = new Set([559, 560, 600, 601, 900, 901, 1279, 1280]);
const badBp = [];
for (const f of code.filter(x => x.endsWith('.css'))) {
  const lines = lf(fs.readFileSync(path.join(appDir, f), 'utf8')).split('\n');
  lines.forEach((line, i) => {
    if (!/@media\b/.test(line)) return;
    for (const m of line.matchAll(/(?:min|max)-width\s*:\s*(\d+)px/g)) {
      const px = Number(m[1]);
      if (!STD_BP.has(px) && px >= 500 && px <= 1400 && px !== 960 && px !== 961) {
        badBp.push(`${f}:${i + 1} (${px}px)`);
      }
    }
  });
}
if (badBp.length) report('screen-axis', rec, '세 칸 축 표준 외 비표준 @media 폭 경계 사용(표준: 560 · 600/601 · 900 · 1279/1280px)', badBp, { soft: true });

// series
if (rec.legacy.length) report('series', rec, '옛 계열 기록 파일이 남음 → common-gui.md 「계열」 · 「계열 항목」으로 합치고 지우기', rec.legacy);

// 확장 체크리스트 검사 (앱 기록에 해당 항목이 「적용」일 때만 필수 규칙 검증)
const hasAny = (files, re) => files.some(f => re.test(lf(fs.readFileSync(path.join(appDir, f), 'utf8'))));

// settings-drawer-fit-and-footer-link: 설정 서랍 한 화면 제약(100dvh) + 하단 단독 「상세 설정으로」
if (rec.decisions['settings-drawer-fit-and-footer-link'] === '적용') {
  if (!hasAny(code, /상세 설정으로/)) report('settings-drawer-fit-and-footer-link', rec, '설정 서랍 하단 단독 행 「상세 설정으로 →」 문구가 코드에 없음');
  if (!hasAny(code, /100dvh/)) report('settings-drawer-fit-and-footer-link', rec, '설정 서랍 한 화면 높이 제약(100dvh)이 스타일에 없음');
}

// theme-set-2: 기본 테마 12종 필수 (공유 코어 cg-shell.js 포함 검사)
if (rec.decisions['theme-set-2'] === '적용') {
  const REQUIRED_THEMES = ['light', 'dark', 'gray', 'navy', 'contrast', 'brown', 'gold', 'purple', 'ivory', 'pink', 'custom', 'system'];
  const themeFiles = [...code, ...text.filter(f => path.basename(f) === 'cg-shell.js')];
  const allCodeText = themeFiles.map(f => lf(fs.readFileSync(path.join(appDir, f), 'utf8'))).join('\n');
  const missing = REQUIRED_THEMES.filter(t => !new RegExp(`['"\`]${t}['"\`]`).test(allCodeText));
  if (missing.length) report('theme-set-2', rec, `필수 테마 12종 중 누락: ${missing.join(', ')}`);
}

// menu-mobile-only-and-search-pos: 601px 이상 햄버거 숨김용 cg-menu-btn
if (rec.decisions['menu-mobile-only-and-search-pos'] === '적용') {
  if (!hasAny(code, /\bcg-menu-btn\b/)) report('menu-mobile-only-and-search-pos', rec, '헤더 메뉴 버튼에 cg-menu-btn 클래스가 없음(601px 이상 숨김 · 오른쪽 이동)');
}

// drawer-resize-swipe: 패널 드래그 리사이저 cg-resizer
if (rec.decisions['drawer-resize-swipe'] === '적용') {
  if (!hasAny(code, /\bcg-resizer\b/)) report('drawer-resize-swipe', rec, '패널 드래그 리사이저(.cg-resizer)가 코드에 없음');
}

// map-zindex-isolation: 지도 내부 요소가 --z-header(60) 이상 z-index를 쓰는지 멀티라인 블록 포함 검사
if (rec.decisions['map-zindex-isolation'] === '적용') {
  const cssCode = code.filter(f => f.endsWith('.css'));
  const badZ = [];
  const blockRe = /\.(map-legend|map-src|map-ctrl|cg-map-controls|cg-map-pop|cg-map-legend)\b[^{]*\{[^}]*z-index\s*:\s*([6-9]\d|\d{3,})/g;
  for (const f of cssCode) {
    const src = lf(fs.readFileSync(path.join(appDir, f), 'utf8'));
    for (const m of src.matchAll(blockRe)) {
      const ln = src.slice(0, m.index).split('\n').length;
      badZ.push(`${f}:${ln}`);
    }
  }
  if (badZ.length) report('map-zindex-isolation', rec, '지도 내부 UI가 --z-header(60) 이상 z-index를 사용함(60 미만으로 격리 필요)', badZ);
}

// address-input-search-standard: 2027년 종료 예정인 t1.daumcdn.net 우편번호 CDN 사용 금지
const daumHits = grepFiles(code, /t1\.daumcdn\.net\/mapjsapi\/bundle\/postcode/i);
if (daumHits.length) report('address-input-search-standard', rec, '종료 예정 도메인 t1.daumcdn.net 사용 금지 → t1.kakaocdn.net 공식 CDN 사용 필요', daumHits);

// map-remote-no-border: 리모컨 버튼 클래스명 오타(.cg-map-ctrl) 및 .cg-map-ctl 누락 검사
if (rec.decisions['map-display-standard'] === '적용' || rec.decisions['map-remote-no-border'] === '적용') {
  const badCtl = grepFiles(code, /\bcg-map-ctrl\b/);
  if (badCtl.length) report('map-remote-no-border', rec, '지도 리모컨 버튼 클래스명 오타(cg-map-ctrl → map.css 표준은 cg-map-ctl, border: 0 미적용 원인)', badCtl);
  if (hasAny(code, /\bcg-map-controls\b/) && !hasAny(code, /\bcg-map-ctl\b/)) {
    report('map-remote-no-border', rec, '지도 리모컨(.cg-map-controls) 내부 버튼에 표준 클래스 .cg-map-ctl(border: 0)이 없음');
  }
}

// map-world-detail-and-seam & map-neighbor-admin-dynamic: 나라별 지도 주변국 world('detail') + .cg-map-seam + 주변국 행정구역 동적 수신 검사
if (rec.decisions['map-display-standard'] === '적용' || rec.decisions['map-world-detail-and-seam'] === '적용' || rec.decisions['map-neighbor-admin-dynamic'] === '적용') {
  const nonStore = code.filter(f => path.basename(f) !== 'geo-store.js' && path.basename(f) !== 'geo-store.d.ts');
  const liteWorld = grepFiles(nonStore, /\.world\(\s*['"]lite['"]\s*\)/);
  if (liteWorld.length && !hasAny(nonStore, /['"]detail['"]/)) {
    report('map-world-detail-and-seam', rec, "주변국 지도에 world('lite') 사용 → 군사분계선 일치 · 정밀 해안선이 포함된 world('detail') 사용 필요", liteWorld);
  }
  if (hasAny(nonStore, /\bcg-map-foreign\b/) && !hasAny(nonStore, /\bcg-map-seam\b/)) {
    report('map-world-detail-and-seam', rec, '이웃 나라 땅(.cg-map-foreign)은 있으나 국경 이음새 마스크(.cg-map-seam)가 없음');
  }
  if (rec.decisions['map-neighbor-admin-dynamic'] === '적용' && hasAny(nonStore, /\bcg-map-foreign\b/)) {
    if (!hasAny(nonStore, /\bcg-map-foreign-area\b/) || !hasAny(nonStore, /\bcg-map-foreign-edge\b/)) {
      report('map-neighbor-admin-dynamic', rec, '주변국 행정구역 동적 수신 표준(.cg-map-foreign-area · .cg-map-foreign-edge)이 지도 렌더러에 없음');
    }
  }
}

const errors = findings.filter(f => f.level === 'error').length;
const warns = findings.length - errors;
if (asJson) {
  console.log(JSON.stringify({ app: path.basename(appDir), common: manifest.common, record: { checked: rec.checked, frame: rec.frame, series: rec.series }, errors, warns, findings }, null, 2));
} else {
  const s = rec.series ? ` · ${manifest.series[rec.series]?.name || rec.series} ${manifest.series[rec.series]?.version || ''}` : '';
  console.log(`Common GUI 적합성 검사 · ${path.basename(appDir)} (표준 Common ${manifest.common}${s})`);
  console.log(`기록: 확인한 판 ${rec.checked || '없음'} · 화면 틀 ${rec.frame === null ? '모름' : rec.frame ? '씀' : '쓰지 않음'} · 계열 ${rec.series || '없음'}`);
  for (const f of findings) {
    console.log(`${f.level === 'error' ? '✗' : '!'} [${f.item} · ${f.decision}] ${f.msg}`);
    for (const w of f.where.slice(0, 8)) console.log(`    ${w}`);
    if (f.where.length > 8) console.log(`    … 그 밖 ${f.where.length - 8}곳`);
  }
  console.log(`오류 ${errors} · 주의 ${warns}`);
}
process.exit(errors ? 1 : 0);
