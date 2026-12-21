// @ts-check
/**
 * Common GUI 도구 시험 (브라우저 없음)
 *   - manifest.json이 공유 파일과 맞고 공유 CSS가 30KB 안이다(scripts/common-gui-manifest.js --check)
 *   - 적합성 검사(check-app.mjs)가 일부러 어긴 견본 앱(tests/check-app-fixture)에서
 *     「적용」 항목은 오류, 「보류」는 주의로 잡고, 「해당 없음」은 보지 않는다
 *   견본에는 앱이 가진 파일만 두고, 공유 파일 사본은 시험할 때 표준에서 새로 복사한다(표준을 고쳐도 견본을 손볼 일이 없게).
 */
const { test, expect } = require('@playwright/test');
const { spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

const ROOT = path.join(__dirname, '..');
const run = (...args) => spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8' });

test('manifest.json이 공유 파일과 맞고 공유 CSS가 한도 안이다', () => {
  const r = run('scripts/common-gui-manifest.js', '--check');
  expect(r.stderr).toBe('');
  expect(r.status).toBe(0);
});

test('적합성 검사: 앱 기록의 결정대로 오류 · 주의를 나눈다', () => {
  const std = path.join(ROOT, 'sh-standard', 'webapp-common-gui');
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'check-app-'));
  fs.cpSync(path.join(__dirname, 'check-app-fixture'), app, { recursive: true });
  fs.copyFileSync(path.join(std, 'tokens.css'), path.join(app, 'css', 'tokens.css'));             // 그대로 복사 → 지적 없음
  fs.copyFileSync(path.join(std, 'icon-roles.json'), path.join(app, 'icon-roles.json'));          // 그대로 복사 → 지적 없음
  const shell = fs.readFileSync(path.join(std, 'shell.css'), 'utf8');
  fs.writeFileSync(path.join(app, 'css', 'shell.css'), shell.replace(/\}\s*$/, '}\n.cg-rail { width: 64px; }\n'));   // 같은 판인데 고침 → 오류
  const r = run('sh-standard/webapp-common-gui/check-app.mjs', app, '--json');
  fs.rmSync(app, { recursive: true, force: true });
  expect(r.status).toBe(1);
  const out = JSON.parse(r.stdout);
  const pick = (item, level) => out.findings.filter(f => f.item === item && f.level === level);

  expect(out.record).toEqual({ checked: 'v0.7.0', frame: true, series: null });
  // 같은 판인데 고친 공유 파일, 같은 id인데 다른 아이콘 그림 → 오류(shared-files 적용)
  expect(pick('shared-files', 'error').map(f => f.where).flat()).toEqual([expect.stringMatching(/^css\/shell\.css \(v[\d.]+\)$/), 'icons.svg #i-gear']);
  // 그대로 복사한 tokens.css · icon-roles.json은 지적하지 않는다
  expect(out.findings.some(f => f.where.some(w => /tokens\.css|icon-roles\.json/.test(w)))).toBe(false);
  expect(pick('rail-icon-only', 'error')[0].where).toEqual(['css/app.css:1']);
  expect(pick('screen-axis', 'warn')[0].where).toEqual(['css/app.css:2']);
  // icon-roles는 「해당 없음」이라 js/app.js의 i-login을 보지 않는다
  expect(out.findings.some(f => f.item === 'icon-roles')).toBe(false);
  expect(out.errors).toBe(3);
  expect(out.warns).toBe(1);
});
