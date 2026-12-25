/**
 * @file modules/script.js
 * @version 20261225v18
 * @description 통합 진입점(Bootstrapper). 캐시 버스팅 버전(window.SiteVersion)을 정의하고,
 *   서브페이지 직접 접속을 SPA 해시 경로로 리다이렉트한 뒤 코어/UI/기능 모듈을 순서대로 로드·초기화한다.
 */

window.SiteAppVersion = "v2.0.0";
window.SiteVersion = "20261225v18";
// 전체 설정의 저장 키. 끝의 판 번호는 저장 모양이 바뀌면 올린다. (modules/core/settings.js 가 같은 키를 쓴다)
window.SiteSettingsStorageKey = "iseohyun_settings_v1";
// 전체 설정의 「하이라이트」·「인터페이스」를 강제할 때 계산해 둔 토큰 값. (modules/core/settings.js 가 같은 키를 쓴다)
window.SiteAccentTokensKey = "iseohyun_accent_tokens_v1";
(function() {
  // 저장해 둔 테마와 글자 크기를 화면이 그려지기 전에 먼저 적용한다 (깜빡임 방지).
  // 값의 검증과 그 밖의 처리는 settings.js 가 로드된 뒤 다시 한다.
  try {
    const saved = JSON.parse(localStorage.getItem(window.SiteSettingsStorageKey) || "{}");
    let skin = saved.theme || "system";
    if (skin === "system") {
      skin = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    if (["dark", "gray", "navy", "contrast", "brown", "gold", "purple", "ivory", "pink", "custom"].includes(skin)) {
      document.documentElement.setAttribute("data-skin", skin);
    }
    // 하이라이트·인터페이스: 테마 뒤에 덮어쓴다 (선택 면과 켜진 메뉴 글자만 허용)
    const accent = JSON.parse(localStorage.getItem(window.SiteAccentTokensKey) || "null");
    if (accent) {
      ["--active", "--sidebar-active-color"].forEach(name => {
        if (/^#[0-9A-F]{6}$/i.test(accent[name])) document.documentElement.style.setProperty(name, accent[name]);
      });
    }
    const parsedScale = parseFloat(saved.fontScale);
    if (!Number.isNaN(parsedScale) && parsedScale >= 0.7 && parsedScale <= 1.6) {
      document.documentElement.style.setProperty("--font-scale", String(parsedScale));
    }
    if (["gothic", "serif"].includes(saved.fontFamily)) document.documentElement.setAttribute("data-font", saved.fontFamily);
    if (saved.railSide === "right") document.documentElement.setAttribute("data-rail-side", "right");
    const savedPanelW = parseInt(localStorage.getItem("iseohyun_panel_w_v1") || "", 10);
    if (savedPanelW >= 180 && savedPanelW <= 560) document.documentElement.style.setProperty("--panel-w", `${savedPanelW}px`);
    const savedTocW = parseInt(localStorage.getItem("iseohyun_toc_w_v1") || "", 10);
    if (savedTocW >= 180 && savedTocW <= 560) document.documentElement.style.setProperty("--toc-w", `${savedTocW}px`);
  } catch (err) {
    console.warn("[Bootstrapper] 저장된 설정을 읽지 못했습니다:", err);
  }
})();

(function() {
  const styleLink = document.querySelector('link[rel="stylesheet"][href^="/style.css"]');
  if (styleLink) {
    styleLink.href = "/style.css?v=" + window.SiteVersion;
  } else {
    const newStyleLink = document.createElement("link");
    newStyleLink.rel = "stylesheet";
    newStyleLink.href = "/style.css?v=" + window.SiteVersion;
    document.head.insertBefore(newStyleLink, document.head.firstChild);
  }
})();

(function() {
  // SPA 리다이렉트 처리: index.html이 아닌 개별 서브페이지로 직접 접속 시 홈(SPA 숙주)의 해시 경로로 강제 전환시킵니다.
  const path = window.location.pathname;
  if (path !== "/" && path !== "/index.html" && !path.endsWith("/index.html") && path.endsWith(".html")) {
    window.location.replace("/#" + path + window.location.search + window.location.hash);
    return;
  }

  const scripts = [
    '/modules/core/diagnostics.js',
    '/modules/core/site-config.js',
    '/modules/core/auth.js',
    '/modules/core/color-math.js',
    '/modules/features/palette.js',
    '/modules/core/settings.js',
    '/modules/core/dark-contrast.js',
    '/modules/core/keybind-manager.js',
    '/modules/core/icons.js',
    '/modules/core/header.js',
    '/modules/core/hierarchy.js',
    '/modules/core/search.js',
    '/modules/features/contact-push.js',
    '/modules/features/contact-chat.js',
    '/modules/features/contact-window.js',
    '/modules/features/contact.js',
    '/modules/ui/markdown.js',
    '/modules/core/navigation.js',
    '/modules/core/toc.js',
    '/modules/core/document.js',
    '/modules/ui/clipboard.js',
    '/modules/ui/quiz.js',
    '/modules/ui/code-loader.js',
    '/modules/features/site-history.js',
    '/sh-standard/byos/client/byos.js',
    '/modules/features/map-sample-plans.js',
    '/modules/features/map-transit.js',
    '/modules/features/map-demo.js',
    '/sh-standard/webapp-common-gui/cg-update.js',
    '/modules/features/update-check.js'
  ];

  let settledCount = 0;
  let initStarted = false;

  function onScriptSettled() {
    settledCount++;
    if (settledCount === scripts.length && !initStarted) {
      initStarted = true;
      // 모든 모듈 스크립트 로드(성공 또는 실패) 완료 시 초기화 실행
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initApp, { once: true });
      } else {
        initApp();
      }
    }
  }

  function initApp() {
    // 순차적으로 모듈 초기화 수행 (개별 모듈 오류가 전체 초기화를 막지 않도록 격리)
    const modules = window.SiteModules;
    if (!modules) return;
    [
      'KeybindManager',
      'Navigation',
      'TOC',
      'Document',
      'CodeLoader',
      'Clipboard',
      'Quiz',
      'UpdateCheck'
    ].forEach((name) => {
      const mod = modules[name];
      if (!mod || typeof mod.init !== 'function') return;
      try {
        mod.init();
      } catch (err) {
        console.error(`[Bootstrapper] Failed to init module: ${name}`, err);
      }
    });
  }

  // 각 모듈 동적 로드
  scripts.forEach(src => {
    const s = document.createElement('script');
    s.src = src + "?v=" + window.SiteVersion;
    s.async = false; // 브라우저 스크립트 실행 순서 보장
    s.onload = onScriptSettled;
    s.onerror = (err) => {
      console.error(`[Bootstrapper] Failed to load script: ${src}`, err);
      onScriptSettled();
    };
    document.head.appendChild(s);
  });
})();