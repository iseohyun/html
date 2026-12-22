#!/usr/bin/env node
/**
 * Common GUI 공유 파일 목록(manifest.json)을 만든다.
 *
 *   node scripts/common-gui-manifest.js          만들기(sh-standard/webapp-common-gui/manifest.json)
 *   node scripts/common-gui-manifest.js --check  지금 파일과 manifest가 맞는지, 공유 CSS가 한도 안인지 보기(틀리면 exit 1)
 *
 * 앱은 이 목록에 적힌 파일만 받아 그대로 쓴다(고치지 않음). 「해당 없음」으로 정한 기능의 파일은 받지 않는다.
 * hash는 내용의 SHA-256 앞 16자리이고, 줄바꿈은 LF로 맞춰 잰다(git이 CRLF로 꺼내도 같은 값).
 * 적합성 검사(check-app)는 앱이 가진 사본의 hash를 이 값과 견준다.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..', 'sh-standard', 'webapp-common-gui');
const OUT = path.join(ROOT, 'manifest.json');
const CSS_LIMIT = 30 * 1024;   // 공유 CSS 합계 한도(Common의 모든 css + 계열의 공유 css)

// 판: Common 판과 계열 판. 판 이력(rules/changes.md · series/<계열>/rules/changes.md)과 같게 둔다.
const COMMON_VERSION = 'v0.7.0';
const SERIES = {
  plans: { name: 'Plans 계열', version: 'v0.3.0' },
  quizquiz: { name: 'QuizQuiz 계열', version: 'v0.3.0' },
};

// need: always(모든 앱) | frame(화면 틀을 쓰는 앱) | feature(그 기능이 있는 앱만) | series(그 계열을 따르는 앱만). items는 관련 판 이력 항목
const FILES = [
  { file: 'tokens.css', need: 'always', what: '색 · 글꼴 · 크기 · 테마 토큰' },
  { file: 'shell.css', need: 'frame', what: '레일 · 패널 · 헤더 · 본문 · 서랍 · 토스트, 세 칸 축', items: ['screen-axis', 'rail-icon-only', 'toast'] },
  { file: 'cg-shell.js', need: 'feature', feature: 'cg-shell', what: '공통 화면 틀 · 테마 12종 · 바다색 · 리사이저 · 스와이프 · 토스트 코어 JS', items: ['drawer-resize-swipe', 'rail-side', 'theme-set-2', 'custom-theme', 'toast'] },
  { file: 'theme-icon.css', need: 'feature', feature: 'theme-picker', what: '테마 고르기의 동그라미 아이콘', items: ['theme-icon'] },
  { file: 'map.css', need: 'feature', feature: 'map', what: '지도(리모컨 · 바다 · 경계선 · 경로 · 재생 · 출처)', items: ['map-display-standard'] },
  { file: 'icons.svg', need: 'always', what: '공통 선 아이콘(symbol)' },
  { file: 'icon-roles.json', need: 'always', what: '역할 → 아이콘(로그인 = 사람, 설정 = 톱니)', items: ['icon-roles'] },
  { file: 'series/plans/icons.svg', need: 'series', series: 'plans', what: 'Plans 계열이 더한 아이콘' },
  { file: 'series/plans/plans-icon-roles.json', need: 'series', series: 'plans', what: 'Plans 계열이 더한 역할' },
];

// 아직 만들지 않은 기능별 css. 앱을 동기화할 때 그 기능을 가장 잘 하는 앱에서 줄여 옮긴다.
const PLANNED = [
  { file: 'calendar.css', feature: 'calendar', what: '달력 · 1년 보기' },
  { file: 'series/plans/timeline.css', feature: 'timeline', series: 'plans', what: '타임라인 줄' },
];

// 파일 머리(첫 줄)의 「· vX.Y.Z」가 그 파일의 판이다. 적합성 검사는 앱 사본의 머리 판이 이보다 낮으면 「옛 판」, 같은데 내용이 다르면 「고친 사본」으로 본다
function hashOf(abs) {
  const text = fs.readFileSync(abs, 'utf8').replace(/\r\n/g, '\n');
  const v = (text.slice(0, 300).match(/·\s*(v\d+\.\d+\.\d+)/) || text.match(/"version":\s*"(v[\d.]+)"/) || [])[1] || null;
  return { version: v, hash: crypto.createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 16), bytes: Buffer.byteLength(text, 'utf8') };
}

function build() {
  const files = FILES.map(f => {
    const abs = path.join(ROOT, f.file);
    if (!fs.existsSync(abs)) throw new Error('없는 파일: ' + f.file);
    return { ...f, ...hashOf(abs) };
  });
  const cssBytes = files.filter(f => f.file.endsWith('.css')).reduce((n, f) => n + f.bytes, 0);
  return {
    $comment: 'Common GUI 공유 파일 목록. scripts/common-gui-manifest.js가 만든다. 손으로 고치지 않는다. 뜻은 rules/series.md · rules/screen.md 「공유 파일」.',
    common: COMMON_VERSION,
    series: SERIES,
    base: 'https://iseohyun.com/sh-standard/webapp-common-gui/',
    cssLimit: CSS_LIMIT,
    cssBytes,
    files,
    planned: PLANNED,
  };
}

const manifest = build();
const text = JSON.stringify(manifest, null, 2) + '\n';
const problems = [];
if (manifest.cssBytes > CSS_LIMIT) problems.push(`공유 CSS ${manifest.cssBytes}B가 한도 ${CSS_LIMIT}B를 넘음`);

if (process.argv.includes('--check')) {
  const now = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') : '';
  if (now !== text) problems.push('manifest.json이 지금 파일과 다름: node scripts/common-gui-manifest.js 로 다시 만들 것');
  if (problems.length) { problems.forEach(p => console.error('✗ ' + p)); process.exit(1); }
  console.log(`✓ manifest 맞음 · 공유 CSS ${manifest.cssBytes}B / ${CSS_LIMIT}B`);
} else {
  fs.writeFileSync(OUT, text);
  console.log(`manifest.json 만듦 · 파일 ${manifest.files.length}개 · 공유 CSS ${manifest.cssBytes}B / ${CSS_LIMIT}B`);
  if (problems.length) { problems.forEach(p => console.error('✗ ' + p)); process.exit(1); }
}
