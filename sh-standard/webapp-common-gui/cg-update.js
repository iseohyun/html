/* Common GUI 최신 버전 자동·수동 동기화 코어 · v0.8.0 · rules/screen.md
   - YYYYMMDDvN 단조 증가 비교(newer)로 구판 캐시 무한 리로드 방지
   - 유휴(isIdle) 시점 자동 적용 + 작업 중 보류 후 flushPending() 반영
   - sessionStorage 1회 무한 리로드 가드 + 폴백 배너
   - 도움말/정보 버전 영역 클릭 시 수동 즉시 확인(checkManual) + SW/캐시 정리 */
window.CgUpdate = (function () {
  function parseBuildTag(v) {
    const m = /^(\d{8})v(\d+)$/i.exec(String(v || "").trim());
    return m ? [Number(m[1]), Number(m[2])] : null;
  }

  /** remote가 local보다 엄격히 새 빌드일 때만 true (단조 증가 비교) */
  function newer(remote, local) {
    if (!remote || !local || remote === local) return false;
    const r = parseBuildTag(remote);
    const l = parseBuildTag(local);
    if (r && l) return r[0] !== l[0] ? r[0] > l[0] : r[1] > l[1];
    return remote !== local;
  }

  async function purgeShellCaches() {
    try {
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.update().catch(() => {})));
      }
    } catch (e) {}
    try {
      if (typeof caches !== "undefined") {
        const keys = await caches.keys();
        // 오프라인 지도/교통/트랙 영구 데이터 캐시는 보존하고 앱 셸 캐시만 정리
        await Promise.all(keys
          .filter(k => !/^(geo|transit|trail|tiles?)-v\d+/i.test(k))
          .map(k => caches.delete(k).catch(() => {})));
      }
    } catch (e) {}
  }

  function createUpdateChecker(opts) {
    opts = opts || {};
    const appId = opts.appId || "app";
    const localVersion = String(opts.localVersion || window.SiteVersion || window.CACHE_BUST || "").trim();
    const fetchUrl = opts.url || "./index.html";
    const extractVersion = typeof opts.extractVersion === "function"
      ? opts.extractVersion
      : text => {
        const m = text.match(/(?:window\.(?:SiteVersion|CACHE_BUST)\s*=\s*["']([^"']+)["']|[?&]v=(\d{8}v\d+))/);
        return m ? (m[1] || m[2]) : null;
      };
    const isIdle = typeof opts.isIdle === "function" ? opts.isIdle : () => true;
    const onToast = typeof opts.onToast === "function" ? opts.onToast : () => {};
    const onFallbackBanner = typeof opts.onFallbackBanner === "function" ? opts.onFallbackBanner : null;
    const cooldownMs = opts.cooldownMs || 60000;
    const intervalMs = opts.intervalMs || 30 * 60 * 1000;
    const guardKey = `cg_upd_reloaded_${appId}`;

    let lastCheck = 0;
    let pendingRemote = null;
    let applying = false;
    let timer = null;

    async function applyReload(remoteVer) {
      if (applying) return;
      applying = true;
      try { sessionStorage.setItem(guardKey, remoteVer); } catch (e) {}
      await purgeShellCaches();
      try { await fetch(location.pathname || "./", { cache: "reload" }); } catch (e) {}
      location.reload();
    }

    async function fetchRemoteVersion() {
      const sep = fetchUrl.includes("?") ? "&" : "?";
      const res = await fetch(`${fetchUrl}${sep}_upd=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) return null;
      const text = await res.text();
      return extractVersion(text);
    }

    async function check(manual) {
      if (!localVersion) return { status: "skip" };
      const now = Date.now();
      if (!manual && now - lastCheck < cooldownMs) return { status: "cooldown" };
      lastCheck = now;
      if (manual) onToast("최신 버전을 확인하는 중...");
      try {
        const remote = await fetchRemoteVersion();
        if (!remote || !newer(remote, localVersion)) {
          pendingRemote = null;
          if (manual) onToast("이미 최신 버전입니다");
          return { status: "latest", local: localVersion, remote };
        }
        pendingRemote = remote;
        if (manual) {
          onToast(`새 판(${remote})을 적용합니다...`);
          await applyReload(remote);
          return { status: "reloading", remote };
        }
        let alreadyTried = null;
        try { alreadyTried = sessionStorage.getItem(guardKey); } catch (e) {}
        if (alreadyTried === remote) {
          if (onFallbackBanner) onFallbackBanner(remote, () => applyReload(remote));
          return { status: "guarded", remote };
        }
        if (isIdle()) {
          await applyReload(remote);
          return { status: "reloading", remote };
        }
        return { status: "pending", remote };
      } catch (err) {
        if (manual) onToast("버전을 확인하지 못했습니다 — 연결을 확인하세요");
        return { status: "error", error: err };
      }
    }

    async function flushPending() {
      if (!pendingRemote || !isIdle()) return false;
      let alreadyTried = null;
      try { alreadyTried = sessionStorage.getItem(guardKey); } catch (e) {}
      if (alreadyTried === pendingRemote) {
        if (onFallbackBanner) onFallbackBanner(pendingRemote, () => applyReload(pendingRemote));
        return false;
      }
      await applyReload(pendingRemote);
      return true;
    }

    const onOnline = () => { void check(false); };
    const onVis = () => { if (document.visibilityState === "visible") void check(false); };

    function start() {
      stop();
      window.addEventListener("online", onOnline);
      document.addEventListener("visibilitychange", onVis);
      timer = setInterval(() => { void check(false); }, intervalMs);
      setTimeout(() => { void check(false); }, 4000);
    }

    function stop() {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVis);
      if (timer) { clearInterval(timer); timer = null; }
    }

    return {
      check: () => check(false),
      checkManual: () => check(true),
      flushPending,
      start,
      stop,
      getPending: () => pendingRemote
    };
  }

  return { parseBuildTag, newer, purgeShellCaches, createUpdateChecker };
})();
