/**
 * @file modules/ui/code-loader.js
 * @module SiteModules.CodeLoader
 * @description 코드 블록에 문법 강조와 줄 번호를 입히고, 외부 소스 파일을 불러와 코드 블록에 표시하며 접기/펼치기(toggleContent)를 제공한다.
 *   - <code href="파일 주소">: 파일을 받아 채운 뒤 그 블록을 칠한다.
 *   - data-strip="package import comment emptyline": 받아 온 원문에서 적은 것을 걷고 앞뒤를 다듬는다 (없으면 원문 그대로).
 */

window.SiteModules = window.SiteModules || {};

window.SiteModules.CodeLoader = (function() {
  
  function init(container) {
    const parentNode = container || document;
    
    // Automatically wrap pre elements that do not contain code elements (excluding shells)
    const pres = Array.from(parentNode.getElementsByTagName("pre"));
    pres.forEach(pre => {
      if (!pre.querySelector("code") && !pre.closest(".shell")) {
        const codeElement = document.createElement("code");
        if (pre.className) {
          codeElement.className = pre.className;
        }
        while (pre.firstChild) {
          codeElement.appendChild(pre.firstChild);
        }
        pre.appendChild(codeElement);
      }
    });

    // 지금 내용이 있는 코드 블록은 바로 칠하고, <code href="…">는 파일을 받아 채운 뒤에 그 블록만 칠한다
    runHighlight(parentNode);
    Array.from(parentNode.querySelectorAll("code[href]")).forEach(loadSource);
  }

  function loadSource(code) {
    const filename = code.getAttribute('href');
    const strip = code.getAttribute('data-strip');
    fetch(filename)
      .then(response => {
        if (!response.ok) {
          throw new Error(`Failed to load ${filename}`);
        }
        return response.text();
      })
      .then(text => {
        code.textContent = strip === null ? text : cleanSource(text, strip);
      })
      .catch(err => {
        console.error(err);
        code.textContent = `Error loading file: ${filename}`;
      })
      .finally(() => {
        if (!code.closest('pre')) return;
        // 새 내용으로 다시 칠하도록 지난 칠하기 표시를 지운다
        delete code.dataset.highlighted;
        highlightBlock(code);
      });
  }

  // 받아 온 원문에서 strip 에 적은 낱말(빈칸으로 나눔)의 것을 걷는다:
  //   comment(블록 · 줄 주석), package(package 줄), import(import 줄), emptyline(빈 줄)
  // 그다음 첫 영문 · 숫자 · / 앞과 끝의 공백 · 줄바꿈을 걷는다.
  function cleanSource(text, strip) {
    const words = String(strip).split(/\s+/);
    if (words.includes("comment")) {
      text = text.replace(/\/\*[\s\S]*?\*\//g, "\n"); // 블록 주석
      text = text.replace(/\/\/.*/g, ""); // 줄 주석
    }
    if (words.includes("package")) {
      text = text.replace(/package.*/g, "");
    }
    if (words.includes("import")) {
      text = text.replace(/import.*/g, "");
    }
    if (words.includes("emptyline")) {
      // 공백만 있는 줄까지 빈 줄이 없어질 때까지 줄바꿈 둘을 하나로 줄인다
      let before;
      do {
        before = text;
        text = text.replace(/\n[ \r\t]*\n/g, "\n");
      } while (text !== before);
    }
    const first = text.search(/[a-zA-Z0-9\/]/);
    if (first > 0) {
      text = text.substring(first);
    }
    return text.replace(/[\n\r\t ]+$/, "");
  }

  function runHighlight(parentNode) {
    if (typeof hljs === 'undefined') return;
    parentNode.querySelectorAll('pre code').forEach(code => {
      // 파일을 받을 블록은 loadSource 가 채운 뒤에 칠한다
      if (code.hasAttribute('href')) return;
      highlightBlock(code);
    });
  }

  function highlightBlock(code) {
    if (typeof hljs === 'undefined') return;
    if (code.closest('.shell')) return;
    // 빈 블록은 건너뛴다: 줄 번호 플러그인(2.8.0)은 빈 코드에서 setTimeout 안에서 오류를 내므로 아래 try 로도 잡히지 않는다
    if (code.textContent.trim() === '') return;

    // Apply syntax highlighting
    if (typeof hljs.highlightElement === 'function') {
      hljs.highlightElement(code);
    } else if (typeof hljs.highlightBlock === 'function') {
      hljs.highlightBlock(code);
    }

    // Apply line numbers (including single line)
    if (typeof hljs.lineNumbersBlock === 'function') {
      if (!code.querySelector('.hljs-ln')) {
        try {
          hljs.lineNumbersBlock(code, { singleLine: true });
        } catch (e) {
          // Ignore
        }
      }
    }
  }

  function toggleContent(header) {
    const container = header.parentNode;
    const content = container.querySelector(".content");
    if (content) {
      if (content.style.display === "none" || content.style.display === "") {
        content.style.display = "block"; // 내용을 펼침
      } else {
        content.style.display = "none"; // 내용을 접음
      }
    }
  }

  // 하위 호환성을 위해 window.toggleContent 등록
  window.toggleContent = toggleContent;

  return {
    init: init,
    runHighlight: runHighlight,
    cleanSource: cleanSource,
    toggleContent: toggleContent
  };
})();
