/**
 * @file tests/java-course.spec.js
 * @description 공학 > 프로그래밍 언어 > Java 강의 문서의 바깥 코드 보기를 검증한다.
 *   네 문서(환경설정하기 · 기초문법 · 객체지향 · 라이브러리)는 예제 코드를 GitHub 원문에서 받아
 *   <code href="…" data-strip="…">(modules/ui/code-loader.js)로 보여 준다.
 *   - 처음 열기 · 해시 이동 모두 페이지 오류가 없다
 *     (예전: 인라인 readSrcCode 가 문서 머리의 codeview.js 보다 먼저 돌아 「readSrcCode is not defined」,
 *      아직 빈 코드 블록에 줄 번호를 걸어 「Cannot read properties of undefined (reading 'trim')」)
 *   - 받아 온 원문에서 data-strip 에 적은 것(package · import · 주석 · 빈 줄)을 걷고, 하이라이트와 줄 번호를 입힌다
 *   GitHub 원문은 아래 고정 내용으로 바꿔 주고, 하이라이트(cdnjs)를 뺀 바깥 요청은 막는다.
 */
const { test, expect } = require('@playwright/test');

const JAVA_DIR = '/engineering/language/java/';
// 문서마다 GitHub 원문을 받아 보여 주는 코드 블록
const JAVA_DOCS = [
  { file: 'setting.html', blocks: ['helloWorld'] },
  { file: 'syntax.html', blocks: ['input-module', 'enum-code', 'mainFunc'] },
  { file: 'oop.html', blocks: ['inner-class'] },
  { file: 'library.html', blocks: ['sort'] }
];

// 모든 원문 자리에 돌려줄 고정 내용: package · import · 블록 주석 둘 · 줄 주석 · 빈 줄을 다 담는다
const FIXTURE_SOURCE = [
  'package demo;',
  '',
  'import java.util.List;',
  '',
  '/**',
  ' * 설명 주석',
  ' */',
  'public class Demo {',
  '',
  '    int first = 1; // 줄 주석',
  '    /* 블록 주석 */',
  '    int second = 2;',
  '}',
  ''
].join('\n');

async function routeExternal(page) {
  await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, route => {
    const url = route.request().url();
    // 하이라이트(highlight.js · 줄 번호 플러그인)는 index.html 이 싣는 cdnjs 그대로 쓴다
    if (url.startsWith('https://cdnjs.cloudflare.com/')) return route.continue();
    if (url.startsWith('https://raw.githubusercontent.com/')) {
      return route.fulfill({
        status: 200,
        contentType: 'text/plain; charset=utf-8',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: FIXTURE_SOURCE
      });
    }
    return route.abort(); // 구글 슬라이드 iframe · 분석 태그 등
  });
}

// 코드 블록의 상태: data-strip, 하이라이트 여부, 줄 번호 표의 줄들
async function readBlocks(page, ids) {
  return page.evaluate(ids => ids.map(id => {
    const code = document.getElementById(id);
    return {
      id,
      strip: code.getAttribute('data-strip') || '',
      highlighted: code.dataset.highlighted === 'yes',
      java: code.classList.contains('language-java'),
      lines: Array.from(code.querySelectorAll('td.hljs-ln-code')).map(td => td.textContent)
    };
  }), ids);
}

function expectCleanBlock(block) {
  const text = block.lines.join('\n');
  const words = block.strip.split(/\s+/);
  expect(block.highlighted, `#${block.id} 하이라이트`).toBe(true);
  expect(block.java, `#${block.id} Java 로 칠함`).toBe(true);
  expect(block.lines.length, `#${block.id} 줄 번호 표`).toBeGreaterThan(0);
  // 블록 주석 둘 사이의 코드도 남는다
  expect(text).toContain('public class Demo {');
  expect(text).toContain('int first = 1;');
  expect(text).toContain('int second = 2;');
  if (words.includes('package')) expect(text, `#${block.id} package 줄`).not.toContain('package demo;');
  if (words.includes('import')) expect(text, `#${block.id} import 줄`).not.toContain('import java.util.List;');
  if (words.includes('comment')) expect(text, `#${block.id} 주석`).not.toMatch(/\/\*|\*\/|\/\//);
  if (words.includes('emptyline')) expect(block.lines.some(l => l.trim() === ''), `#${block.id} 빈 줄`).toBe(false);
}

async function expectBlocksReady(page, ids) {
  for (const id of ids) {
    await expect(page.locator(`#${id} table.hljs-ln`)).toBeAttached();
  }
}

test.describe('Java 강의 문서의 바깥 코드 보기 (공학 > 프로그래밍 언어 > Java)', () => {
  test.beforeEach(async ({ page }) => {
    await routeExternal(page);
  });

  for (const doc of JAVA_DOCS) {
    test(`${doc.file}: 처음 열 때 페이지 오류 없이 원문을 받아 data-strip 대로 걷고 하이라이트 · 줄 번호를 입힌다 (390px)`, async ({ page }) => {
      const errors = [];
      page.on('pageerror', err => errors.push(err.message));
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/index.html#${JAVA_DIR}${doc.file}`);

      await expectBlocksReady(page, doc.blocks);
      (await readBlocks(page, doc.blocks)).forEach(expectCleanBlock);

      await page.waitForTimeout(300); // 줄 번호 플러그인은 setTimeout 안에서 돈다: 그 오류까지 기다린다
      expect(errors).toEqual([]);
    });
  }

  test('해시로 네 문서를 차례로 옮겨 다니고 처음 문서로 돌아와도 페이지 오류가 없고 코드 보기가 채워진다 (1280px)', async ({ page }) => {
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/index.html');

    for (const doc of [...JAVA_DOCS, JAVA_DOCS[0]]) {
      await page.evaluate(h => { window.location.hash = h; }, `#${JAVA_DIR}${doc.file}`);
      await expectBlocksReady(page, doc.blocks);
      (await readBlocks(page, doc.blocks)).forEach(expectCleanBlock);
    }

    await page.waitForTimeout(300);
    expect(errors).toEqual([]);
  });

  test('cleanSource: data-strip 낱말대로 걷고, 블록 주석이 둘이어도 그 사이의 코드는 남긴다', async ({ page }) => {
    await page.goto('/index.html');
    await page.waitForFunction(() => window.SiteModules && window.SiteModules.CodeLoader);
    const out = await page.evaluate(src => {
      const clean = window.SiteModules.CodeLoader.cleanSource;
      return {
        all: clean(src, 'package import comment emptyline'),
        commentOnly: clean(src, 'comment'),
        none: clean('\n\n  int a = 1;  \n\n', '')
      };
    }, FIXTURE_SOURCE);

    expect(out.all).toBe('public class Demo {\n    int first = 1; \n    int second = 2;\n}');
    expect(out.commentOnly.startsWith('package demo;\n\nimport java.util.List;')).toBe(true);
    expect(out.commentOnly).toContain('int first = 1;');
    expect(out.none).toBe('int a = 1;');
  });
});
