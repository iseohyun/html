#!/usr/bin/env node
/**
 * tokens.json → Android Jetpack Compose Tokens.kt 생성기
 *   node scripts/export-tokens-kt.mjs [--package com.iseohyun.commongui] [--out path/to/Tokens.kt]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const tokensPath = path.join(here, '..', 'sh-standard', 'webapp-common-gui', 'tokens.json');
const tokens = JSON.parse(fs.readFileSync(tokensPath, 'utf8'));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const pkg = opt('--package', 'com.iseohyun.commongui');
const out = opt('--out', null);

const hexToKt = (hex) => {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || ''));
  return m ? `Color(0xFF${m[1].toUpperCase()})` : 'Color(0xFF000000)';
};

const lines = [
  `// Auto-generated from sh-standard/webapp-common-gui/tokens.json (${tokens.version})`,
  `package ${pkg}`,
  '',
  'import androidx.compose.ui.graphics.Color',
  'import androidx.compose.ui.unit.dp',
  '',
  'object CommonGuiTokens {',
  `    const val VERSION = "${tokens.version}"`,
  `    val RailWidth = ${tokens.layout.railW}.dp`,
  `    val PanelWidth = ${tokens.layout.panelW}.dp`,
  `    val HeaderHeight = ${tokens.layout.headerH}.dp`,
  `    val MobileMaxWidth = ${tokens.layout.breakpoints.mobileMax}.dp`,
  `    val FullMinWidth = ${tokens.layout.breakpoints.fullMin}.dp`,
  `    val RadiusSm = ${tokens.radius.sm}.dp`,
  `    val RadiusMd = ${tokens.radius.md}.dp`,
  `    val RadiusLg = ${tokens.radius.lg}.dp`,
  '}',
  '',
  'data class CgColorScheme(',
  '    val isDark: Boolean, val bg: Color, val surface: Color, val sunken: Color,',
  '    val line: Color, val fg: Color, val muted: Color, val active: Color,',
  '    val alert: Color, val accentTheme: Color, val mapSeaTheme: Color',
  ')',
  '',
  'val CgThemes: Map<String, CgColorScheme> = mapOf(',
];

for (const [name, t] of Object.entries(tokens.themes)) {
  lines.push(`    "${name}" to CgColorScheme(${t.scheme === 'dark'}, ${hexToKt(t.bg)}, ${hexToKt(t.surface)}, ${hexToKt(t.sunken)}, ${hexToKt(t.line)}, ${hexToKt(t.fg)}, ${hexToKt(t.muted)}, ${hexToKt(t.active)}, ${hexToKt(t.alert)}, ${hexToKt(t.accentTheme)}, ${hexToKt(t.mapSeaTheme)}),`);
}
lines.push(')', '');

const output = lines.join('\n');
if (out) {
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(path.resolve(out), output, 'utf8');
  console.log(`✓ Tokens.kt 생성 완료 (${tokens.version}) → ${out}`);
} else {
  process.stdout.write(output);
}
