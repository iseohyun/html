#!/usr/bin/env node
/**
 * 구글 캘린더 「개발」 · 「이벤트」 → changelog.json
 *
 * 홈 달력 · 리스트(modules/features/site-history.js)는 지금처럼 /changelog.json을 읽는다.
 * 그 changelog.json을 이 스크립트가 구글 캘린더에서 만든다.
 *
 * - 「개발」 캘린더: 개발 · 강의 소식(env: iseohyun.com · App · Video)
 * - 「이벤트」 캘린더: 비개발 일정(env: Event, 홈에서는 로그인한 사람에게만 보임)
 * - 일정의 공개 범위가 「공개」인 것만 가져온다. 「비공개」 · 「기본값」 일정은 사이트에 나가지 않는다.
 * - 캘린더는 iCal 「비공개 주소」로 읽는다. 주소는 비밀번호와 같으므로 git에 올리지 않는
 *   scripts/calendar-feeds.local.json에 둔다(.gitignore). 예:
 *     { "dev": "https://calendar.google.com/calendar/ical/.../private-.../basic.ics",
 *       "event": "https://calendar.google.com/calendar/ical/.../private-.../basic.ics" }
 *
 * 일정 하나 = changelog 항목 하나
 *   제목 = projectName
 *   날짜 = 종일 일정의 첫날(date) ~ 끝날(endDate, 하루짜리면 없음)
 *   설명 = 아래 형식의 글. 「---」 줄 위는 「이름: 값」, 아래는 detail 본문.
 *     분류: Added            (Added · Changed · Fixed)
 *     환경: App              (개발 캘린더만: iseohyun.com · App · Video)
 *     경로: https://…        (projectPath)
 *     버전: 1.0.0
 *     요약: 한 줄 요약        (summary)
 *     미리보기: 예            (preview: true — 준비 중 표시)
 *     블로그: https://… | 글 제목
 *     이미지: /source/a.jpg | 대체 글   (여러 장이면 여러 줄. 그림 파일은 저장소에 두고 주소만 적는다)
 *     ---
 *     detail 본문(여러 줄)
 *
 * 쓰는 법
 *   node scripts/calendar-changelog.js sync           캘린더를 읽어 changelog.json을 다시 쓴다
 *   node scripts/calendar-changelog.js sync --dry     쓰지 않고 지금 changelog.json과 무엇이 다른지만 보인다
 *   node scripts/calendar-changelog.js roundtrip      지금 changelog.json을 설명 글로 바꿨다 되돌려 잃는 게 없는지 시험
 *   node scripts/calendar-changelog.js export         옮기기용: 항목마다 캘린더 · 제목 · 날짜 · 설명을 JSON으로 출력
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CHANGELOG_PATH = process.env.CHANGELOG_PATH || path.join(ROOT, 'changelog.json');
const FEEDS_PATH = process.env.CALENDAR_FEEDS_PATH || path.join(__dirname, 'calendar-feeds.local.json');

const EVENT_ENV = 'Event';
const DEV_ENVS = ['iseohyun.com', 'App', 'Video'];
const SEPARATOR = '---';

// 설명 글의 이름 ↔ changelog 필드
const FIELDS = [
  { label: '분류', key: 'type' },
  { label: '환경', key: 'env' },
  { label: '경로', key: 'projectPath' },
  { label: '버전', key: 'version' },
  { label: '요약', key: 'summary' }
];
const LABEL_TO_KEY = Object.fromEntries(FIELDS.map(f => [f.label, f.key]));

// changelog.json에 쓰는 필드 순서
const KEY_ORDER = ['date', 'endDate', 'type', 'env', 'preview', 'projectName', 'projectPath', 'version', 'summary', 'detail', 'blog', 'images'];

// ---------- changelog 항목 → 캘린더 일정 ----------

function calendarOf(entry) {
  return entry.env === EVENT_ENV ? 'event' : 'dev';
}

function formatDescription(entry) {
  const lines = [];
  for (const { label, key } of FIELDS) {
    if (key === 'env' && calendarOf(entry) === 'event') continue; // 이벤트 캘린더는 캘린더가 곧 환경
    if (entry[key] !== undefined && entry[key] !== '') lines.push(`${label}: ${entry[key]}`);
  }
  if (entry.preview === true) lines.push('미리보기: 예');
  if (entry.blog && entry.blog.url) {
    lines.push(`블로그: ${entry.blog.url}${entry.blog.label ? ` | ${entry.blog.label}` : ''}`);
  }
  for (const img of entry.images || []) {
    lines.push(`이미지: ${img.src}${img.alt ? ` | ${img.alt}` : ''}`);
  }
  if (entry.detail) {
    lines.push(SEPARATOR);
    lines.push(entry.detail);
  }
  return lines.join('\n');
}

// 종일 일정의 끝은 「다음 날 0시」(끝 날짜는 포함하지 않음)
function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

function toCalendarEvent(entry) {
  return {
    calendar: calendarOf(entry),
    summary: entry.projectName,
    startDate: entry.date,
    endDateExclusive: addDays(entry.endDate || entry.date, 1),
    description: formatDescription(entry)
  };
}

// ---------- 캘린더 일정 → changelog 항목 ----------

// 구글 캘린더 화면에서 설명을 고치면 HTML로 저장될 수 있어 글로 되돌린다
function htmlToText(text) {
  if (!/<\/?(p|br|div|ul|ol|li|a|b|i|span)\b/i.test(text)) return text;
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function splitPair(value) {
  const i = value.indexOf(' | ');
  return i < 0 ? [value.trim(), ''] : [value.slice(0, i).trim(), value.slice(i + 3).trim()];
}

function parseDescription(text, warn = () => {}) {
  const out = {};
  const lines = htmlToText(text || '').replace(/\r\n/g, '\n').split('\n');
  let i = 0;
  for (; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === SEPARATOR) { i++; break; }
    if (!line.trim()) continue;
    const m = line.match(/^\s*([^:]+?)\s*:\s?(.*)$/);
    if (!m) { warn(`알 수 없는 줄: ${line}`); continue; }
    const [, label, value] = m;
    if (LABEL_TO_KEY[label]) out[LABEL_TO_KEY[label]] = value.trim();
    else if (label === '미리보기') { if (/^(예|true|yes|y|1)$/i.test(value.trim())) out.preview = true; }
    else if (label === '블로그') { const [url, lbl] = splitPair(value); out.blog = lbl ? { url, label: lbl } : { url }; }
    else if (label === '이미지') { const [src, alt] = splitPair(value); (out.images = out.images || []).push(alt ? { src, alt } : { src }); }
    else warn(`알 수 없는 이름: ${label}`);
  }
  const detail = lines.slice(i).join('\n').trim();
  if (detail) out.detail = detail;
  return out;
}

function orderKeys(entry) {
  const ordered = {};
  for (const k of KEY_ORDER) if (entry[k] !== undefined) ordered[k] = entry[k];
  for (const k of Object.keys(entry)) if (!(k in ordered)) ordered[k] = entry[k];
  return ordered;
}

function fromCalendarEvent(ev, calendar, warn) {
  const parsed = parseDescription(ev.description, msg => warn(`${ev.start} ${ev.summary}: ${msg}`));
  const entry = { date: ev.start, ...parsed, projectName: ev.summary };
  const lastDay = addDays(ev.endExclusive, -1);
  if (lastDay > ev.start) entry.endDate = lastDay;
  if (calendar === 'event') entry.env = EVENT_ENV;
  else if (!DEV_ENVS.includes(entry.env)) warn(`${ev.start} ${ev.summary}: 환경이 ${JSON.stringify(entry.env)} — ${DEV_ENVS.join(' · ')} 중 하나여야 함`);
  if (!entry.type) warn(`${ev.start} ${ev.summary}: 분류 없음`);
  return orderKeys(entry);
}

// ---------- iCal 읽기 ----------

function unescapeText(v) {
  return v.replace(/\\([\\;,nN])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c));
}

function icsDate(v) {
  const m = v.match(/^(\d{4})(\d{2})(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

function parseIcs(ics) {
  const lines = ics.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
  const events = [];
  let cur = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { cur = {}; continue; }
    if (line === 'END:VEVENT') { if (cur) events.push(cur); cur = null; continue; }
    if (!cur) continue;
    const c = line.indexOf(':');
    if (c < 0) continue;
    const [name, ...params] = line.slice(0, c).split(';');
    const value = line.slice(c + 1);
    switch (name) {
      case 'SUMMARY': cur.summary = unescapeText(value).trim(); break;
      case 'DESCRIPTION': cur.description = unescapeText(value); break;
      case 'DTSTART': cur.start = icsDate(value); cur.allDay = params.includes('VALUE=DATE'); break;
      case 'DTEND': cur.endExclusive = icsDate(value); break;
      case 'CLASS': cur.class = value.trim(); break;
      case 'STATUS': cur.status = value.trim(); break;
      case 'CREATED': cur.created = value.trim(); break;
      case 'UID': cur.uid = value.trim(); break;
      case 'RRULE': cur.recurring = true; break;
      case 'RECURRENCE-ID': cur.recurrenceId = value.trim(); break;
    }
  }
  return events;
}

async function fetchFeed(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`캘린더를 읽지 못함 (status ${res.status}) — 비공개 주소가 바뀌었는지 확인`);
  return res.text();
}

async function readCalendars() {
  if (!fs.existsSync(FEEDS_PATH)) {
    throw new Error(`${FEEDS_PATH}가 없습니다. 「개발」 · 「이벤트」 캘린더의 iCal 비공개 주소를 { "dev": "…", "event": "…" }로 적어 주세요.`);
  }
  const feeds = JSON.parse(fs.readFileSync(FEEDS_PATH, 'utf8'));
  const warnings = [];
  const warn = msg => warnings.push(msg);
  const items = [];
  const skipped = { notPublic: 0, cancelled: 0 };
  for (const calendar of ['dev', 'event']) {
    if (!feeds[calendar]) throw new Error(`${path.basename(FEEDS_PATH)}에 "${calendar}" 주소가 없습니다.`);
    const events = parseIcs(await fetchFeed(feeds[calendar]));
    for (const ev of events) {
      if (ev.status === 'CANCELLED') { skipped.cancelled++; continue; }
      if (ev.class !== 'PUBLIC') { skipped.notPublic++; continue; }
      if (!ev.start || !ev.summary) { warn(`날짜나 제목이 없는 일정 건너뜀: ${ev.uid}`); continue; }
      if (!ev.allDay) warn(`${ev.start} ${ev.summary}: 종일 일정이 아님 — 날짜만 씀`);
      if (ev.recurring || ev.recurrenceId) warn(`${ev.start} ${ev.summary}: 반복 일정 — 첫 날짜만 씀`);
      if (!ev.endExclusive) ev.endExclusive = addDays(ev.start, 1);
      items.push({ entry: fromCalendarEvent(ev, calendar, warn), created: ev.created || '' });
    }
  }
  // 최근 날짜가 위로, 같은 날짜면 먼저 만든 일정이 위로
  items.sort((a, b) => (a.entry.date < b.entry.date ? 1 : a.entry.date > b.entry.date ? -1 : a.created.localeCompare(b.created)));
  return { entries: items.map(x => x.entry), warnings, skipped };
}

// ---------- 비교 · 쓰기 ----------

function canonical(entry) {
  return JSON.stringify(orderKeys(entry));
}

function entryKey(e) {
  return `${e.date} ${e.env} ${e.projectName}`;
}

function diffEntries(before, after) {
  const count = list => list.reduce((m, e) => m.set(canonical(e), (m.get(canonical(e)) || 0) + 1), new Map());
  const a = count(before), b = count(after);
  const removed = before.filter(e => { const n = b.get(canonical(e)) || 0; if (n > 0) { b.set(canonical(e), n - 1); return false; } return true; });
  const added = after.filter(e => { const n = a.get(canonical(e)) || 0; if (n > 0) { a.set(canonical(e), n - 1); return false; } return true; });
  return { removed, added };
}

function writeChangelog(entries) {
  const raw = fs.existsSync(CHANGELOG_PATH) ? fs.readFileSync(CHANGELOG_PATH, 'utf8') : '';
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const text = JSON.stringify(entries, null, 2).replace(/\n/g, eol) + eol;
  JSON.parse(text);
  fs.writeFileSync(CHANGELOG_PATH, text, 'utf8');
}

function readChangelog() {
  return JSON.parse(fs.readFileSync(CHANGELOG_PATH, 'utf8'));
}

// ---------- 명령 ----------

function roundtrip() {
  const entries = readChangelog();
  let bad = 0;
  entries.forEach((entry, idx) => {
    const ev = toCalendarEvent(entry);
    const back = fromCalendarEvent({
      summary: ev.summary, description: ev.description, start: ev.startDate, endExclusive: ev.endDateExclusive
    }, ev.calendar, msg => { bad++; console.log(`경고 #${idx}: ${msg}`); });
    if (canonical(back) !== canonical(entry)) {
      bad++;
      console.log(`다름 #${idx} ${entryKey(entry)}\n  원래: ${canonical(entry)}\n  복원: ${canonical(back)}`);
    }
  });
  const byCal = entries.reduce((m, e) => (m[calendarOf(e)]++, m), { dev: 0, event: 0 });
  console.log(`${entries.length}건 (개발 ${byCal.dev} · 이벤트 ${byCal.event}) — ${bad ? `문제 ${bad}건` : '모두 그대로 되돌아옴'}`);
  process.exitCode = bad ? 1 : 0;
}

function exportEvents() {
  process.stdout.write(JSON.stringify(readChangelog().map(toCalendarEvent), null, 2) + '\n');
}

async function sync(dry) {
  const { entries, warnings, skipped } = await readCalendars();
  const before = fs.existsSync(CHANGELOG_PATH) ? readChangelog() : [];
  const { removed, added } = diffEntries(before, entries);
  warnings.forEach(w => console.log(`경고: ${w}`));
  console.log(`캘린더에서 ${entries.length}건 (공개가 아니라 뺀 일정 ${skipped.notPublic} · 취소 ${skipped.cancelled})`);
  removed.forEach(e => console.log(`- 없어짐/바뀜: ${entryKey(e)}`));
  added.forEach(e => console.log(`+ 새로/바뀜: ${entryKey(e)}`));
  if (!removed.length && !added.length) console.log('changelog.json과 내용이 같습니다(순서 제외).');
  if (dry) return;
  writeChangelog(entries);
  console.log(`changelog.json에 ${entries.length}건을 썼습니다.`);
}

if (require.main === module) {
  const [cmd, ...rest] = process.argv.slice(2);
  const run = {
    sync: () => sync(rest.includes('--dry')),
    roundtrip,
    export: exportEvents
  }[cmd];
  if (!run) {
    console.log('쓰는 법: node scripts/calendar-changelog.js <sync [--dry] | roundtrip | export>');
    process.exitCode = 1;
  } else {
    Promise.resolve(run()).catch(err => { console.error(err.message); process.exitCode = 1; });
  }
}

module.exports = { formatDescription, parseDescription, parseIcs, toCalendarEvent, fromCalendarEvent };
