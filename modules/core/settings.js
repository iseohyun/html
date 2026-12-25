/**
 * @file modules/core/settings.js
 * @module SiteModules.Settings
 * @description 어느 화면에서나 같은 "전체 설정"(1. 기본세팅: 테마 12종·글자 크기 3단계·글꼴 3종·레일 위치·강조색 / 2. 화면·기타)의 저장 · 적용과 전체 설정 페이지(settings.html) 그리기.
 *   - 값이 바뀔 때마다 localStorage 에 저장한다. 키 끝의 판 번호는 저장 모양이 바뀌면 올린다.
 *   - 읽을 때 항목마다 허용된 값인지 확인하고, 어긋난 항목만 기본값으로 둔다. 읽기/쓰기에 실패해도 기본값으로 동작한다.
 *   - 테마는 기본 12종(밝게·어둡게·스톤·네이비·고대비·브라운·골드·퍼플·아이보리·핑크·사용자·시스템)을 모두 지원한다.
 *   - 사용자 테마(custom)는 바탕·글자·강조 세 색에서 나머지 역할 색을 계산해 :root style 에 넣고, 바탕이 어두우면 data-tone="dark" 를 붙인다.
 *   - 「팔레트 색」은 테마가 정하지 않는 색(슬라이드 그림 · 도식 등)에 쓰는 5×3 색이다. modules/features/palette.js 가 맡는다.
 *   - 화면을 열 때의 첫 적용은 깜빡임을 줄이기 위해 modules/script.js 가 같은 키(와 계산해 둔 색 토큰)를 읽어 먼저 한다.
 * @requires SiteModules.ColorMath
 * @exports get, set, reset, apply, renderPage, createThemeButton, THEMES, FONT_SCALES, FONT_FAMILIES, RAIL_SIDES, ACCENT_CANDIDATES
 */

window.SiteModules = window.SiteModules || {};

window.SiteModules.Settings = (function () {
  const STORAGE_KEY = window.SiteSettingsStorageKey || "iseohyun_settings_v1";
  const ACCENT_TOKENS_KEY = window.SiteAccentTokensKey || "iseohyun_accent_tokens_v1";
  const Color = window.SiteModules.ColorMath;

  // WebApp Common GUI 기본 12개 테마 (체크리스트 필수)
  const THEMES = [
    { value: "light", label: "밝게" },
    { value: "dark", label: "어둡게" },
    { value: "gray", label: "스톤" },
    { value: "navy", label: "네이비" },
    { value: "contrast", label: "고대비" },
    { value: "brown", label: "브라운" },
    { value: "gold", label: "골드" },
    { value: "purple", label: "퍼플" },
    { value: "ivory", label: "아이보리" },
    { value: "pink", label: "핑크" },
    { value: "custom", label: "사용자" },
    { value: "system", label: "시스템" }
  ];
  const FONT_SCALE_MIN = 0.7;
  const FONT_SCALE_MAX = 1.6;
  const FONT_SCALE_STEP = 0.1;
  const FONT_SCALES = [
    { value: "0.9", label: "더 작게" },
    { value: "1", label: "기본크기" },
    { value: "1.1", label: "더 크게" }
  ];
  const FONT_FAMILIES = [
    { value: "default", label: "기본" },
    { value: "gothic", label: "고딕" },
    { value: "serif", label: "명조" }
  ];
  const RAIL_SIDES = [
    { value: "left", label: "왼쪽" },
    { value: "right", label: "오른쪽" }
  ];
  const MAP_SEAS = [
    { value: "theme", label: "하늘(기본)" },
    { value: "blue", label: "파랑" },
    { value: "teal", label: "청록" },
    { value: "gray", label: "회색" },
    { value: "custom", label: "직접" }
  ];
  const MAP_SEA_COLORS = {
    light: { blue: "#a3c0f0", teal: "#a3d9d6", gray: "#c3c8cc" },
    dark: { blue: "#2a4f8a", teal: "#24605f", gray: "#4a5054" }
  };
  const DEFAULT_CUSTOM_SEA = { light: "#add2ec", dark: "#2d536e" };
  const MAP_PREFETCH_OPTIONS = [
    { value: "wifi", label: "Wi-Fi에서만" },
    { value: "always", label: "항상" },
    { value: "never", label: "미리 받지 않음" }
  ];
  const MAP_LAYERS = [
    { value: "admin", label: "행정구역도" },
    { value: "satellite", label: "위성지도" }
  ];
  const MAP_ROAD_LEVELS = [
    { value: "0", label: "0", title: "도로 숨김" },
    { value: "1", label: "1", title: "도로 1단계" },
    { value: "2", label: "2", title: "도로 2단계" }
  ];
  const MAP_APPS = [
    { value: "naver", label: "네이버 지도", mark: "N" },
    { value: "kakao", label: "카카오맵", mark: "K" },
    { value: "google", label: "구글 지도", mark: "G" },
    { value: "apple", label: "애플 지도", mark: "A" }
  ];
  const MAP_LAYOUTS = [
    { value: "auto", label: "자동(기본)" },
    { value: "vertical", label: "세로보기" },
    { value: "split", label: "2단 보기" }
  ];
  const MAP_VERTICAL_ORDERS = [
    { value: "map-first", label: "지도 우선" },
    { value: "plan-first", label: "일정 우선" }
  ];
  const MAP_SPLIT_SIDES = [
    { value: "left", label: "왼쪽" },
    { value: "right", label: "오른쪽" }
  ];
  const ACCENT_CANDIDATES = [
    { value: "#E53935", label: "빨강" },
    { value: "#FB8C00", label: "주황" },
    { value: "#FDD835", label: "노랑" },
    { value: "#43A047", label: "초록" },
    { value: "#00897B", label: "청록" },
    { value: "#1E88E5", label: "파랑" },
    { value: "#3949AB", label: "남색" },
    { value: "#8E24AA", label: "보라" }
  ];
  const ACCENT_ROWS = [
    { key: "accent", label: "강조색", hint: "선택·호버 면" },
    { key: "ui", label: "인터페이스", hint: "켜진 메뉴 글자" }
  ];
  const DEFAULT_CUSTOM_THEME = { bg: "#EDF5F2", fg: "#14302A", accent: "#0D7A6B" };
  const CUSTOM_THEME_VARS = [
    "--bg", "--surface", "--sunken", "--line", "--fg", "--muted",
    "--active", "--tab-idle", "--scrim", "--day-sun", "--day-sat",
    "--alert", "--accent-theme", "--paper"
  ];
  const DEFAULTS = {
    theme: "system",
    fontScale: "1",
    fontFamily: "default",
    railSide: "left",
    autoHideHeader: "true",
    accent: "auto",
    ui: "auto",
    mapSea: "theme",
    customSea: Object.assign({}, DEFAULT_CUSTOM_SEA),
    mapPrefetch: "wifi",
    mapLayer: "admin",
    mapRoadLevel: "1",
    mapShowLegend: "auto",
    mapShowTitlebar: "true",
    mapFontScale: "1",
    mapApp: "naver",
    mapLayout: "auto",
    mapVerticalOrder: "map-first",
    mapSplitSide: "left",
    mapSplitWidth: "",
    mapSplitHeight: "",
    customTheme: Object.assign({}, DEFAULT_CUSTOM_THEME)
  };
  const OPTIONS = {
    theme: THEMES,
    fontScale: FONT_SCALES,
    fontFamily: FONT_FAMILIES,
    railSide: RAIL_SIDES,
    autoHideHeader: [{ value: "true", label: "켜짐" }, { value: "false", label: "꺼짐" }],
    mapSea: MAP_SEAS,
    mapPrefetch: MAP_PREFETCH_OPTIONS,
    mapLayer: MAP_LAYERS,
    mapRoadLevel: MAP_ROAD_LEVELS,
    mapShowLegend: [{ value: "auto" }, { value: "true" }, { value: "false" }],
    mapShowTitlebar: [{ value: "true" }, { value: "false" }],
    mapApp: MAP_APPS,
    mapLayout: MAP_LAYOUTS,
    mapVerticalOrder: MAP_VERTICAL_ORDERS,
    mapSplitSide: MAP_SPLIT_SIDES
  };

  let current = load();

  function normalizeCustomTheme(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    return {
      bg: Color.isHex(src.bg) ? src.bg.toUpperCase() : DEFAULT_CUSTOM_THEME.bg,
      fg: Color.isHex(src.fg) ? src.fg.toUpperCase() : DEFAULT_CUSTOM_THEME.fg,
      accent: Color.isHex(src.accent) ? src.accent.toUpperCase() : DEFAULT_CUSTOM_THEME.accent
    };
  }

  function normalizeFontScale(raw) {
    const n = parseFloat(raw);
    if (Number.isNaN(n)) return null;
    const clamped = Math.round(Math.max(FONT_SCALE_MIN, Math.min(FONT_SCALE_MAX, n)) * 100) / 100;
    return String(clamped);
  }

  function normalizeCustomSea(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    return {
      light: Color.isHex(src.light) ? src.light.toLowerCase() : DEFAULT_CUSTOM_SEA.light,
      dark: Color.isHex(src.dark) ? src.dark.toLowerCase() : DEFAULT_CUSTOM_SEA.dark
    };
  }

  function isAllowed(key, value) {
    if (key === "accent" || key === "ui") return value === "auto" || Color.isHex(value);
    if (key === "customTheme" || key === "customSea") return value && typeof value === "object";
    if (key === "fontScale" || key === "mapFontScale") {
      const n = parseFloat(value);
      return !Number.isNaN(n) && n >= FONT_SCALE_MIN && n <= FONT_SCALE_MAX;
    }
    if (key === "mapSplitWidth" || key === "mapSplitHeight") {
      if (value === "") return true;
      const n = parseInt(value, 10);
      return !Number.isNaN(n) && n >= 240 && n <= 1600;
    }
    return OPTIONS[key] && OPTIONS[key].some(option => option.value === value);
  }

  function load() {
    const settings = Object.assign({}, DEFAULTS, {
      customTheme: Object.assign({}, DEFAULT_CUSTOM_THEME),
      customSea: Object.assign({}, DEFAULT_CUSTOM_SEA)
    });
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      Object.keys(DEFAULTS).forEach(key => {
        if (key === "customTheme") settings.customTheme = normalizeCustomTheme(saved.customTheme);
        else if (key === "customSea") settings.customSea = normalizeCustomSea(saved.customSea);
        else if (key === "fontScale" || key === "mapFontScale") {
          const norm = normalizeFontScale(saved[key]);
          if (norm !== null) settings[key] = norm;
        } else if (isAllowed(key, saved[key])) settings[key] = saved[key];
      });
    } catch (err) {
      console.warn("[Settings] 설정을 읽지 못해 기본값을 씁니다:", err);
    }
    return settings;
  }

  const BYOS_SETTINGS_META_KEY = "iseohyun_settings_byos_meta_v1";
  const BYOS_SETTINGS_PATH = "settings/iseohyun-portal.settings.json";
  let byosSettingsSyncTimer = null;

  function readByosMeta() {
    try {
      const m = JSON.parse(localStorage.getItem(BYOS_SETTINGS_META_KEY) || "null");
      if (m && typeof m === "object") return m;
    } catch (_) {}
    return { settingsUpdatedAt: "", dirty: false, rev: 1 };
  }

  function writeByosMeta(meta) {
    try { localStorage.setItem(BYOS_SETTINGS_META_KEY, JSON.stringify(meta)); } catch (_) {}
  }

  function buildSettingsEnvelope(meta) {
    const nowIso = meta.settingsUpdatedAt || new Date().toISOString();
    const data = {
      settings: Object.assign({}, current),
      settingsUpdatedAt: nowIso
    };
    if (window.ShByos && typeof window.ShByos.createEnvelope === "function") {
      return window.ShByos.createEnvelope({
        kind: "settings",
        id: "iseohyun-portal",
        title: "iseohyun.com 사이트 설정",
        rev: meta.rev || 1,
        updatedBy: "iseohyun-portal",
        visibility: "private",
        data
      });
    }
    return {
      spec: "sh-byos/1.0",
      kind: "settings",
      id: "iseohyun-portal",
      meta: { title: "iseohyun.com 사이트 설정", rev: meta.rev || 1, updatedAt: nowIso, visibility: "private" },
      data
    };
  }

  function applyMergedSettings(rawSettings) {
    if (!rawSettings || typeof rawSettings !== "object") return false;
    let changed = false;
    Object.keys(DEFAULTS).forEach((key) => {
      if (!(key in rawSettings)) return;
      if (key === "customTheme") {
        const next = normalizeCustomTheme(rawSettings.customTheme);
        if (JSON.stringify(next) !== JSON.stringify(current.customTheme)) { current.customTheme = next; changed = true; }
      } else if (key === "customSea") {
        const next = normalizeCustomSea(rawSettings.customSea);
        if (JSON.stringify(next) !== JSON.stringify(current.customSea)) { current.customSea = next; changed = true; }
      } else if (key === "fontScale" || key === "mapFontScale") {
        const norm = normalizeFontScale(rawSettings[key]);
        if (norm !== null && norm !== current[key]) { current[key] = norm; changed = true; }
      } else if (isAllowed(key, rawSettings[key]) && rawSettings[key] !== current[key]) {
        current[key] = rawSettings[key];
        changed = true;
      }
    });
    if (changed) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(current)); } catch (_) {}
      apply();
    }
    return changed;
  }

  async function syncByosSettings(opts) {
    const interactive = Boolean(opts && opts.interactive);
    const Auth = window.SiteModules && window.SiteModules.Auth;
    const ShByos = window.ShByos;
    if (!ShByos) return { ok: false, reason: "no-byos" };

    let token = Auth && typeof Auth.getDriveAccessToken === "function" ? Auth.getDriveAccessToken() : null;
    if (!token && interactive && Auth && typeof Auth.getDriveAuthState === "function" && Auth.getDriveAuthState() === "need-auth") {
      try {
        token = await Auth.reauthDriveToken();
      } catch (err) {
        return { ok: false, reason: "auth-cancelled", error: err };
      }
    }
    if (!token || typeof ShByos.createGoogleDriveAdapter !== "function") {
      return { ok: false, reason: Auth && Auth.isSignedIn && Auth.isSignedIn() ? "need-auth" : "local-only" };
    }

    try {
      const adapter = ShByos.createGoogleDriveAdapter({ getAccessToken: () => token });
      const localMeta = readByosMeta();
      let remoteDoc = null;
      try {
        const loaded = await adapter.load(BYOS_SETTINGS_PATH);
        remoteDoc = loaded && loaded.doc ? loaded.doc : null;
      } catch (e) {
        if (e && (e.status === 401 || /401/.test(String(e.message || "")))) {
          if (Auth && typeof Auth.clearDriveToken === "function") Auth.clearDriveToken();
          return { ok: false, reason: "need-auth" };
        }
      }

      const remoteUpdatedAt = (remoteDoc && remoteDoc.data && remoteDoc.data.settingsUpdatedAt) ||
        (remoteDoc && remoteDoc.meta && remoteDoc.meta.updatedAt) || "";
      const localTs = localMeta.settingsUpdatedAt ? Date.parse(localMeta.settingsUpdatedAt) : 0;
      const remoteTs = remoteUpdatedAt ? Date.parse(remoteUpdatedAt) : 0;

      if (remoteDoc && remoteDoc.data && remoteDoc.data.settings && remoteTs > localTs) {
        const changed = applyMergedSettings(remoteDoc.data.settings);
        const mergedMeta = {
          settingsUpdatedAt: remoteUpdatedAt,
          dirty: false,
          rev: Math.max(localMeta.rev || 1, (remoteDoc.meta && remoteDoc.meta.rev) || 1)
        };
        writeByosMeta(mergedMeta);
        if (typeof ShByos.createLocalAdapter === "function") {
          ShByos.createLocalAdapter().save(BYOS_SETTINGS_PATH, remoteDoc).catch(() => {});
        }
        return { ok: true, direction: "pulled", changed };
      }

      if (localMeta.dirty || !remoteDoc) {
        const nextMeta = {
          settingsUpdatedAt: localMeta.settingsUpdatedAt || new Date().toISOString(),
          dirty: false,
          rev: Math.max((localMeta.rev || 1), ((remoteDoc && remoteDoc.meta && remoteDoc.meta.rev) || 0) + 1)
        };
        const env = buildSettingsEnvelope(nextMeta);
        await adapter.save(BYOS_SETTINGS_PATH, env);
        writeByosMeta(nextMeta);
        if (typeof ShByos.createLocalAdapter === "function") {
          ShByos.createLocalAdapter().save(BYOS_SETTINGS_PATH, env).catch(() => {});
        }
        return { ok: true, direction: "pushed" };
      }

      return { ok: true, direction: "up-to-date" };
    } catch (err) {
      return { ok: false, reason: "error", error: err };
    }
  }

  function scheduleByosSettingsPush() {
    if (byosSettingsSyncTimer) clearTimeout(byosSettingsSyncTimer);
    byosSettingsSyncTimer = setTimeout(() => {
      byosSettingsSyncTimer = null;
      void syncByosSettings({ interactive: false });
    }, 1200);
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } catch (err) {
      console.warn("[Settings] 설정을 저장하지 못했습니다:", err);
    }
    const prevMeta = readByosMeta();
    const nextMeta = {
      settingsUpdatedAt: new Date().toISOString(),
      dirty: true,
      rev: (prevMeta.rev || 0) + 1
    };
    writeByosMeta(nextMeta);
    if (window.ShByos && typeof window.ShByos.createLocalAdapter === "function") {
      window.ShByos.createLocalAdapter().save(BYOS_SETTINGS_PATH, buildSettingsEnvelope(nextMeta)).catch(() => {});
    }
    scheduleByosSettingsPush();
  }

  function resolveSkin(theme) {
    if (theme !== "system") return theme;
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function isCustomDark(ct) {
    return Color.contrast("#FFFFFF", ct.bg) > Color.contrast("#000000", ct.bg);
  }

  function isDarkSkin() {
    const skin = document.documentElement.getAttribute("data-skin");
    return skin === "dark" || skin === "navy" || skin === "contrast" ||
      document.documentElement.getAttribute("data-tone") === "dark";
  }

  /** 사용자 테마(custom) 역할 색 계산 (rules/screen.md 「사용자 테마」) */
  function computeCustomTokens(ct) {
    const dark = isCustomDark(ct);
    const surface = dark ? Color.mix(ct.fg, ct.bg, 0.05) : Color.mix("#FFFFFF", ct.bg, 0.6);
    const sunken = dark ? Color.mix("#000000", ct.bg, 0.3) : Color.mix(ct.fg, ct.bg, 0.06);
    const line = Color.mix(ct.fg, ct.bg, dark ? 0.16 : 0.15);
    const active = Color.mix(ct.fg, ct.bg, dark ? 0.12 : 0.1);
    const surfaces = [ct.bg, surface, sunken];
    const minContrast = c => Math.min(...surfaces.map(s => Color.contrast(c, s)));

    let mutedRatio = 0.62;
    let muted = Color.mix(ct.fg, ct.bg, mutedRatio);
    while (mutedRatio < 1 && minContrast(muted) < 4.5) {
      mutedRatio = Math.min(1, mutedRatio + 0.05);
      muted = Color.mix(ct.fg, ct.bg, mutedRatio);
    }
    const fitToSurfaces = (hex, target) => {
      const toward = dark ? "#FFFFFF" : "#000000";
      let out = hex;
      for (let r = 0.05; r <= 1 && minContrast(out) < target; r += 0.05) {
        out = Color.mix(toward, hex, Math.min(1, r));
      }
      return out;
    };

    return {
      dark,
      tokens: {
        "--bg": ct.bg,
        "--surface": surface,
        "--sunken": sunken,
        "--line": line,
        "--fg": ct.fg,
        "--muted": muted,
        "--active": active,
        "--tab-idle": active,
        "--scrim": dark ? "rgba(0, 0, 0, 0.6)" : "rgba(0, 0, 0, 0.42)",
        "--day-sun": fitToSurfaces(dark ? "#F0958D" : "#B3261E", 4.5),
        "--day-sat": fitToSurfaces(dark ? "#8FB4EF" : "#2456A6", 4.5),
        "--alert": fitToSurfaces(dark ? "#FF8A80" : "#C62828", 4.5),
        "--accent-theme": ct.accent,
        "--paper": surface
      }
    };
  }

  function clearCustomThemeVars(rootEl) {
    CUSTOM_THEME_VARS.forEach(name => rootEl.style.removeProperty(name));
    rootEl.style.removeProperty("color-scheme");
    rootEl.removeAttribute("data-tone");
  }

  function accentFace(hex, dark) {
    return dark ? Color.tone(hex, 0.6, 10, 50, 22) : Color.tone(hex, 0.6, 10, 60, 88);
  }

  function uiText(hex, face, dark) {
    return Color.ensureContrast(hex, face, 4.5, dark);
  }

  function tokenNow(name) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return Color.isHex(v) ? v.toUpperCase() : null;
  }

  function saveAccentTokens(tokens) {
    try {
      if (Object.keys(tokens).length) localStorage.setItem(ACCENT_TOKENS_KEY, JSON.stringify(tokens));
      else localStorage.removeItem(ACCENT_TOKENS_KEY);
    } catch (err) {
      console.warn("[Settings] 강조색 토큰을 저장하지 못했습니다:", err);
    }
  }

  function applyAccent() {
    const rootEl = document.documentElement;
    const dark = isDarkSkin();
    const tokens = {};
    if (current.accent !== "auto") {
      tokens["--active"] = accentFace(current.accent, dark);
      rootEl.style.setProperty("--active", tokens["--active"]);
    }
    const face = tokenNow("--active");
    if (current.ui !== "auto" && face) {
      tokens["--sidebar-active-color"] = uiText(current.ui, face, dark);
    }
    if (tokens["--sidebar-active-color"]) rootEl.style.setProperty("--sidebar-active-color", tokens["--sidebar-active-color"]);
    saveAccentTokens(tokens);
  }

  function syncCustomIcons() {
    const ct = current.customTheme;
    const ring = isCustomDark(ct) ? "#141615" : "#ffffff";
    document.querySelectorAll('.theme-icon[data-theme-icon="custom"]').forEach(el => {
      el.style.setProperty("--theme-ring", ring);
      el.style.setProperty("--theme-core", ct.accent);
    });
  }

  function apply() {
    const rootEl = document.documentElement;
    rootEl.style.removeProperty("--active");
    rootEl.style.removeProperty("--sidebar-active-color");
    clearCustomThemeVars(rootEl);

    const skin = resolveSkin(current.theme);
    if (skin === "light") rootEl.removeAttribute("data-skin");
    else rootEl.setAttribute("data-skin", skin);

    if (skin === "custom") {
      const { dark, tokens } = computeCustomTokens(current.customTheme);
      Object.keys(tokens).forEach(k => rootEl.style.setProperty(k, tokens[k]));
      rootEl.style.colorScheme = dark ? "dark" : "light";
      if (dark) rootEl.setAttribute("data-tone", "dark");
    }

    applyAccent();
    rootEl.style.setProperty("--font-scale", current.fontScale);

    if (current.fontFamily && current.fontFamily !== "default") rootEl.setAttribute("data-font", current.fontFamily);
    else rootEl.removeAttribute("data-font");

    if (current.railSide === "right") rootEl.setAttribute("data-rail-side", "right");
    else rootEl.removeAttribute("data-rail-side");

    if (current.autoHideHeader === "false" && window.SiteModules && window.SiteModules.Header && typeof window.SiteModules.Header.showHeader === "function") {
      window.SiteModules.Header.showHeader();
    }

    if (!current.mapSea || current.mapSea === "theme") {
      rootEl.style.removeProperty("--map-sea");
    } else if (current.mapSea === "custom") {
      const tone = isDarkSkin() ? "dark" : "light";
      rootEl.style.setProperty("--map-sea", (current.customSea && current.customSea[tone]) || DEFAULT_CUSTOM_SEA[tone]);
    } else {
      const seaMap = isDarkSkin() ? MAP_SEA_COLORS.dark : MAP_SEA_COLORS.light;
      if (seaMap[current.mapSea]) rootEl.style.setProperty("--map-sea", seaMap[current.mapSea]);
    }

    syncCustomIcons();
    const header = window.SiteModules && window.SiteModules.Header;
    if (header && typeof header.syncMenuSide === "function") header.syncMenuSide();
  }

  function accentCandidates(key) {
    let list = ACCENT_CANDIDATES;
    const value = current[key];
    if (value !== "auto" && !list.some(c => c.value === value.toUpperCase())) {
      list = list.concat([{ value: value.toUpperCase(), label: "지금 색" }]);
    }
    return list;
  }

  function get(key) {
    return current[key];
  }

  function set(key, value) {
    if (!(key in DEFAULTS) || !isAllowed(key, value)) {
      console.warn(`[Settings] 허용되지 않은 값입니다: ${key}=${value}`);
      return;
    }
    current[key] = key === "customTheme" ? normalizeCustomTheme(value)
      : key === "fontScale" ? (normalizeFontScale(value) || DEFAULTS.fontScale)
      : value;
    save();
    apply();
  }

  function reset() {
    current = Object.assign({}, DEFAULTS, { customTheme: Object.assign({}, DEFAULT_CUSTOM_THEME) });
    save();
    apply();
  }

  function createRow(labelText) {
    const row = document.createElement("div");
    row.className = "topic-row";
    const label = document.createElement("div");
    label.className = "topic-label";
    label.textContent = labelText;
    const controls = document.createElement("div");
    controls.className = "controls-line";
    row.append(label, controls);
    return { row, controls };
  }

  function createPillButton(text) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pill-btn";
    btn.textContent = text;
    return btn;
  }

  function createThemeButton(option) {
    const btn = createPillButton("");
    btn.classList.add("theme-choice");
    btn.title = option.label;
    const icon = document.createElement("span");
    icon.className = "theme-icon";
    icon.dataset.themeIcon = option.value;
    icon.setAttribute("aria-hidden", "true");
    if (option.value === "custom") {
      icon.style.setProperty("--theme-ring", isCustomDark(current.customTheme) ? "#141615" : "#ffffff");
      icon.style.setProperty("--theme-core", current.customTheme.accent);
    }
    const name = document.createElement("span");
    name.className = "theme-name";
    name.textContent = option.label;
    btn.append(icon, name);
    return btn;
  }

  function announceTheme(option) {
    const header = window.SiteModules && window.SiteModules.Header;
    if (header && typeof header.toast === "function") header.toast(`테마: ${option.label}`);
  }

  let accentRowEls = [];
  let customBoxEl = null;

  function contrastGrade(ratio) {
    if (ratio >= 7) return "AAA";
    if (ratio >= 4.5) return "AA";
    if (ratio >= 3) return "선 · 그림 AA";
    return "낮음";
  }

  function createCustomThemeBox() {
    const box = document.createElement("div");
    box.className = "custom-theme-box";
    box.id = "custom-theme-box";
    box.hidden = current.theme !== "custom";

    const fields = [
      { key: "bg", label: "바탕" },
      { key: "fg", label: "글자" },
      { key: "accent", label: "강조" }
    ];
    const inputs = {};
    const contrastLabels = {};

    const updateColor = (key, hex) => {
      const next = Object.assign({}, current.customTheme, { [key]: hex.toUpperCase() });
      set("customTheme", next);
      syncBox();
      refreshAccentRows();
    };

    fields.forEach(f => {
      const row = document.createElement("div");
      row.className = "custom-theme-row";
      const lbl = document.createElement("span");
      lbl.className = "custom-theme-label";
      lbl.textContent = f.label;
      const picker = document.createElement("input");
      picker.type = "color";
      picker.className = "custom-theme-picker";
      picker.setAttribute("aria-label", `사용자 테마 ${f.label} 색`);
      const hexInput = document.createElement("input");
      hexInput.type = "text";
      hexInput.className = "custom-theme-hex";
      hexInput.setAttribute("aria-label", `사용자 테마 ${f.label} 코드`);
      picker.addEventListener("input", () => updateColor(f.key, picker.value));
      hexInput.addEventListener("input", () => {
        if (Color.isHex(hexInput.value.trim())) updateColor(f.key, hexInput.value.trim());
      });
      hexInput.addEventListener("blur", () => {
        hexInput.value = current.customTheme[f.key];
      });
      inputs[f.key] = { picker, hexInput };
      row.append(lbl, picker, hexInput);
      if (f.key !== "bg") {
        const ratio = document.createElement("span");
        ratio.className = "custom-theme-contrast";
        contrastLabels[f.key] = ratio;
        row.appendChild(ratio);
      }
      box.appendChild(row);
    });

    const warn = document.createElement("div");
    warn.className = "custom-theme-warn";
    warn.setAttribute("role", "status");
    warn.hidden = true;
    box.appendChild(warn);

    const actions = document.createElement("div");
    actions.className = "custom-theme-actions";
    const swapBtn = createPillButton("바탕 · 글자 맞바꾸기");
    swapBtn.addEventListener("click", () => {
      const ct = current.customTheme;
      set("customTheme", { bg: ct.fg, fg: ct.bg, accent: ct.accent });
      syncBox();
      refreshAccentRows();
    });
    const initBtn = createPillButton("처음 색으로");
    initBtn.addEventListener("click", () => {
      set("customTheme", Object.assign({}, DEFAULT_CUSTOM_THEME));
      syncBox();
      refreshAccentRows();
    });
    actions.append(swapBtn, initBtn);
    box.appendChild(actions);

    function syncBox() {
      const ct = current.customTheme;
      fields.forEach(f => {
        inputs[f.key].picker.value = ct[f.key].toLowerCase();
        if (document.activeElement !== inputs[f.key].hexInput) inputs[f.key].hexInput.value = ct[f.key];
      });
      const fgRatio = Color.contrast(ct.fg, ct.bg);
      const acRatio = Color.contrast(ct.accent, ct.bg);
      contrastLabels.fg.textContent = `${fgRatio.toFixed(1)}:1 (${contrastGrade(fgRatio)})`;
      contrastLabels.accent.textContent = `${acRatio.toFixed(1)}:1 (${contrastGrade(acRatio)})`;

      warn.replaceChildren();
      const dark = isCustomDark(ct);
      if (fgRatio < 4.5) {
        const msg = document.createElement("span");
        msg.textContent = "글자 대비가 낮습니다(4.5:1 미만).";
        const fix = createPillButton("글자색 자동");
        fix.addEventListener("click", () => {
          const base = dark ? "#FFFFFF" : "#000000";
          const target = Color.ensureContrast(Color.mix(ct.bg, base, 0.1), ct.bg, 7, dark);
          updateColor("fg", target);
        });
        warn.append(msg, fix);
      }
      if (acRatio < 3) {
        const msg = document.createElement("span");
        msg.textContent = "강조 대비가 낮습니다(3:1 미만).";
        const fix = createPillButton("강조색 맞추기");
        fix.addEventListener("click", () => {
          updateColor("accent", Color.ensureContrast(ct.accent, ct.bg, 4.5, dark));
        });
        warn.append(msg, fix);
      }
      warn.hidden = warn.childNodes.length === 0;
    }

    syncBox();
    return box;
  }

  function createChoiceRow(labelText, key) {
    const { row, controls } = createRow(labelText);
    OPTIONS[key].forEach(option => {
      const btn = key === "theme" ? createThemeButton(option) : createPillButton(option.label);
      btn.dataset.setting = key;
      btn.dataset.value = option.value;
      btn.setAttribute("aria-pressed", String(current[key] === option.value));
      const markPressed = () => {
        controls.querySelectorAll(".pill-btn").forEach(other => {
          other.setAttribute("aria-pressed", String(other === btn));
        });
      };
      btn.addEventListener("click", () => {
        set(key, option.value);
        markPressed();
        if (key === "theme") {
          if (customBoxEl) customBoxEl.hidden = option.value !== "custom";
          refreshAccentRows();
          announceTheme(option);
        }
      });
      controls.appendChild(btn);
    });
    return row;
  }

  function createAccentRow(row) {
    const { row: rowEl, controls } = createRow(row.label);
    rowEl.dataset.accentRow = row.key;
    const hint = document.createElement("span");
    hint.className = "set-hint";
    hint.textContent = row.hint;
    rowEl.firstChild.appendChild(hint);

    const dark = isDarkSkin();
    const face = tokenNow("--active") || "#DCE1DE";
    const buttons = [];
    const choose = value => {
      set(row.key, value);
      refreshAccentRows();
    };

    const autoBtn = document.createElement("button");
    autoBtn.type = "button";
    autoBtn.className = "pill-btn";
    autoBtn.textContent = "자동";
    autoBtn.title = "테마가 정한 색";
    autoBtn.dataset.setting = row.key;
    autoBtn.dataset.value = "auto";
    autoBtn.addEventListener("click", () => choose("auto"));
    buttons.push(autoBtn);
    controls.appendChild(autoBtn);

    accentCandidates(row.key).forEach(c => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "color-swatch";
      btn.dataset.setting = row.key;
      btn.dataset.value = c.value;
      const shown = row.key === "accent" ? accentFace(c.value, dark) : uiText(c.value, face, dark);
      btn.style.setProperty("--swatch", shown);
      btn.style.setProperty("--swatch-face", row.key === "ui" ? face : shown);
      btn.title = c.label + " " + c.value;
      btn.setAttribute("aria-label", row.label + ": " + c.label);
      btn.addEventListener("click", () => choose(c.value));
      buttons.push(btn);
      controls.appendChild(btn);
    });
    const pressed = current[row.key] === "auto" ? "auto" : current[row.key].toUpperCase();
    buttons.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.value === pressed)));
    return rowEl;
  }

  function refreshAccentRows() {
    const focused = document.activeElement;
    const focusKey = focused && focused.dataset ? focused.dataset.setting + "|" + focused.dataset.value : "";
    accentRowEls = accentRowEls.map((el, i) => {
      if (!el.isConnected) return el;
      const fresh = createAccentRow(ACCENT_ROWS[i]);
      el.replaceWith(fresh);
      return fresh;
    });
    accentRowEls.forEach(el => el.querySelectorAll("button").forEach(b => {
      if (b.dataset.setting + "|" + b.dataset.value === focusKey) b.focus();
    }));
  }

  /** 글자 크기 줄(본문 · 지도 공통): 더 작게 · 기본크기 · 더 크게(계속 중첩) + 현재 크기 수치 출력 */
  function createFontScaleRow(labelText = "글자 크기", key = "fontScale", readoutId = "font-scale-value") {
    const { row, controls } = createRow(labelText);
    const decBtn = createPillButton("더 작게");
    decBtn.dataset.setting = key;
    decBtn.dataset.action = "decrease";

    const resetBtn = createPillButton("기본크기");
    resetBtn.dataset.setting = key;
    resetBtn.dataset.value = "1";

    const incBtn = createPillButton("더 크게");
    incBtn.dataset.setting = key;
    incBtn.dataset.action = "increase";

    const readout = document.createElement("span");
    readout.className = "font-scale-value";
    readout.id = readoutId;
    readout.setAttribute("aria-live", "polite");

    function sync() {
      const val = parseFloat(current[key]) || 1;
      const pct = Math.round(val * 100);
      readout.textContent = `${pct}%`;
      decBtn.disabled = val <= FONT_SCALE_MIN + 0.001;
      incBtn.disabled = val >= FONT_SCALE_MAX - 0.001;
      resetBtn.setAttribute("aria-pressed", String(Math.abs(val - 1) < 0.001));
    }

    decBtn.addEventListener("click", () => {
      const next = Math.round(((parseFloat(current[key]) || 1) - FONT_SCALE_STEP) * 100) / 100;
      set(key, String(Math.max(FONT_SCALE_MIN, next)));
      sync();
    });
    resetBtn.addEventListener("click", () => {
      set(key, "1");
      sync();
    });
    incBtn.addEventListener("click", () => {
      const next = Math.round(((parseFloat(current[key]) || 1) + FONT_SCALE_STEP) * 100) / 100;
      set(key, String(Math.min(FONT_SCALE_MAX, next)));
      sync();
    });

    controls.append(decBtn, resetBtn, incBtn, readout);
    sync();
    return row;
  }

  /** plans 표준: 지도 바다(동그라미 스와치 5종 + 직접 색 편집 + 240×80 SVG 미리보기) */
  function createSeaPickerRow() {
    const { row, controls } = createRow("바다색");
    controls.classList.add("set-stack");

    const swatches = document.createElement("div");
    swatches.className = "set-sea-swatches";
    swatches.setAttribute("role", "radiogroup");
    swatches.setAttribute("aria-label", "지도 바다 색");

    const customWrap = document.createElement("div");
    customWrap.className = "custom-theme-box";
    customWrap.id = "custom-sea-box";
    customWrap.hidden = current.mapSea !== "custom";

    const buildCustomSeaUI = () => {
      customWrap.innerHTML = "";
      const tone = isDarkSkin() ? "dark" : "light";
      const note = document.createElement("div");
      note.className = "set-sub-note";
      note.textContent = `밝은 테마와 어두운 테마에 따로 고릅니다. 지금은 ${tone === "dark" ? "어두운" : "밝은"} 테마입니다.`;
      customWrap.appendChild(note);

      ["light", "dark"].forEach(t => {
        const line = document.createElement("div");
        line.className = "custom-theme-row";
        const lbl = document.createElement("span");
        lbl.className = "custom-theme-label";
        lbl.textContent = t === "dark" ? "어두운" : "밝은";
        const picker = document.createElement("input");
        picker.type = "color";
        picker.className = "custom-theme-picker";
        picker.value = current.customSea[t];
        const hex = document.createElement("input");
        hex.type = "text";
        hex.className = "custom-theme-hex";
        hex.value = current.customSea[t];
        const applyHex = (v) => {
          const next = Object.assign({}, current.customSea, { [t]: v.toLowerCase() });
          set("customSea", next);
          syncSwatches();
        };
        picker.addEventListener("input", () => { hex.value = picker.value; applyHex(picker.value); });
        hex.addEventListener("input", () => {
          if (Color.isHex(hex.value.trim())) { picker.value = hex.value.trim(); applyHex(hex.value.trim()); }
        });
        line.append(lbl, picker, hex);
        customWrap.appendChild(line);
      });

      const resetSeaBtn = createPillButton("하늘색으로");
      resetSeaBtn.addEventListener("click", () => {
        set("customSea", Object.assign({}, DEFAULT_CUSTOM_SEA));
        buildCustomSeaUI();
        syncSwatches();
      });
      customWrap.appendChild(resetSeaBtn);
    };

    const preview = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    preview.setAttribute("class", "set-sea-preview");
    preview.setAttribute("viewBox", "0 0 240 80");
    preview.setAttribute("aria-hidden", "true");
    preview.innerHTML = `
      <rect width="240" height="80" style="fill:var(--map-sea)"/>
      <path d="M0 0 H104 C96 14 110 24 94 38 C82 48 88 62 72 80 H0 Z" style="fill:var(--sunken);stroke:var(--map-edge,var(--surface));stroke-width:1.2"/>
      <path d="M0 0 H58 C54 14 64 24 50 34 L0 40 Z" style="fill:color-mix(in srgb,var(--accent-theme,var(--fg)) 22%,var(--surface));stroke:var(--map-edge,var(--surface));stroke-width:1.2"/>
      <path d="M178 46 C190 36 212 40 216 52 C220 64 198 72 184 67 C172 63 170 54 178 46 Z" style="fill:var(--sunken);stroke:var(--map-edge,var(--surface));stroke-width:1.2"/>
      <path d="M34 20 L80 34 L196 56" style="fill:none;stroke:var(--surface);stroke-width:6;stroke-linecap:round;stroke-linejoin:round"/>
      <path d="M34 20 L80 34 L196 56" style="fill:none;stroke:var(--accent-theme,var(--fg));stroke-width:3;stroke-linecap:round;stroke-linejoin:round"/>
      <circle cx="34" cy="20" r="4.5" style="fill:var(--accent-theme,var(--fg));stroke:var(--surface);stroke-width:1.5"/>
      <circle cx="196" cy="56" r="4.5" style="fill:var(--accent-theme,var(--fg));stroke:var(--surface);stroke-width:1.5"/>
      <circle cx="140" cy="45" r="5.5" style="fill:var(--alert);stroke:var(--surface);stroke-width:2"/>
    `;

    function swatchColor(val) {
      if (val === "theme") return "var(--map-sea-theme, #add2ec)";
      const tone = isDarkSkin() ? "dark" : "light";
      if (val === "custom") return current.customSea[tone];
      return MAP_SEA_COLORS[tone][val] || "#add2ec";
    }

    function syncSwatches() {
      swatches.querySelectorAll("button").forEach(b => {
        const on = b.dataset.value === current.mapSea;
        b.setAttribute("aria-checked", String(on));
        b.classList.toggle("is-on", on);
        const dot = b.querySelector("i");
        if (dot) dot.style.background = swatchColor(b.dataset.value);
      });
      customWrap.hidden = current.mapSea !== "custom";
    }

    MAP_SEAS.forEach(opt => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("role", "radio");
      btn.className = "set-sea-swatch";
      btn.dataset.setting = "mapSea";
      btn.dataset.value = opt.value;
      btn.innerHTML = `<i aria-hidden="true"></i><span>${opt.label}</span>`;
      btn.addEventListener("click", () => {
        set("mapSea", opt.value);
        if (opt.value === "custom") buildCustomSeaUI();
        syncSwatches();
      });
      swatches.appendChild(btn);
    });

    if (current.mapSea === "custom") buildCustomSeaUI();
    syncSwatches();
    controls.append(swatches, customWrap, preview);
    return row;
  }

  /** plans 표준: 지도 · 교통 미리 받기(알약형 세그먼트 3칸) + 저장한 지도 · 교통 자료(geo-v1 · transit-v1) */
  function createMapPrefetchRow() {
    const { row, controls } = createRow("지도 미리 받기");
    controls.classList.add("set-stack");
    const seg = document.createElement("div");
    seg.className = "set-seg";
    seg.setAttribute("role", "radiogroup");
    seg.setAttribute("aria-label", "지도 미리 받기");

    const note = document.createElement("div");
    note.className = "set-sub-note";
    const noteText = {
      wifi: "Wi-Fi · PC에서 지도 · 교통 자료를 미리 받습니다.",
      always: "연결 종류와 상관없이 지도 · 교통 자료를 미리 받습니다.",
      never: "자동으로 미리 받지 않고 지도 · 길찾기를 열 때만 받습니다."
    };

    const sync = () => {
      seg.querySelectorAll("button").forEach(b => {
        const on = b.dataset.value === current.mapPrefetch;
        b.setAttribute("aria-checked", String(on));
        b.classList.toggle("is-on", on);
      });
      note.textContent = noteText[current.mapPrefetch] || "";
    };

    MAP_PREFETCH_OPTIONS.forEach(opt => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("role", "radio");
      btn.dataset.setting = "mapPrefetch";
      btn.dataset.value = opt.value;
      btn.textContent = opt.label;
      btn.addEventListener("click", () => {
        set("mapPrefetch", opt.value);
        sync();
        const Transit = window.SiteModules && window.SiteModules.MapTransit;
        if (Transit && typeof Transit.prefetchTransit === "function" && opt.value !== "never") {
          Transit.prefetchTransit({ countries: ["kr"], global: true, mode: opt.value }).catch(() => {});
        }
      });
      seg.appendChild(btn);
    });
    sync();
    controls.append(seg, note);
    return row;
  }

  function createSavedMapDataRow() {
    const { row, controls } = createRow("저장한 지도 자료");
    controls.classList.add("set-stack");
    const statusBar = document.createElement("div");
    statusBar.className = "set-geo-prefetch-bar";
    statusBar.hidden = true;
    const box = document.createElement("div");
    box.className = "set-saved-geo";
    box.textContent = "읽는 중…";

    const GEO_BASE = "https://iseohyun.github.io/geo/";
    const TRANSIT_BASE = "https://iseohyun.github.io/transit/";
    const COUNTRY_LABELS = { kr: "한국", jp: "일본", cn: "중국", tw: "대만", th: "태국", world: "세계지도" };
    const COUNTRY_ORDER = ["kr", "jp", "tw", "th", "cn", "world"];
    const regionNames = (() => {
      try { return new Intl.DisplayNames(["ko"], { type: "region" }); } catch (_) { return null; }
    })();
    const countryLabelOf = (cc, geoCatalog, transitCatalog) => {
      if (COUNTRY_LABELS[cc]) return COUNTRY_LABELS[cc];
      const geoName = geoCatalog && geoCatalog.countries && geoCatalog.countries[cc] && geoCatalog.countries[cc].name;
      if (geoName) return geoName;
      const trName = transitCatalog && transitCatalog.countries && transitCatalog.countries[cc] && transitCatalog.countries[cc].name;
      if (trName) return trName;
      if (/^[a-z]{2}$/.test(cc) && regionNames) {
        try { return regionNames.of(cc.toUpperCase()) || cc.toUpperCase(); } catch (_) { /* ignore */ }
      }
      return cc.toUpperCase();
    };
    const Icons = window.SiteModules && window.SiteModules.Icons;
    if (Icons && Icons.ensureSprite) Icons.ensureSprite();
    const ico = (name) => (Icons && Icons.html ? Icons.html(name, "ico-sm") : "");
    const fmtBytes = (b) => b >= 1024 * 1024 ? `${(b / (1024 * 1024)).toFixed(1)}MB` : `${Math.max(1, Math.round(b / 1024))}KB`;
    let busyKey = "";

    function inRing(x, y, ring) {
      let inside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const xi = ring[i][0], yi = ring[i][1];
        const xj = ring[j][0], yj = ring[j][1];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    }

    function hitWorldFeature(f, x, y) {
      const b = f.properties && f.properties.bbox;
      if (b && (x < b[0] || x > b[2] || y < b[1] || y > b[3])) return false;
      const g = f.geometry;
      if (!g) return false;
      const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
      return polys.some((p) => inRing(x, y, p[0]) && !p.slice(1).some((h) => inRing(x, y, h)));
    }

    async function fetchGeoCatalogCached(gc) {
      let cat = null;
      const hit = await gc.match(GEO_BASE + "catalog.json");
      if (hit) {
        try { cat = await hit.json(); } catch (_) { /* ignore */ }
      }
      if (!cat) {
        try {
          const res = await fetch(GEO_BASE + "catalog.json", { cache: "no-cache" });
          if (res.ok) {
            const text = await res.text();
            cat = JSON.parse(text);
            await gc.put(GEO_BASE + "catalog.json", new Response(text, {
              headers: { "content-type": "application/json", "x-geo-bytes": String(new Blob([text]).size), "x-geo-saved": new Date().toISOString() }
            }));
          }
        } catch (_) { /* offline */ }
      }
      return cat;
    }

    async function buildRoadCountryResolver(gc, geoCatalog) {
      const cellToCc = new Map();
      let roadCountrySet = null;
      const rmHit = await gc.match(GEO_BASE + "roads/manifest.json");
      if (rmHit) {
        try {
          const rm = await rmHit.json();
          if (Array.isArray(rm.countries)) {
            roadCountrySet = new Set(rm.countries.map((c) => typeof c === "string" ? c : c && c.country).filter(Boolean));
          }
          for (const f of (rm.files || [])) {
            if (f && f.cell && f.cc) cellToCc.set(f.cell, f.cc);
          }
        } catch (_) { /* ignore */ }
      }
      if (!roadCountrySet && geoCatalog && geoCatalog.roads && Array.isArray(geoCatalog.roads.countries)) {
        roadCountrySet = new Set(geoCatalog.roads.countries);
      }

      let worldFeatures = null;
      for (const wp of ["world/countries.json", "world/countries-lite.json"]) {
        const wh = await gc.match(GEO_BASE + wp);
        if (wh) {
          try {
            const wd = await wh.json();
            if (wd && Array.isArray(wd.features) && wd.features.length) {
              worldFeatures = wd.features;
              break;
            }
          } catch (_) { /* ignore */ }
        }
      }
      const roadFeatures = worldFeatures
        ? (roadCountrySet && roadCountrySet.size
          ? worldFeatures.filter((f) => f.properties && roadCountrySet.has(f.properties.code))
          : worldFeatures)
        : null;

      const fallbackRoadCountry = (cell) => {
        const [lat, lng] = cell.split("_").map(Number);
        // 한국 본토 · 제주 · 울릉도(일본 쓰시마 34_129 · 규슈 33_129~130 제외)
        if ((lat >= 34 && lat <= 38 && lng >= 125 && lng <= 128) ||
          (lat === 33 && lng >= 126 && lng <= 127) ||
          (lat >= 35 && lat <= 37 && lng === 129) ||
          (lat === 37 && lng === 130)) return "kr";
        if ((lat >= 24 && lat <= 45 && lng >= 129 && lng <= 146) ||
          (lat >= 24 && lat <= 28 && lng >= 123 && lng <= 128)) return "jp";
        if (lat >= 22 && lat <= 25 && lng >= 120 && lng <= 122) return "tw";
        if (lat >= 42 && lat <= 51 && lng >= -5 && lng <= 8) return "fr";
        if (lat >= 35 && lat <= 41 && lng >= 19 && lng <= 28) return "gr";
        if (lat >= 47 && lat <= 55 && lng >= 6 && lng <= 15) return "de";
        if (lat >= 36 && lat <= 47 && lng >= 6 && lng <= 18) return "it";
        if (lat >= 36 && lat <= 43 && lng >= -9 && lng <= 3) return "es";
        if (lat >= 50 && lat <= 60 && lng >= -8 && lng <= 2) return "gb";
        if (lat >= 25 && lat <= 49 && lng >= -125 && lng <= -66) return "us";
        if (lat >= -44 && lat <= -10 && lng >= 112 && lng <= 154) return "au";
        if (lat >= 18 && lat <= 53 && lng >= 73 && lng <= 135) return "cn";
        return "world";
      };

      return function resolveRoadCountry(cell) {
        if (cellToCc.has(cell)) return cellToCc.get(cell);
        if (roadFeatures && roadFeatures.length) {
          const [lat, lng] = cell.split("_").map(Number);
          const votes = new Map();
          for (let dy = 0.1; dy <= 0.9; dy += 0.2) {
            for (let dx = 0.1; dx <= 0.9; dx += 0.2) {
              const x = lng + dx;
              const y = lat + dy;
              for (const f of roadFeatures) {
                if (hitWorldFeature(f, x, y)) {
                  const cc = f.properties.code;
                  votes.set(cc, (votes.get(cc) || 0) + 1);
                  break;
                }
              }
            }
          }
          if (votes.size) {
            const best = [...votes.entries()].sort((a, b) => b[1] - a[1])[0][0];
            cellToCc.set(cell, best);
            return best;
          }
          const cx = lng + 0.5;
          const cy = lat + 0.5;
          const nearest = (pad) => {
            let best = null;
            let bestD = Infinity;
            for (const f of roadFeatures) {
              const b = f.properties && f.properties.bbox;
              if (pad !== Infinity && b && (cx < b[0] - pad || cx > b[2] + pad || cy < b[1] - pad || cy > b[3] + pad)) continue;
              const g = f.geometry;
              if (!g) continue;
              const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
              for (const p of polys) {
                for (const pt of p[0]) {
                  const d = (pt[0] - cx) * (pt[0] - cx) + (pt[1] - cy) * (pt[1] - cy);
                  if (d < bestD) { bestD = d; best = f.properties.code; }
                }
              }
            }
            return best;
          };
          const near = nearest(4) || nearest(Infinity);
          if (near) {
            cellToCc.set(cell, near);
            return near;
          }
        }
        return fallbackRoadCountry(cell);
      };
    }

    function classifyGeoUrl(url, resolveRoadCountry) {
      let rel = url.startsWith(GEO_BASE)
        ? url.slice(GEO_BASE.length).replace(/\?.*$/, "")
        : url.replace(/^https?:\/\/[^/]+\//, "").replace(/^geo\//, "").replace(/\?.*$/, "");
      if (rel === "catalog.json" || /(?:^|\/)manifest\.json$/.test(rel) || /(?:^|\/)roads\/index\.json$/.test(rel)) return null;
      const mCountries = rel.match(/(?:^|\/)(?:countries|admin)\/([a-z]{2})\//);
      if (mCountries) return { country: mCountries[1], kind: "admin" };
      const mRootCc = rel.match(/^([a-z]{2})\//);
      if (mRootCc) return { country: mRootCc[1], kind: "admin" };
      const mRoad = rel.match(/(?:^|\/)roads\/(-?\d+_-?\d+)\.json$/);
      if (mRoad) return { country: resolveRoadCountry(mRoad[1]), kind: "roads" };
      if (/(?:^|\/)world\//.test(rel)) return { country: "world", kind: "admin" };
      return null;
    }

    function classifyTransitUrl(url) {
      const rel = url.startsWith(TRANSIT_BASE) ? url.slice(TRANSIT_BASE.length).replace(/\?.*$/, "") : url.replace(/^https?:\/\/[^/]+\//, "").replace(/\?.*$/, "");
      if (rel === "catalog.json" || /(?:^|\/)manifest\.json$/.test(rel)) return null;
      if (rel.startsWith("global/")) return { country: "world", kind: "transit" };
      const mCountry = rel.match(/^countries\/([a-z]{2})\//);
      if (mCountry) return { country: mCountry[1], kind: "transit" };
      return null;
    }

    async function fetchTransitCatalogCached(tc) {
      let cat = null;
      const hit = await tc.match(TRANSIT_BASE + "catalog.json");
      if (hit) {
        try { cat = await hit.json(); } catch (_) { /* ignore */ }
      }
      if (!cat) {
        try {
          const res = await fetch(TRANSIT_BASE + "catalog.json", { cache: "no-cache" });
          if (res.ok) {
            const text = await res.text();
            cat = JSON.parse(text);
            await tc.put(TRANSIT_BASE + "catalog.json", new Response(text, {
              headers: { "content-type": "application/json", "x-transit-bytes": String(new Blob([text]).size) }
            }));
          }
        } catch (_) { /* offline */ }
      }
      return cat;
    }

    async function downloadTransitCountryDirect(cc, progressCb) {
      const Transit = window.SiteModules && window.SiteModules.MapTransit;
      if (Transit && typeof Transit.downloadTransitNow === "function") {
        if (cc === "world" || cc === "global") {
          await Transit.downloadTransitNow({ countries: [], global: true });
        } else {
          await Transit.downloadTransitNow({ countries: [cc], global: false });
        }
        return;
      }
      if (typeof caches === "undefined") return;
      const tc = await caches.open("transit-v1");
      const cat = await fetchTransitCatalogCached(tc);
      if (!cat) return;
      const items = [];
      if (cc === "world" || cc === "global") {
        for (const it of (cat.global && cat.global.items) || []) {
          items.push({ path: it.path, hash: it.hash });
        }
      } else {
        const entry = cat.countries && cat.countries[cc];
        if (!entry || entry.status !== "ready") return;
        const mRes = await fetch(`${TRANSIT_BASE}${entry.manifest}?v=${entry.hash}`);
        if (!mRes.ok) return;
        const mText = await mRes.text();
        await tc.put(TRANSIT_BASE + entry.manifest, new Response(mText, {
          headers: { "content-type": "application/json", "x-transit-hash": entry.hash, "x-transit-bytes": String(new Blob([mText]).size) }
        }));
        const manifest = JSON.parse(mText);
        const dir = entry.manifest.replace(/manifest\.json$/, "");
        for (const f of (manifest.files || [])) {
          if (f.lazy) continue;
          items.push({ path: dir + f.file, hash: f.hash });
        }
      }
      let done = 0;
      for (const it of items) {
        const url = `${TRANSIT_BASE}${it.path}?v=${it.hash}`;
        const r = await fetch(url);
        if (r.ok) {
          const text = await r.text();
          await tc.put(TRANSIT_BASE + it.path, new Response(text, {
            headers: {
              "content-type": "application/json",
              "x-transit-hash": it.hash,
              "x-transit-bytes": String(new Blob([text]).size),
              "x-transit-saved": new Date().toISOString()
            }
          }));
        }
        done++;
        if (progressCb) progressCb(done, items.length);
      }
    }

    async function refreshGeoCell(key, urls) {
      if (typeof caches === "undefined" || !urls.length) return;
      busyKey = key;
      try {
        const c = await caches.open("geo-v1");
        await Promise.allSettled(urls.map(async (u) => {
          const clean = u.replace(/\?.*$/, "");
          const prev = await c.match(u);
          const prevHash = prev ? (prev.headers.get("x-geo-hash") || "") : "";
          const res = await fetch(`${clean}?t=${Date.now()}`, { cache: "no-store" });
          if (res.ok) {
            const text = await res.text();
            const headers = {
              "content-type": "application/json",
              "x-geo-bytes": String(new Blob([text]).size),
              "x-geo-saved": new Date().toISOString()
            };
            if (prevHash) headers["x-geo-hash"] = prevHash;
            await c.put(u, new Response(text, { headers }));
          }
        }));
      } finally {
        busyKey = "";
        refresh();
      }
    }

    async function deleteGeoCell(key, urls) {
      if (typeof caches === "undefined" || !urls.length) return;
      busyKey = key;
      try {
        const c = await caches.open("geo-v1");
        await Promise.allSettled(urls.map((u) => c.delete(u)));
      } finally {
        busyKey = "";
        refresh();
      }
    }

    async function refreshTransitCell(key, cc) {
      if (typeof caches === "undefined") return;
      busyKey = key;
      refresh();
      try {
        const Transit = window.SiteModules && window.SiteModules.MapTransit;
        if (Transit && typeof Transit.refreshTransitCountry === "function") {
          await Transit.refreshTransitCountry(cc === "world" ? "global" : cc);
        } else {
          await deleteTransitCell(key, cc, true);
          await downloadTransitCountryDirect(cc);
        }
      } finally {
        busyKey = "";
        refresh();
      }
    }

    async function downloadTransitCell(key, cc) {
      if (typeof caches === "undefined") return;
      busyKey = key;
      refresh();
      try {
        await downloadTransitCountryDirect(cc, (done, total) => {
          statusBar.hidden = false;
          statusBar.innerHTML = `<span class="set-geo-progress">교통정보 받는 중 ${done} / ${total}</span>`;
        });
      } finally {
        busyKey = "";
        statusBar.hidden = true;
        refresh();
      }
    }

    async function deleteTransitCell(key, cc, silent = false) {
      if (typeof caches === "undefined") return;
      if (!silent) busyKey = key;
      try {
        const Transit = window.SiteModules && window.SiteModules.MapTransit;
        if (Transit && typeof Transit.removeTransitCountry === "function") {
          await Transit.removeTransitCountry(cc === "world" ? "global" : cc);
        } else {
          const tc = await caches.open("transit-v1");
          const keys = await tc.keys();
          await Promise.allSettled(keys.filter((req) => {
            const info = classifyTransitUrl(req.url);
            return info && info.country === cc;
          }).map((req) => tc.delete(req)));
        }
      } finally {
        if (!silent) {
          busyKey = "";
          refresh();
        }
      }
    }

    async function refresh() {
      if (typeof caches === "undefined") {
        box.textContent = "저장한 지도 · 교통 자료가 없습니다.";
        return;
      }
      try {
        const [gc, tc] = await Promise.all([caches.open("geo-v1"), caches.open("transit-v1")]);
        const [geoKeys, transitKeys] = await Promise.all([gc.keys(), tc.keys()]);

        const [geoCatalog, transitCatalog] = await Promise.all([
          fetchGeoCatalogCached(gc),
          fetchTransitCatalogCached(tc)
        ]);
        const resolveRoadCountry = await buildRoadCountryResolver(gc, geoCatalog);

        const groups = new Map();
        const ensure = (cc) => {
          if (!groups.has(cc)) {
            groups.set(cc, {
              cc,
              label: countryLabelOf(cc, geoCatalog, transitCatalog),
              admin: { bytes: 0, urls: [], ver: "" },
              roads: { bytes: 0, urls: [], ver: "" },
              transit: { bytes: 0, urls: [], ver: "", availGz: 0, availVer: "", ready: false }
            });
          }
          return groups.get(cc);
        };

        // 1) geo-v1 (행정지도 · 도로정보)
        for (const req of geoKeys) {
          const info = classifyGeoUrl(req.url, resolveRoadCountry);
          if (!info) continue;
          const res = await gc.match(req);
          if (!res) continue;
          const bytes = Number(res.headers.get("x-geo-bytes")) || (await res.clone().arrayBuffer()).byteLength;
          const hash = res.headers.get("x-geo-hash") || "";
          const g = ensure(info.country);
          const slot = g[info.kind];
          slot.bytes += bytes;
          slot.urls.push(req.url);
          if (!slot.ver) {
            const ccEntry = geoCatalog && geoCatalog.countries && geoCatalog.countries[info.country];
            if (info.kind === "admin" && info.country === "world" && geoCatalog && geoCatalog.world && geoCatalog.world.ver) {
              slot.ver = `v${geoCatalog.world.ver}`;
            } else if (info.kind === "admin" && ccEntry && ccEntry.admin && ccEntry.admin.ver) {
              slot.ver = `v${ccEntry.admin.ver}`;
            } else if (info.kind === "roads" && ((ccEntry && ccEntry.roads && ccEntry.roads.ver) || (geoCatalog && geoCatalog.roads && geoCatalog.roads.ver))) {
              slot.ver = `v${(ccEntry && ccEntry.roads && ccEntry.roads.ver) || geoCatalog.roads.ver}`;
            } else if (hash) {
              slot.ver = `v.${hash.slice(0, 6)}`;
            } else {
              slot.ver = "v1.0";
            }
          }
        }

        // 2) transit-v1 카탈로그 준비 국가 표기 (미리 받기 가능 표시)
        if (transitCatalog) {
          if (transitCatalog.global) {
            const wg = ensure("world");
            wg.transit.ready = true;
            wg.transit.availGz = transitCatalog.global.gz || transitCatalog.global.bytes || 0;
            wg.transit.availVer = transitCatalog.global.ver ? `v${transitCatalog.global.ver}` : (transitCatalog.ver ? `v${transitCatalog.ver}` : "v1.0");
          }
          for (const [cc, entry] of Object.entries(transitCatalog.countries || {})) {
            if (!entry || entry.status !== "ready") continue;
            const g = ensure(cc);
            g.transit.ready = true;
            g.transit.availGz = (entry.core && entry.core.gz) || entry.gz || entry.bytes || 0;
            g.transit.availVer = entry.ver ? `v${entry.ver}` : (transitCatalog.ver ? `v${transitCatalog.ver}` : "v1.0");
          }
        }

        // 3) transit-v1 실제 저장된 교통자료 집계
        for (const req of transitKeys) {
          const info = classifyTransitUrl(req.url);
          if (!info) continue;
          const res = await tc.match(req);
          if (!res) continue;
          const bytes = Number(res.headers.get("x-transit-bytes")) || (await res.clone().arrayBuffer()).byteLength;
          const hash = res.headers.get("x-transit-hash") || "";
          const g = ensure(info.country);
          const slot = g.transit;
          slot.bytes += bytes;
          slot.urls.push(req.url);
          if (!slot.ver) {
            if (slot.availVer) slot.ver = slot.availVer;
            else if (transitCatalog && transitCatalog.ver) slot.ver = `v${transitCatalog.ver}`;
            else if (hash) slot.ver = `v.${hash.slice(0, 6)}`;
            else slot.ver = "v1.0";
          }
        }

        const rows = [...groups.values()].sort((a, b) => {
          const ia = COUNTRY_ORDER.indexOf(a.cc);
          const ib = COUNTRY_ORDER.indexOf(b.cc);
          return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.label.localeCompare(b.label, "ko");
        });

        // 미다운로드 핵심 교통자료(한국+전 세계 공항)가 있으면 상단 "지금 받기" 버튼 노출
        const krRow = groups.get("kr");
        const worldRow = groups.get("world");
        const missingDefaultGz =
          (krRow && krRow.transit.ready && !krRow.transit.urls.length ? krRow.transit.availGz : 0) +
          (worldRow && worldRow.transit.ready && !worldRow.transit.urls.length ? worldRow.transit.availGz : 0);
        if (!busyKey && missingDefaultGz > 0) {
          statusBar.hidden = false;
          statusBar.innerHTML = "";
          const dlAllBtn = document.createElement("button");
          dlAllBtn.type = "button";
          dlAllBtn.className = "pill-btn";
          dlAllBtn.dataset.transitDownloadAll = "1";
          dlAllBtn.innerHTML = `${ico("download")} <span>교통정보 미리 받기 · 약 ${fmtBytes(missingDefaultGz)}</span>`;
          dlAllBtn.addEventListener("click", async () => {
            dlAllBtn.disabled = true;
            busyKey = "all:transit";
            try {
              if (krRow && !krRow.transit.urls.length) await downloadTransitCountryDirect("kr");
              if (worldRow && !worldRow.transit.urls.length) await downloadTransitCountryDirect("world");
            } finally {
              busyKey = "";
              refresh();
            }
          });
          statusBar.appendChild(dlAllBtn);
        } else if (!busyKey) {
          statusBar.hidden = true;
        }

        if (!rows.length) {
          box.textContent = "저장한 지도 · 교통 자료가 없습니다.";
          return;
        }

        const table = document.createElement("table");
        table.className = "set-geo-table";
        table.innerHTML = `
          <thead>
            <tr>
              <th></th>
              <th>행정지도</th>
              <th>도로정보</th>
              <th>교통정보</th>
            </tr>
          </thead>
          <tbody></tbody>
        `;
        const tbody = table.querySelector("tbody");

        const renderGeoCell = (td, cc, label, kind, kindLabel, slot) => {
          if (!slot.urls.length) {
            td.innerHTML = `<span class="set-geo-empty">—</span>`;
            return;
          }
          const cellKey = `${cc}:${kind}`;
          const disabled = busyKey === cellKey;
          const wrap = document.createElement("div");
          wrap.className = "set-geo-cell";
          const meta = document.createElement("span");
          meta.className = "set-geo-meta";
          meta.textContent = `${fmtBytes(slot.bytes)} (${slot.ver})`;

          const refBtn = document.createElement("button");
          refBtn.type = "button";
          refBtn.className = "set-geo-icon-btn";
          refBtn.disabled = disabled;
          refBtn.dataset.geoAction = "refresh";
          refBtn.title = `${label} ${kindLabel} 새로고침`;
          refBtn.setAttribute("aria-label", refBtn.title);
          refBtn.innerHTML = ico("refresh-cw");
          refBtn.addEventListener("click", () => { refBtn.disabled = true; refreshGeoCell(cellKey, slot.urls); });

          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "set-geo-icon-btn";
          delBtn.disabled = disabled;
          delBtn.dataset.geoAction = "delete";
          delBtn.title = `${label} ${kindLabel} 삭제`;
          delBtn.setAttribute("aria-label", delBtn.title);
          delBtn.innerHTML = ico("trash");
          delBtn.addEventListener("click", () => { delBtn.disabled = true; deleteGeoCell(cellKey, slot.urls); });

          wrap.append(meta, refBtn, delBtn);
          td.appendChild(wrap);
        };

        const renderTransitCell = (td, cc, label, slot) => {
          const cellKey = `${cc}:transit`;
          const disabled = busyKey === cellKey || busyKey === "all:transit";
          if (!slot.urls.length) {
            if (!slot.ready) {
              td.innerHTML = `<span class="set-geo-empty">—</span>`;
              return;
            }
            const wrap = document.createElement("div");
            wrap.className = "set-geo-cell";
            const meta = document.createElement("span");
            meta.className = "set-geo-empty";
            meta.textContent = slot.availGz ? `미받음 · ${fmtBytes(slot.availGz)}` : "미받음";
            const dlBtn = document.createElement("button");
            dlBtn.type = "button";
            dlBtn.className = "set-geo-icon-btn";
            dlBtn.disabled = disabled;
            dlBtn.dataset.geoAction = "download";
            dlBtn.title = `${label} 교통정보 미리 받기 (${slot.availVer || "최신"})`;
            dlBtn.setAttribute("aria-label", dlBtn.title);
            dlBtn.innerHTML = ico("download");
            dlBtn.addEventListener("click", () => { dlBtn.disabled = true; downloadTransitCell(cellKey, cc); });
            wrap.append(meta, dlBtn);
            td.appendChild(wrap);
            return;
          }
          const wrap = document.createElement("div");
          wrap.className = "set-geo-cell";
          const meta = document.createElement("span");
          meta.className = "set-geo-meta";
          meta.textContent = `${fmtBytes(slot.bytes)} (${slot.ver})`;

          const refBtn = document.createElement("button");
          refBtn.type = "button";
          refBtn.className = "set-geo-icon-btn";
          refBtn.disabled = disabled;
          refBtn.dataset.geoAction = "refresh";
          refBtn.title = `${label} 교통정보 새로고침`;
          refBtn.setAttribute("aria-label", refBtn.title);
          refBtn.innerHTML = ico("refresh-cw");
          refBtn.addEventListener("click", () => { refBtn.disabled = true; refreshTransitCell(cellKey, cc); });

          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "set-geo-icon-btn";
          delBtn.disabled = disabled;
          delBtn.dataset.geoAction = "delete";
          delBtn.title = `${label} 교통정보 삭제`;
          delBtn.setAttribute("aria-label", delBtn.title);
          delBtn.innerHTML = ico("trash");
          delBtn.addEventListener("click", () => { delBtn.disabled = true; deleteTransitCell(cellKey, cc); });

          wrap.append(meta, refBtn, delBtn);
          td.appendChild(wrap);
        };

        rows.forEach((r) => {
          const tr = document.createElement("tr");
          tr.dataset.geoCountry = r.cc;
          const th = document.createElement("th");
          th.scope = "row";
          th.textContent = r.label;
          const tdAdmin = document.createElement("td");
          tdAdmin.dataset.geoKind = "admin";
          const tdRoads = document.createElement("td");
          tdRoads.dataset.geoKind = "roads";
          const tdTransit = document.createElement("td");
          tdTransit.dataset.geoKind = "transit";
          renderGeoCell(tdAdmin, r.cc, r.label, "admin", "행정지도", r.admin);
          renderGeoCell(tdRoads, r.cc, r.label, "roads", "도로정보", r.roads);
          renderTransitCell(tdTransit, r.cc, r.label, r.transit);
          tr.append(th, tdAdmin, tdRoads, tdTransit);
          tbody.appendChild(tr);
        });

        box.innerHTML = "";
        box.appendChild(table);
      } catch (_) {
        box.textContent = "저장한 지도 · 교통 자료가 없습니다.";
      }
    }
    refresh();
    window.addEventListener("cg-transit-change", (ev) => {
      const detail = ev && ev.detail;
      if (detail && detail.type === "progress" && detail.total > 0) {
        statusBar.hidden = false;
        statusBar.innerHTML = `<span class="set-geo-progress">교통정보 받는 중 ${detail.done} / ${detail.total}</span>`;
      } else if (!detail || detail.type === "end" || detail.type === "removed" || detail.type === "cleared") {
        refresh();
      }
    });
    controls.append(statusBar, box);
    return row;
  }

  /** plans 표준: 기본 지도 앱(40px 둥근 사각 브랜드 마크, 선택된 앱만 컬러·고리, 나머지는 흑백·흐리게) */
  function createMapAppPickerRow() {
    const { row, controls } = createRow("기본 지도 앱");
    const wrap = document.createElement("div");
    wrap.className = "set-map-apps";
    wrap.setAttribute("role", "radiogroup");
    wrap.setAttribute("aria-label", "기본 지도 앱");

    const sync = () => {
      wrap.querySelectorAll("button").forEach(b => {
        const on = b.dataset.value === current.mapApp;
        b.setAttribute("aria-checked", String(on));
        b.classList.toggle("is-on", on);
      });
    };

    MAP_APPS.forEach(opt => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("role", "radio");
      btn.className = "set-map-app";
      btn.dataset.setting = "mapApp";
      btn.dataset.value = opt.value;
      btn.innerHTML = `<span class="set-map-mark set-mark-${opt.value}" aria-hidden="true">${opt.mark}</span><span class="set-map-app-lbl">${opt.label}</span>`;
      btn.addEventListener("click", () => {
        set("mapApp", opt.value);
        sync();
      });
      wrap.appendChild(btn);
    });
    sync();
    controls.appendChild(wrap);
    return row;
  }

  /** 지도 도로 표시 원형 버튼 줄(0 · 1 · 2, 텍스트 미표시 표준) */
  function createMapRoadRow() {
    const { row, controls } = createRow("도로 표시");
    MAP_ROAD_LEVELS.forEach(opt => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cg-map-pop-circle";
      btn.textContent = opt.label;
      btn.title = opt.title;
      btn.setAttribute("aria-label", opt.title);
      btn.dataset.setting = "mapRoadLevel";
      btn.dataset.value = opt.value;
      btn.setAttribute("aria-pressed", String(current.mapRoadLevel === opt.value));
      btn.addEventListener("click", () => {
        set("mapRoadLevel", opt.value);
        controls.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.value === opt.value)));
      });
      controls.appendChild(btn);
    });
    return row;
  }

  /** 지도 범례 · 타이틀바 표시 체크박스 줄 */
  function createMapLegendRow() {
    const { row, controls } = createRow("표시");
    const lblLegend = document.createElement("label");
    lblLegend.className = "cal-filter-chip";
    const chkLegend = document.createElement("input");
    chkLegend.type = "checkbox";
    chkLegend.dataset.setting = "mapShowLegend";
    chkLegend.checked = current.mapShowLegend === "auto" ? window.innerWidth > 600 : current.mapShowLegend === "true";
    chkLegend.addEventListener("change", () => set("mapShowLegend", chkLegend.checked ? "true" : "false"));
    lblLegend.append(chkLegend, " 범례");

    const lblTitlebar = document.createElement("label");
    lblTitlebar.className = "cal-filter-chip";
    const chkTitlebar = document.createElement("input");
    chkTitlebar.type = "checkbox";
    chkTitlebar.dataset.setting = "mapShowTitlebar";
    chkTitlebar.checked = current.mapShowTitlebar !== "false";
    chkTitlebar.addEventListener("change", () => set("mapShowTitlebar", chkTitlebar.checked ? "true" : "false"));
    lblTitlebar.append(chkTitlebar, " 지도 타이틀바");

    controls.append(lblLegend, lblTitlebar);
    return row;
  }

  /** 잔디(일정) 상단 설정 동기화 줄 (iseohyun_year_settings_v1) */
  function createYearSettingsRow() {
    const KEY = "iseohyun_year_settings_v1";
    let ys = { showWeekday: true, showMonthUnit: true, showToday: true, showHoliday: true, showHolidayLabel: true, holidayStyle: "bottom" };
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || "{}");
      if (typeof raw.showWeekday === "boolean") ys.showWeekday = raw.showWeekday;
      if (typeof raw.showMonthUnit === "boolean") ys.showMonthUnit = raw.showMonthUnit;
      else if (typeof raw.showMonthSuffix === "boolean") ys.showMonthUnit = raw.showMonthSuffix;
      if (typeof raw.showToday === "boolean") ys.showToday = raw.showToday;
      if (typeof raw.showHoliday === "boolean") ys.showHoliday = raw.showHoliday;
      if (typeof raw.showHolidayLabel === "boolean") ys.showHolidayLabel = raw.showHolidayLabel;
      if (raw.holidayStyle === "square" || raw.holidayStyle === "bottom") ys.holidayStyle = raw.holidayStyle;
    } catch (_) { /* ignore */ }
    const { row, controls } = createRow("잔디 표시");
    const items = [
      { key: "showWeekday", label: "요일표시" },
      { key: "showMonthUnit", label: "월 표시" },
      { key: "showToday", label: "오늘표시" },
      { key: "showHoliday", label: "휴일표시" },
      { key: "showHolidayLabel", label: "휴일 글자" }
    ];
    const styleButtons = [];
    let holidayLabelChk = null;
    const syncDependents = () => {
      styleButtons.forEach(btn => {
        btn.setAttribute("aria-pressed", String(btn.dataset.yearHolidayStyle === ys.holidayStyle));
        btn.disabled = !ys.showHoliday;
      });
      if (holidayLabelChk) holidayLabelChk.disabled = !ys.showHoliday;
    };
    items.forEach(item => {
      const lbl = document.createElement("label");
      lbl.className = "cal-filter-chip";
      const chk = document.createElement("input");
      chk.type = "checkbox";
      chk.dataset.yearSetting = item.key;
      chk.checked = ys[item.key];
      if (item.key === "showHolidayLabel") holidayLabelChk = chk;
      chk.addEventListener("change", () => {
        ys[item.key] = chk.checked;
        try { localStorage.setItem(KEY, JSON.stringify(ys)); } catch (_) { /* ignore */ }
        syncDependents();
      });
      lbl.append(chk, " ", item.label);
      controls.appendChild(lbl);
    });
    [
      { value: "bottom", label: "휴일 아래변" },
      { value: "square", label: "휴일 정사각형" }
    ].forEach(opt => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pill-btn";
      btn.dataset.yearHolidayStyle = opt.value;
      btn.textContent = opt.label;
      btn.addEventListener("click", () => {
        if (!ys.showHoliday) return;
        ys.holidayStyle = opt.value;
        try { localStorage.setItem(KEY, JSON.stringify(ys)); } catch (_) { /* ignore */ }
        syncDependents();
      });
      styleButtons.push(btn);
      controls.appendChild(btn);
    });
    syncDependents();
    return row;
  }

  /** 접기/펼치기 가능한 설정 섹션(<details open><summary><h1>제목</h1></summary>...</details>) */
  function createSection(titleText, sectionKey) {
    const details = document.createElement("details");
    details.className = "set-section";
    details.open = true;
    details.dataset.sectionWrap = sectionKey;

    const summary = document.createElement("summary");
    summary.className = "set-section-summary";
    const heading = document.createElement("h1");
    heading.className = "set-section-title no-toc-number";
    heading.textContent = titleText;
    summary.appendChild(heading);

    const card = document.createElement("div");
    card.className = "set-card";
    card.dataset.section = sectionKey;

    details.append(summary, card);
    return { details, card };
  }

  /** 전체 설정 페이지: 기본세팅(최상단, 접기/펼치기) → 초기화(되돌리기). 단축키는 포함하지 않는다. */
  function renderPage(container) {
    if (!container) return;

    // 기본세팅 (테마 12종 · 글자 크기 중첩 · 글꼴 3종 · 레일 위치 · 강조색 · 팔레트 색)
    const basic = createSection("기본세팅", "basic");
    const themeRow = createChoiceRow("테마", "theme");
    customBoxEl = createCustomThemeBox();
    themeRow.querySelector(".controls-line").appendChild(customBoxEl);
    basic.card.appendChild(themeRow);
    basic.card.appendChild(createFontScaleRow());
    basic.card.appendChild(createChoiceRow("글꼴", "fontFamily"));
    basic.card.appendChild(createChoiceRow("레일 위치", "railSide"));
    basic.card.appendChild(createChoiceRow("헤더 자동 숨김", "autoHideHeader"));
    accentRowEls = ACCENT_ROWS.map(createAccentRow);
    accentRowEls.forEach(el => basic.card.appendChild(el));

    const palette = window.SiteModules && window.SiteModules.Palette;
    if (palette) {
      const pal = createRow("팔레트 색");
      const hint = document.createElement("span");
      hint.className = "set-hint";
      hint.textContent = "슬라이드 · 도식";
      pal.row.firstChild.appendChild(hint);
      palette.renderSettingsRow(pal.row, pal.controls);
      basic.card.appendChild(pal.row);
    }

    // 지도세팅 (plans 표준: 바다색+미리보기 · 지도 미리 받기 · 저장한 지도 자료 · 기본 지도 앱 + 상단 설정 동기화)
    const mapSec = createSection("지도세팅", "map");
    mapSec.card.appendChild(createSeaPickerRow());
    mapSec.card.appendChild(createMapPrefetchRow());
    mapSec.card.appendChild(createSavedMapDataRow());
    mapSec.card.appendChild(createMapAppPickerRow());
    mapSec.card.appendChild(createChoiceRow("레이어", "mapLayer"));
    mapSec.card.appendChild(createMapRoadRow());
    mapSec.card.appendChild(createMapLegendRow());
    mapSec.card.appendChild(createFontScaleRow("지도 글자 크기", "mapFontScale", "map-font-scale-value"));
    mapSec.card.appendChild(createChoiceRow("화면 배치", "mapLayout"));
    mapSec.card.appendChild(createChoiceRow("세로보기 순서", "mapVerticalOrder"));
    mapSec.card.appendChild(createChoiceRow("전체보기 지도 위치", "mapSplitSide"));

    // 일정세팅 (잔디 상단 설정 동기화)
    const calSec = createSection("일정세팅", "calendar");
    calSec.card.appendChild(createYearSettingsRow());

    // 기타 (BYOS 저장소 · BYOS JSON 입출력 · 되돌리기 — plans SettingsPage 표준)
    const extra = createSection("기타", "extra");
    const byosToast = (msg) => {
      const hdr = window.SiteModules && window.SiteModules.Header;
      if (hdr && typeof hdr.toast === "function") hdr.toast(msg);
    };

    const byosStorageRow = createRow("BYOS 저장소");
    byosStorageRow.controls.classList.add("set-stack");
    const byosStatus = document.createElement("div");
    byosStatus.className = "set-sub-note";
    byosStatus.id = "settings-byos-status";
    byosStatus.textContent = "기기 로컬 저장소(IndexedDB) 상태를 확인하는 중…";
    const byosStorageBtns = document.createElement("div");
    byosStorageBtns.className = "controls-line";
    const byosSyncBtn = createPillButton("저장소 상태 확인");
    byosSyncBtn.id = "settings-byos-sync-btn";
    byosStorageBtns.appendChild(byosSyncBtn);
    byosStorageRow.controls.append(byosStatus, byosStorageBtns);
    extra.card.appendChild(byosStorageRow.row);

    const byosJsonRow = createRow("BYOS JSON");
    byosJsonRow.controls.classList.add("set-stack");
    const byosJsonNote = document.createElement("div");
    byosJsonNote.className = "set-sub-note";
    byosJsonNote.textContent = "SH BYOS 표준(.plan.json) 형식으로 일정을 가져오거나 내보냅니다. 비로그인 상태에서도 기기 로컬 저장소(IndexedDB)에 저장됩니다.";
    const byosJsonLine = document.createElement("div");
    byosJsonLine.className = "controls-line";
    const byosFileInput = document.createElement("input");
    byosFileInput.type = "file";
    byosFileInput.id = "settings-byos-import-input";
    byosFileInput.accept = ".json,.plan.json,application/json";
    byosFileInput.hidden = true;
    const byosImportBtn = createPillButton(".plan.json 가져오기");
    byosImportBtn.id = "settings-byos-import-btn";
    const byosSelect = document.createElement("select");
    byosSelect.className = "set-byos-select";
    byosSelect.id = "settings-byos-export-select";
    byosSelect.setAttribute("aria-label", "내보낼 일정 선택");
    const byosExportBtn = createPillButton(".plan.json 내보내기");
    byosExportBtn.id = "settings-byos-export-btn";
    byosJsonLine.append(byosFileInput, byosImportBtn, byosSelect, byosExportBtn);
    byosJsonRow.controls.append(byosJsonNote, byosJsonLine);
    extra.card.appendChild(byosJsonRow.row);

    const refreshByosUI = async (announce = false) => {
      const adapter = window.ShByos && window.ShByos.createLocalAdapter ? window.ShByos.createLocalAdapter() : null;
      let items = [];
      if (adapter) {
        try { items = await adapter.list("plan"); } catch (_) { items = []; }
      }
      const Auth = window.SiteModules && window.SiteModules.Auth;
      const driveState = Auth && typeof Auth.getDriveAuthState === "function" ? Auth.getDriveAuthState() : "signed-out";
      const meta = readByosMeta();
      let syncNote = "";
      if (announce) {
        const res = await syncByosSettings({ interactive: true });
        if (res.ok) {
          syncNote = res.direction === "pulled"
            ? " · 클라우드 최신 설정 반영됨"
            : res.direction === "pushed"
              ? " · 클라우드 설정 업로드됨"
              : " · 설정 최신 상태";
        } else if (res.reason === "need-auth") {
          syncNote = " · Drive 재인증 필요";
        }
      }
      const cloudLabel = driveState === "ready"
        ? "Google Drive(iseohyun-data/) 연결됨"
        : driveState === "need-auth"
          ? "Google Drive 토큰 만료 — 새로고침으로 1클릭 재인증"
          : "기기 로컬 저장소(IndexedDB · sh-byos-v1) 사용 중 (Google · Microsoft · GitHub BYOS 지원)";
      byosStatus.textContent = `${cloudLabel} · 저장된 일정 ${items.length}건${meta.dirty ? " · 설정 동기화 대기" : ""}`;
      byosSelect.replaceChildren();
      const demoOpt = document.createElement("option");
      demoOpt.value = "__demo__";
      demoOpt.textContent = "부울경 3일 여행 (BYOS 견본)";
      byosSelect.appendChild(demoOpt);
      items.forEach((it) => {
        const opt = document.createElement("option");
        opt.value = it.path;
        opt.textContent = `${it.title || it.id} (v${it.rev || 1})`;
        byosSelect.appendChild(opt);
      });
      if (announce) byosToast(`BYOS 확인 완료 (일정 ${items.length}건${syncNote})`);
    };

    byosSyncBtn.addEventListener("click", () => refreshByosUI(true));
    byosImportBtn.addEventListener("click", () => byosFileInput.click());
    byosFileInput.addEventListener("change", async () => {
      const file = byosFileInput.files && byosFileInput.files[0];
      byosFileInput.value = "";
      if (!file || !window.ShByos) return;
      try {
        const doc = await window.ShByos.readJsonFile(file, "plan");
        await window.ShByos.createLocalAdapter().save(`plans/${doc.id}.plan.json`, doc);
        await refreshByosUI(false);
        byosToast(`「${doc.meta.title}」 가져옴`);
      } catch (err) {
        byosToast(`가져오기 실패: ${err.message || err}`);
      }
    });
    byosExportBtn.addEventListener("click", async () => {
      if (!window.ShByos) return;
      try {
        const sel = byosSelect.value;
        let doc = null;
        if (sel === "__demo__") {
          const res = await fetch("/sh-standard/byos/examples/geoje-3day.plan.json", { cache: "no-cache" });
          doc = await res.json();
        } else {
          const loaded = await window.ShByos.createLocalAdapter().load(sel);
          doc = loaded.doc;
        }
        window.ShByos.exportJsonFile(doc, `${doc.id}.plan.json`);
        byosToast(`${doc.id}.plan.json 내보냄 (스냅샷 · 추후 변경 미반영)`);
      } catch (err) {
        byosToast(`내보내기 실패: ${err.message || err}`);
      }
    });
    refreshByosUI(false);

    const restore = createRow("되돌리기");
    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "pill-btn";
    resetBtn.id = "settings-reset-btn";
    resetBtn.textContent = "설정 기본값으로";
    resetBtn.addEventListener("click", () => {
      reset();
      container.replaceChildren();
      renderPage(container);
    });
    restore.controls.appendChild(resetBtn);
    extra.card.appendChild(restore.row);

    container.append(basic.details, mapSec.details, calSec.details, extra.details);
  }

  if (window.matchMedia) {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => { if (current.theme === "system") apply(); };
    if (media.addEventListener) media.addEventListener("change", onChange);
  }

  apply();

  // 표준(byos-event-sync-and-list-refresh · byos-app-settings-sync): 로그인 직후 유효 토큰 보유 시 1회 자동 동기화 (폴링 없음)
  if (window.SiteModules && window.SiteModules.Auth && typeof window.SiteModules.Auth.onChange === "function") {
    window.SiteModules.Auth.onChange(() => {
      if (window.SiteModules.Auth.getDriveAuthState && window.SiteModules.Auth.getDriveAuthState() === "ready") {
        void syncByosSettings({ interactive: false });
      }
    });
  }

  return {
    THEMES: THEMES,
    FONT_SCALES: FONT_SCALES,
    FONT_FAMILIES: FONT_FAMILIES,
    RAIL_SIDES: RAIL_SIDES,
    ACCENT_CANDIDATES: ACCENT_CANDIDATES,
    get: get,
    set: set,
    reset: reset,
    apply: apply,
    syncByosSettings: syncByosSettings,
    renderPage: renderPage,
    createThemeButton: createThemeButton
  };
})();
