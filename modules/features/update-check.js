/**
 * @file modules/features/update-check.js
 * @module SiteModules.UpdateCheck
 * @description 새 판 자동·수동 동기화 래퍼. Common GUI 공유 코어(window.CgUpdate)를 사용해
 *   서버의 /modules/script.js 에서 SiteVersion(YYYYMMDDvN)을 단조 증가 비교(newer)하고,
 *   입력·편집 중이 아닌 유휴 시점에는 자동 새로고침(sessionStorage 1회 무한 리로드 가드 포함)을,
 *   작업 중 보류되거나 가드에 걸린 경우에는 화면 아래 「새 판이 나왔어요 · 새로 고침」 띠를 띄운다.
 * @requires window.CgUpdate
 * @exports init, checkManual, flushPending
 */

window.SiteModules = window.SiteModules || {};

window.SiteModules.UpdateCheck = (function () {
  const VERSION_PATTERN = /window\.SiteVersion\s*=\s*["']([^"']+)["']/;

  let checker = null;
  let band = null;

  function toast(msg) {
    const header = window.SiteModules && window.SiteModules.Header;
    if (header && typeof header.toast === "function") header.toast(msg);
  }

  function isIdle() {
    if (document.visibilityState !== "visible") return false;
    const active = document.activeElement;
    if (active && (active.matches("input, textarea, select") || active.isContentEditable)) return false;
    if (document.querySelector(
      "dialog[open], .cal-modal-overlay.active, .cg-bs-backdrop, .cg-modal-backdrop, .cg-dialog-backdrop, .contact-window.open, .contact-window.is-open"
    )) return false;
    return true;
  }

  function showBand(version, onReload) {
    if (band) return;
    band = document.createElement("div");
    band.className = "update-band";
    band.setAttribute("role", "status");
    band.innerHTML = `<span>새 판이 나왔어요</span><button type="button" class="update-band-btn">새로 고침</button>`;
    band.title = `지금 ${window.SiteVersion} → 새 판 ${version}`;
    band.querySelector("button").addEventListener("click", () => {
      if (typeof onReload === "function") onReload();
      else window.location.reload();
    });
    document.body.appendChild(band);
  }

  function ensureChecker() {
    if (checker) return checker;
    if (!window.CgUpdate || typeof window.CgUpdate.createUpdateChecker !== "function") {
      console.warn("[UpdateCheck] window.CgUpdate 를 찾지 못해 업데이트 확인을 건너뜁니다.");
      return null;
    }
    checker = window.CgUpdate.createUpdateChecker({
      appId: "iseohyun-html",
      localVersion: window.SiteVersion,
      url: "/modules/script.js",
      extractVersion: (text) => {
        const m = VERSION_PATTERN.exec(text);
        return m ? m[1] : null;
      },
      isIdle,
      onToast: toast,
      onFallbackBanner: (remoteVer, reloadFn) => showBand(remoteVer, reloadFn),
      cooldownMs: 60 * 1000,
      intervalMs: 30 * 60 * 1000
    });
    return checker;
  }

  /** 정보 서랍의 버전 표시를 눌렀을 때 최신 버전을 수동으로 확인한다. */
  async function checkManual() {
    const c = ensureChecker();
    if (!c) {
      toast("버전을 확인하지 못했습니다");
      return { status: "error", serverVersion: "" };
    }
    const res = await c.checkManual();
    return { status: res.status, serverVersion: res.remote || "" };
  }

  async function flushPending() {
    const c = ensureChecker();
    if (!c) return false;
    return c.flushPending();
  }

  function init() {
    const c = ensureChecker();
    if (!c) return;
    c.start();
    // 작업 중 보류된 업데이트가 있으면 화면 전환(유휴 전환) 시 적용하고, 계속 작업 중이면 띠로 안내한다
    window.addEventListener("hashchange", () => {
      void c.flushPending();
    });
    document.addEventListener("focusout", () => {
      if (c.getPending() && isIdle()) void c.flushPending();
    });
  }

  return { init, checkManual, flushPending };
})();
