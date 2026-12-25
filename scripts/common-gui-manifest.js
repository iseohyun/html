#!/usr/bin/env node
/**
 * Common GUI 공유 파일 목록(manifest.json)을 만든다.
 *
 *   node scripts/common-gui-manifest.js          만들기(sh-standard/webapp-common-gui/manifest.json)
 *   node scripts/common-gui-manifest.js --check  지금 파일과 manifest가 맞는지, 공유 CSS gzip 예산 안인지 보기(틀리면 exit 1)
 *
 * 앱은 이 목록에 적힌 파일만 받아 그대로 쓴다(고치지 않음). 「해당 없음」으로 정한 기능의 파일은 받지 않는다.
 * hash는 내용의 SHA-256 앞 16자리이고, 줄바꿈은 LF로 맞춰 잰다(git이 CRLF로 꺼내도 같은 값).
 * 적합성 검사(check-app)는 앱이 가진 사본의 hash를 이 값과 견준다.
 *
 * CSS 예산 (v0.8.0 역할별 gzip 상한):
 *   - 코어(always + frame: tokens.css + shell.css) 합계 ≤ 5KB gzip
 *   - 선택 기능/계열 CSS(map.css · theme-icon.css · sheet.css 등) 각 파일 ≤ 4KB gzip
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..', 'sh-standard', 'webapp-common-gui');
const OUT = path.join(ROOT, 'manifest.json');
const CORE_CSS_GZ_LIMIT = 5 * 1024;
const FEATURE_CSS_GZ_LIMIT = 4 * 1024;

// 판: Common 판과 계열 판. 판 이력(rules/changes.md · series/<계열>/rules/changes.md)과 같게 둔다.
const COMMON_VERSION = 'v0.8.0';
const SERIES = {
  plans: { name: 'Plans 계열', version: 'v0.4.0' },
  quizquiz: { name: 'QuizQuiz 계열', version: 'v0.4.0' },
};

// need: always(모든 앱) | frame(화면 틀을 쓰는 앱) | feature(그 기능이 있는 앱만) | series(그 계열을 따르는 앱만). items는 관련 판 이력 항목
const FILES = [
  { file: 'tokens.json', need: 'feature', feature: 'tokens-json', what: '플랫폼 중립 토큰 단일 원본 (웹 CSS · Android Compose 공용)', items: ['non-shell-bare-profiles-and-tokens-json'] },
  { file: 'tokens.css', need: 'always', what: '색 · 글꼴 · 크기 · 테마 토큰' },
  { file: 'shell.css', need: 'frame', what: '레일 · 패널 · 헤더 · 본문 · 서랍 · 토스트, 세 칸 축', items: ['screen-axis', 'rail-icon-only', 'toast', 'drawer-per-rail-width-and-pin'] },
  { file: 'cg-shell.js', need: 'feature', feature: 'cg-shell', what: '공통 화면 틀 · 테마 12종 · WCAG 대비 · 바다색 · 리사이저 · LIFO 레이어 · 스와이프 · 토스트 코어 JS', items: ['drawer-resize-swipe', 'drawer-per-rail-width-and-pin', 'rail-side', 'theme-set-2', 'custom-theme', 'toast'] },
  { file: 'sheet.css', need: 'feature', feature: 'sheet', what: '아래 서랍(BottomSheet) · 확인/입력/상세 모달(<dialog>)', items: ['bottom-sheet-and-dialog'] },
  { file: 'cg-sheet.js', need: 'feature', feature: 'sheet', what: '아래 서랍 제스처 · 범용 확인/입력/상세 <dialog> 코어 JS', items: ['bottom-sheet-and-dialog'] },
  { file: 'cg-update.js', need: 'feature', feature: 'update', what: '단조 버전 비교(newer) · 유휴 자동 맞춤 · 수동 확인 코어 JS', items: ['auto-manual-version-sync'] },
  { file: 'theme-icon.css', need: 'feature', feature: 'theme-picker', what: '테마 고르기의 동그라미 아이콘', items: ['theme-icon'] },
  { file: 'map.css', need: 'feature', feature: 'map', what: '지도(리모컨 · 바다 · 경계선 · 경로 · 재생 · 로딩 화면)', items: ['map-display-standard', 'map-loading-overlay'] },
  { file: 'icons.svg', need: 'always', what: '공통 선 아이콘(symbol)' },
  { file: 'icon-roles.json', need: 'always', what: '역할 → 아이콘(로그인 = 사람, 설정 = 톱니)', items: ['icon-roles'] },
  { file: 'series/plans/icons.svg', need: 'series', series: 'plans', what: 'Plans 계열이 더한 아이콘' },
  { file: 'series/plans/plans-icon-roles.json', need: 'series', series: 'plans', what: 'Plans 계열이 더한 역할' },
];

const PLANNED = [
  { file: 'calendar.css', feature: 'calendar', what: '달력 · 1년 보기' },
  { file: 'series/plans/timeline.css', feature: 'timeline', series: 'plans', what: '타임라인 줄' },
];

function hashOf(abs) {
  const text = fs.readFileSync(abs, 'utf8').replace(/\r\n/g, '\n');
  const buf = Buffer.from(text, 'utf8');
  const v = (text.slice(0, 320).match(/·\s*(v\d+\.\d+\.\d+)/) || text.match(/"version":\s*"(v[\d.]+)"/) || [])[1] || null;
  const gzBytes = zlib.gzipSync(buf, { level: 9 }).length;
  return { version: v, hash: crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16), bytes: buf.length, gzBytes };
}

function build() {
  const files = FILES.map(f => {
    const abs = path.join(ROOT, f.file);
    if (!fs.existsSync(abs)) throw new Error('없는 파일: ' + f.file);
    return { ...f, ...hashOf(abs) };
  });
  const cssFiles = files.filter(f => f.file.endsWith('.css'));
  const cssBytes = cssFiles.reduce((n, f) => n + f.bytes, 0);
  const coreCssFiles = cssFiles.filter(f => f.need === 'always' || f.need === 'frame');
  const featureCssFiles = cssFiles.filter(f => f.need === 'feature' || f.need === 'series');
  const coreGzBytes = coreCssFiles.reduce((n, f) => n + f.gzBytes, 0);
  const maxFeatureGzBytes = featureCssFiles.reduce((m, f) => Math.max(m, f.gzBytes), 0);
  return {
    $comment: 'Common GUI 공유 파일 목록. scripts/common-gui-manifest.js가 만든다. 손으로 고치지 않는다. 뜻은 rules/series.md · rules/screen.md 「공유 파일」.',
    common: COMMON_VERSION,
    series: SERIES,
    base: 'https://iseohyun.com/sh-standard/webapp-common-gui/',
    cssBudget: {
      mode: 'gzip-per-role',
      coreGzLimit: CORE_CSS_GZ_LIMIT,
      coreGzBytes,
      featureGzLimit: FEATURE_CSS_GZ_LIMIT,
      maxFeatureGzBytes,
      totalRawBytes: cssBytes,
    },
    files,
    planned: PLANNED,
    _featureCssFiles: featureCssFiles,
  };
}

const raw = build();
const featureCssFiles = raw._featureCssFiles;
delete raw._featureCssFiles;
const text = JSON.stringify(raw, null, 2) + '\n';
const problems = [];
if (raw.cssBudget.coreGzBytes > CORE_CSS_GZ_LIMIT) {
  problems.push(`코어 CSS gzip 합계 ${raw.cssBudget.coreGzBytes}B가 한도 ${CORE_CSS_GZ_LIMIT}B를 넘음`);
}
for (const f of featureCssFiles) {
  if (f.gzBytes > FEATURE_CSS_GZ_LIMIT) {
    problems.push(`선택 기능 CSS ${f.file} gzip ${f.gzBytes}B가 파일당 한도 ${FEATURE_CSS_GZ_LIMIT}B를 넘음`);
  }
}

if (process.argv.includes('--check')) {
  const now = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') : '';
  if (now !== text) problems.push('manifest.json이 지금 파일과 다름: node scripts/common-gui-manifest.js 로 다시 만들 것');
  if (problems.length) { problems.forEach(p => console.error('✗ ' + p)); process.exit(1); }
  console.log(`✓ manifest 맞음 · 코어 CSS ${raw.cssBudget.coreGzBytes}B/${CORE_CSS_GZ_LIMIT}B gz · 선택 기능 최대 ${raw.cssBudget.maxFeatureGzBytes}B/${FEATURE_CSS_GZ_LIMIT}B gz`);
} else {
  fs.writeFileSync(OUT, text);
  console.log(`manifest.json 만듦 · 파일 ${raw.files.length}개 · 코어 CSS ${raw.cssBudget.coreGzBytes}B/${CORE_CSS_GZ_LIMIT}B gz · 선택 기능 최대 ${raw.cssBudget.maxFeatureGzBytes}B/${FEATURE_CSS_GZ_LIMIT}B gz`);
  if (problems.length) { problems.forEach(p => console.error('✗ ' + p)); process.exit(1); }
}
