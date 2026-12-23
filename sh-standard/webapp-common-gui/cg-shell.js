/* Common GUI 공유 뼈대 코어 · v0.7.1
   테마 12종 · 사용자 테마 대비 계산 · 지도 바다색 · 패널 리사이저 · 모바일 가장자리 스와이프 · 토스트 · 설정 UI 조각.
   어느 앱에서나 이 파일을 그대로 가져다 쓰고 고치지 않는다(tokens.css · shell.css · theme-icon.css와 함께 사용).
   표준이 바뀌면 node sync-app.mjs <앱 폴더> --apply 로 한 번에 갱신한다. */
window.CgShell = (function () {
  const THEMES = [
    ["light", "밝게"], ["dark", "어둡게"], ["gray", "스톤"], ["navy", "네이비"], ["contrast", "고대비"],
    ["brown", "브라운"], ["gold", "골드"], ["purple", "퍼플"], ["ivory", "아이보리"], ["pink", "핑크"],
    ["custom", "사용자"], ["system", "시스템"]
  ];
  const DEFAULT_CUSTOM_THEME = { bg: "#edf5f2", fg: "#14302a", accent: "#0d7a6b" };
  const DEFAULT_CUSTOM_SEA = { light: "#add2ec", dark: "#2d536e" };
  const MAP_SEA_PRESETS = {
    sky: null,
    blue: { light: "#9cc4e8", dark: "#224873" },
    teal: { light: "#95cfd0", dark: "#1d4f52" },
    gray: { light: "#b8c4cc", dark: "#35414a" }
  };
  const SEA_OPTS = [
    ["sky", "하늘", "var(--map-sea-theme, #add2ec)"],
    ["blue", "파랑", "#6fa8dc"],
    ["teal", "청록", "#5fb6b8"],
    ["gray", "회색", "#9aa8b2"],
    ["custom", "직접", "conic-gradient(#6fa8dc,#5fb6b8,#9aa8b2,#6fa8dc)"]
  ];
  const FONTS = {
    base: "",
    default: "",
    system: "system-ui, -apple-system, 'Malgun Gothic', '맑은 고딕', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif",
    gothic: "system-ui, -apple-system, 'Malgun Gothic', '맑은 고딕', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif",
    serif: "'Noto Serif KR', 'Nanum Myeongjo', 'Batang', '바탕', 'Yu Mincho', serif"
  };
  const ACCENTS = { base: "", blue: "#2456a6", orange: "#c4621a", purple: "#6b3fa0", red: "#b3261e" };
  const CUSTOM_VARS = ["--bg", "--surface", "--sunken", "--line", "--fg", "--muted", "--active", "--paper", "--accent-theme", "--map-alert", "--link"];

  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ESC[c]);
  const own = (o, k) => typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : "";
  const themeNameOf = id => (THEMES.find(([v]) => v === id) || ["", id])[1];

  function parseHex(h) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(h || "").trim());
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function hexLum(h) {
    const rgb = parseHex(h); if (!rgb) return 1;
    const [r, g, b] = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const isDarkHex = h => hexLum(h) < 0.32;
  function contrastRatio(a, b) {
    const la = hexLum(a), lb = hexLum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }
  function mixHex(a, b, t) {
    const ca = parseHex(a) || [255, 255, 255], cb = parseHex(b) || [0, 0, 0];
    const c = ca.map((v, i) => Math.round(v * (1 - t) + cb[i] * t));
    return "#" + c.map(v => v.toString(16).padStart(2, "0")).join("");
  }
  function isDarkTheme(s) {
    const th = (s && s.theme) || "system";
    if (th === "dark" || th === "navy" || th === "contrast") return true;
    if (th === "custom") return isDarkHex((s.customTheme && s.customTheme.bg) || DEFAULT_CUSTOM_THEME.bg);
    if (th === "system") return matchMedia("(prefers-color-scheme: dark)").matches;
    return false;
  }
  function applyCustomTheme(root, ct) {
    const c = Object.assign({}, DEFAULT_CUSTOM_THEME, ct || {});
    const dark = isDarkHex(c.bg);
    const surface = dark ? mixHex(c.bg, "#ffffff", 0.06) : mixHex(c.bg, "#ffffff", 0.55);
    const sunken = dark ? mixHex(c.bg, "#000000", 0.22) : mixHex(c.bg, c.fg, 0.06);
    const line = mixHex(c.bg, c.fg, dark ? 0.2 : 0.16);
    const muted = mixHex(c.fg, c.bg, 0.36);
    const active = mixHex(c.bg, c.fg, dark ? 0.14 : 0.09);
    root.style.setProperty("--bg", c.bg);
    root.style.setProperty("--surface", surface);
    root.style.setProperty("--sunken", sunken);
    root.style.setProperty("--line", line);
    root.style.setProperty("--fg", c.fg);
    root.style.setProperty("--muted", muted);
    root.style.setProperty("--active", active);
    root.style.setProperty("--paper", surface);
    root.style.setProperty("--accent-theme", c.accent);
    root.style.setProperty("--map-alert", "#d32f2f");
    root.style.setProperty("--link", c.accent);
  }
  function syncThemeColor() {
    const c = getComputedStyle(document.documentElement).getPropertyValue("--sunken").trim();
    if (!c) return;
    const metas = document.querySelectorAll('meta[name="theme-color"]');
    if (!metas.length) return;
    metas.forEach((m, i) => { if (i) m.remove(); });
    metas[0].removeAttribute("media"); metas[0].setAttribute("content", c);
  }
  function applyThemeAndVars(s, opts) {
    opts = opts || {};
    const root = document.documentElement;
    if (s.theme && s.theme !== "system") root.setAttribute("data-skin", s.theme); else root.removeAttribute("data-skin");
    if (s.theme === "custom") applyCustomTheme(root, s.customTheme);
    else CUSTOM_VARS.forEach(v => root.style.removeProperty(v));
    root.style.setProperty("--font-scale", s.fontScale || 1);
    const f = own(FONTS, s.font);
    if (f) root.style.setProperty("--font-body", f); else root.style.removeProperty("--font-body");
    const a = own(ACCENTS, s.accent);
    if (a) { root.style.setProperty("--accent", a); root.style.setProperty("--on-accent", isDarkHex(a) ? "#ffffff" : "#141615"); }
    else {
      root.style.removeProperty("--accent");
      if (s.theme === "custom") {
        const ca = (s.customTheme && s.customTheme.accent) || DEFAULT_CUSTOM_THEME.accent;
        root.style.setProperty("--on-accent", isDarkHex(ca) ? "#ffffff" : "#141615");
      } else root.style.removeProperty("--on-accent");
    }
    const sh = document.querySelector(".cg-shell");
    if (sh) sh.dataset.side = (s.railSide || opts.defaultSide || "left") === "right" ? "right" : "left";
    const seaMode = s.mapSea || "sky", dark = isDarkTheme(s);
    if (seaMode === "custom") {
      const cs = Object.assign({}, DEFAULT_CUSTOM_SEA, s.customSea || {});
      root.style.setProperty("--map-sea", dark ? cs.dark : cs.light);
    } else if (MAP_SEA_PRESETS[seaMode]) {
      root.style.setProperty("--map-sea", dark ? MAP_SEA_PRESETS[seaMode].dark : MAP_SEA_PRESETS[seaMode].light);
    } else {
      root.style.removeProperty("--map-sea");
    }
    syncThemeColor();
  }

  /* 표준 테마 12종 피커 HTML (theme-icon.css 규격) */
  function renderThemePicker(s) {
    const cur = (s && s.theme) || "system";
    const ct = Object.assign({}, DEFAULT_CUSTOM_THEME, (s && s.customTheme) || {});
    const cRing = isDarkHex(ct.bg) ? "#141615" : "#ffffff";
    return `<div class="set-sec">테마</div>
      <div class="theme-grid">${THEMES.map(([v, l]) => {
        const st = v === "custom" ? ` style="--theme-ring:${esc(cRing)};--theme-core:${esc(ct.accent)}"` : "";
        return `<button type="button" data-theme="${v}" class="theme-choice" aria-pressed="${cur === v}" title="${esc(l)}">
          <span class="theme-icon" data-theme-icon="${v}"${st} aria-hidden="true"></span><span class="theme-name">${esc(l)}</span></button>`;
      }).join("")}</div>`;
  }
  /* 사용자 테마 3색 편집 + 대비 경고 HTML */
  function renderCustomThemeBox(s) {
    if (((s && s.theme) || "system") !== "custom") return "";
    const ct = Object.assign({}, DEFAULT_CUSTOM_THEME, (s && s.customTheme) || {});
    const crText = contrastRatio(ct.bg, ct.fg), crAcc = contrastRatio(ct.bg, ct.accent);
    const low = crText < 4.5 || crAcc < 3;
    return `<div class="custom-theme-box">
      <div class="ct-pickers">
        <label><span>바탕</span><input type="color" data-ct="bg" value="${esc(ct.bg)}"></label>
        <label><span>글자</span><input type="color" data-ct="fg" value="${esc(ct.fg)}"></label>
        <label><span>강조</span><input type="color" data-ct="accent" value="${esc(ct.accent)}"></label>
      </div>
      ${low ? `<div class="ct-warn">대비가 낮습니다 (글자 ${crText.toFixed(1)}:1 · 강조 ${crAcc.toFixed(1)}:1) <button type="button" class="btn sm" data-ct-fix>대비 맞추기</button></div>`
        : `<div class="muted" style="font-size:12px">대비 양호 (글자 ${crText.toFixed(1)}:1 · 강조 ${crAcc.toFixed(1)}:1)</div>`}
    </div>`;
  }
  /* 지도 바다색 스와치 + 240×80 SVG 미리보기 HTML */
  function renderSeaPicker(s) {
    const sea = (s && s.mapSea) || "sky";
    const cs = Object.assign({}, DEFAULT_CUSTOM_SEA, (s && s.customSea) || {});
    return `<div class="set-sec">바다색 <small class="muted">거리 지도의 바다는 바뀌지 않습니다</small></div>
      <div class="sea-swatches">${SEA_OPTS.map(([v, l, c]) => `<button type="button" data-mapsea="${v}" class="sea-btn ${sea === v ? "on" : ""}" aria-pressed="${sea === v}" title="${l}">
        <span class="sea-dot" style="background:${c}"></span><span class="sea-l">${l}</span></button>`).join("")}</div>
      ${sea === "custom" ? `<div class="ct-pickers" style="margin:6px 0">
        <label><span>밝은 테마</span><input type="color" data-csea="light" value="${esc(cs.light)}"></label>
        <label><span>어두운 테마</span><input type="color" data-csea="dark" value="${esc(cs.dark)}"></label>
      </div>` : ""}
      <svg class="sea-preview" viewBox="0 0 240 80" width="240" height="80" aria-label="지도 바다 미리보기">
        <rect width="240" height="80" rx="8" fill="var(--map-sea, var(--map-sea-theme, #add2ec))"/>
        <path d="M0,18 L68,14 L92,34 L82,60 L44,72 L0,64 Z" fill="var(--sunken)" stroke="var(--map-edge, var(--surface))" stroke-width="1.2"/>
        <path d="M148,12 L212,20 L228,48 L194,68 L142,56 L132,30 Z" fill="color-mix(in srgb, var(--sunken) 78%, var(--accent) 22%)" stroke="var(--map-edge, var(--surface))" stroke-width="1.2"/>
        <ellipse cx="116" cy="54" rx="10" ry="6" fill="var(--sunken)" stroke="var(--map-edge, var(--surface))" stroke-width="1.2"/>
        <path d="M52,44 Q116,24 176,40" fill="none" stroke="var(--surface)" stroke-width="5.5" stroke-linecap="round"/>
        <path d="M52,44 Q116,24 176,40" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="116" cy="34" r="4.5" fill="var(--alert)" stroke="var(--surface)" stroke-width="1.8"/>
      </svg>`;
  }

  /* 패널 드래그 리사이저(.cg-resizer) · 레일별 폭/고정(덮기 기본 · 고정 시 밀어내기) 바인딩 */
  function readJsonMap(key) {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || "{}");
      return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    } catch (e) { return {}; }
  }
  function writeJsonMap(key, map) {
    try { localStorage.setItem(key, JSON.stringify(map)); } catch (e) { /* 무시 */ }
  }

  function bindPanelResize(shellEl, opts) {
    opts = opts || {};
    const resizer = shellEl && shellEl.querySelector(".cg-resizer");
    const pinBtn = shellEl && shellEl.querySelector(".cg-panel-pin");
    const wKey = opts.storageKey || "cg_panel_widths_v1";
    const legacyWKey = opts.legacyWidthKey || "cg_panel_w_v1";
    const pKey = opts.pinStorageKey || "cg_panel_pins_v1";
    const getKey = typeof opts.getPanelKey === "function"
      ? opts.getPanelKey
      : () => {
        const active = shellEl && shellEl.querySelector('.cg-rail-btn[aria-pressed="true"]');
        return (active && (active.dataset.panel || active.id)) || "default";
      };

    function syncPanelPrefs(panelKey) {
      if (!shellEl) return;
      const k = panelKey || getKey();
      const widths = readJsonMap(wKey);
      let savedW = parseInt(widths[k], 10);
      if (!(savedW >= 180 && savedW <= 560)) {
        const leg = parseInt(localStorage.getItem(legacyWKey) || "", 10);
        if (leg >= 180 && leg <= 560) savedW = leg;
      }
      if (savedW >= 180 && savedW <= 560) shellEl.style.setProperty("--panel-w", savedW + "px");
      else shellEl.style.removeProperty("--panel-w");

      const pins = readJsonMap(pKey);
      const pinned = Boolean(pins[k]); // 기본값: false(고정해제 = 본문 덮기)
      if (pinned) shellEl.dataset.panelPin = "true";
      else delete shellEl.dataset.panelPin;
      if (pinBtn) {
        pinBtn.setAttribute("aria-pressed", String(pinned));
        pinBtn.title = pinned ? "서랍 고정 해제 (본문 덮기)" : "서랍 고정 (본문 밀어내기)";
        pinBtn.setAttribute("aria-label", pinBtn.title);
      }
    }

    syncPanelPrefs();

    if (pinBtn) {
      pinBtn.addEventListener("click", () => {
        const k = getKey();
        const pins = readJsonMap(pKey);
        pins[k] = !pins[k];
        writeJsonMap(pKey, pins);
        syncPanelPrefs(k);
        if (typeof opts.onPinChange === "function") opts.onPinChange(k, Boolean(pins[k]));
        window.dispatchEvent(new Event("resize"));
      });
    }

    if (!resizer) return { syncPanelPrefs };
    let drag = null;
    resizer.addEventListener("pointerdown", e => {
      const panel = shellEl.querySelector(".cg-panel"); if (!panel) return;
      drag = { x0: e.clientX, w0: panel.getBoundingClientRect().width, right: shellEl.dataset.side === "right" };
      resizer.classList.add("is-dragging");
      resizer.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    resizer.addEventListener("pointermove", e => {
      if (!drag) return;
      const dx = e.clientX - drag.x0;
      const w = Math.max(180, Math.min(560, Math.round(drag.w0 + (drag.right ? -dx : dx))));
      shellEl.style.setProperty("--panel-w", w + "px");
    });
    const end = () => {
      if (!drag) return;
      drag = null;
      resizer.classList.remove("is-dragging");
      const w = parseInt(getComputedStyle(shellEl).getPropertyValue("--panel-w"), 10);
      if (w >= 180 && w <= 560) {
        const k = getKey();
        const widths = readJsonMap(wKey);
        widths[k] = w;
        writeJsonMap(wKey, widths);
      }
      window.dispatchEvent(new Event("resize"));
    };
    resizer.addEventListener("pointerup", end);
    resizer.addEventListener("pointercancel", end);
    resizer.addEventListener("dblclick", () => {
      const k = getKey();
      const widths = readJsonMap(wKey);
      delete widths[k];
      writeJsonMap(wKey, widths);
      shellEl.style.removeProperty("--panel-w");
      if (opts.onToast) opts.onToast("패널 너비를 기본값으로 되돌렸습니다");
      window.dispatchEvent(new Event("resize"));
    });
    return { syncPanelPrefs };
  }

  /* 모바일 좌·우 가장자리 스와이프로 서랍 열기/닫기 */
  function bindEdgeSwipe(shellEl, opts) {
    opts = opts || {};
    const isMobile = opts.isMobile || (() => document.documentElement.clientWidth <= 600);
    let sw = null;
    document.addEventListener("touchstart", e => {
      if (!isMobile() || e.touches.length !== 1) return;
      const t = e.touches[0], right = shellEl.dataset.side === "right", open = shellEl.dataset.drawer === "open";
      const vw = document.documentElement.clientWidth;
      const atEdge = right ? (vw - t.clientX <= 24) : (t.clientX <= 24);
      if (!open && !atEdge) return;
      sw = { x0: t.clientX, y0: t.clientY, open, right };
    }, { passive: true });
    document.addEventListener("touchend", e => {
      if (!sw) return;
      const t = e.changedTouches[0], dx = t.clientX - sw.x0, dy = Math.abs(t.clientY - sw.y0);
      const { open, right } = sw; sw = null;
      if (Math.abs(dx) < 48 || dy > Math.abs(dx) * 0.8) return;
      const inward = right ? dx < 0 : dx > 0;
      if (!open && inward) shellEl.dataset.drawer = "open";
      else if (open && !inward) shellEl.removeAttribute("data-drawer");
    }, { passive: true });
  }

  /* 표준 토스트 (.cg-toast, 헤더 오른쪽 아래 6px, 기본 1.6초) */
  let toastTimer = null;
  function showToast(shellEl, msg, opts) {
    opts = opts || {};
    clearTimeout(toastTimer);
    const ct = shellEl && shellEl.querySelector(".cg-toast");
    if (!ct) return false;
    ct.textContent = msg;
    ct.setAttribute("data-show", "");
    toastTimer = setTimeout(() => ct.removeAttribute("data-show"), opts.ms || 1600);
    return true;
  }

  return {
    THEMES, DEFAULT_CUSTOM_THEME, DEFAULT_CUSTOM_SEA, MAP_SEA_PRESETS, SEA_OPTS, FONTS, ACCENTS,
    themeNameOf, parseHex, hexLum, isDarkHex, contrastRatio, mixHex, isDarkTheme,
    applyThemeAndVars, syncThemeColor, renderThemePicker, renderCustomThemeBox, renderSeaPicker,
    bindPanelResize, bindEdgeSwipe, showToast
  };
})();
