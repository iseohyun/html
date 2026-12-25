/**
 * @file modules/core/header.js
 * @module SiteModules.Header
 * @description 화면 위에 고정되는 헤더. 한 줄에 세 묶음을 둔다:
 *   [메뉴 아이콘][페이지 제목] ── 탭 ── [화면별 동작 단추...][필터][페이지 공유][설정][목차]
 *   목차 단추는 오른쪽 목차 사이드바를 켜고 끄는 토글이다. 동작은 toc.js 가 붙이고, 목차가 없는 화면에서는 숨는다.
 *   탭 줄이 제목과 아이콘에 밀려 다 보이지 않으면 가려진 쪽에 스크롤 버튼이 생기고, 탭 줄을 끌어서도 밀 수 있다.
 *   필터와 화면별 설정은 헤더 바로 아래로 펼쳐지는 같은 자리의 패널이며 한 번에 하나만 열린다.
 *   패널의 내용은 각 화면이 setPanels() 로 등록한다. 필터 아이콘은 등록한 화면에서만 보이고,
 *   설정 아이콘은 어느 화면에나 있으며, 화면별 설정 아래에 「테마」 줄(12개 테마 아이콘)을 두고,
 *   설정 서랍의 가장 아래 행에는 항상 전체 설정으로 가는 「상세 설정으로 →」를 단독 행으로 배치한다(다른 설정 행 안에는 두지 않는다).
 *   테마 단추는 넓은 화면에서 아이콘과 이름, 좁은 화면에서 아이콘만 보이고, 바꾼 테마는 토스트로만 알린다.
 *   화면별 동작 단추(재생/정지 등)는 각 화면이 setActions() 로 등록하고 updateAction() 으로 모양을 바꾼다.
 *   패널과 동작 단추는 다른 문서로 옮길 때 라우터(navigation.js)가 비운다.
 * @requires SiteModules.Icons
 * @exports init, setTitle, setTabs, setPanels, togglePanel, closePanel, setFilterActive, setActions, updateAction, toast, syncMenuSide, setBackButton, setSettingsHidden, setShareVisible
 */

window.SiteModules = window.SiteModules || {};

window.SiteModules.Header = (function () {
  const TOAST_DURATION_MS = 1600;
  const PANEL_KINDS = ["filter", "settings"];
  const GLOBAL_SETTINGS_HREF = "#/settings.html";
  // 탭 줄: 이만큼은 스크롤 끝으로 본다 / 버튼 한 번에 미는 폭(탭 줄 폭 대비) / 끌기로 인정하는 최소 이동
  const TAB_SCROLL_EPSILON_PX = 2;
  const TAB_SCROLL_PAGE_RATIO = 0.7;
  const TAB_DRAG_THRESHOLD_PX = 5;

  let root = null;
  let openKind = null;
  let pendingOpenTimer = null;
  let toastTimer = null;
  let settingsHidden = false;
  const OVERLAY_HANDOFF_MS = 260;

  function handoffDelayMs() {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : OVERLAY_HANDOFF_MS;
  }
  let backTargetHash = null;
  let customShareHandler = null;
  const panels = { filter: null, settings: null };
  // 지금 화면이 등록한 동작 단추: id → button
  const actionButtons = new Map();

  function el(id) {
    return document.getElementById(id);
  }

  /**
   * 헤더를 만든다. 이미 있으면 아무 것도 하지 않는다.
   * @param {{onMenuClick: Function}} options 메뉴 아이콘을 눌렀을 때의 동작(패널/서랍 여닫기)
   */
  function init(options = {}) {
    if (el("app-header")) return;
    const icon = window.SiteModules.Icons.html;

    root = document.createElement("div");
    root.id = "app-header";
    root.className = "app-header";
    root.setAttribute("role", "banner");
    root.innerHTML = `
      <div class="app-topbar">
        <div class="app-header-left">
          <button class="icon-btn" type="button" id="header-menu-btn" aria-label="메뉴" title="메뉴">${icon("menu")}</button>
          <span class="app-page-title" id="header-title"></span>
        </div>
        <div class="app-tabs-wrap">
          <button class="app-tabs-arrow" type="button" id="header-tabs-prev" aria-label="앞쪽 탭 보기" title="앞쪽 탭 보기" hidden>${icon("chevron-left")}</button>
          <nav class="app-tabs" id="header-tabs" aria-label="페이지"></nav>
          <button class="app-tabs-arrow" type="button" id="header-tabs-next" aria-label="뒤쪽 탭 보기" title="뒤쪽 탭 보기" hidden>${icon("chevron-right")}</button>
        </div>
        <div class="app-header-right">
          <button class="icon-btn" type="button" id="header-filter-btn" aria-label="필터" title="필터" aria-expanded="false" aria-controls="header-drop" hidden>${icon("filter")}<span class="filter-dot" id="header-filter-dot" hidden></span></button>
          <span class="pop-wrap">
            <button class="icon-btn" type="button" id="header-share-btn" aria-label="페이지 공유" title="페이지 공유 (주소 복사)" hidden>${icon("share")}</button>
            <span class="app-toast" id="header-toast" role="status" hidden></span>
          </span>
          <button class="icon-btn" type="button" id="header-settings-btn" aria-label="화면 설정" title="화면 설정" aria-expanded="false" aria-controls="header-drop" hidden>${icon("gear")}</button>
          <button class="icon-btn header-back-btn" type="button" id="header-back-btn" aria-label="되돌아가기" title="이전 화면으로 되돌아가기" hidden>${icon("undo-2")}</button>
          <button class="icon-btn" type="button" id="header-toc-btn" aria-label="목차" title="목차" aria-pressed="false" aria-controls="toc-drawer" hidden>${icon("list")}</button>
        </div>
      </div>
      <div class="app-drop" id="header-drop">
        <div class="app-drop-inner">
          <div class="app-drop-content" id="header-drop-content"></div>
        </div>
      </div>
    `;
    document.body.insertBefore(root, document.body.firstChild);

    el("header-menu-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      if (typeof options.onMenuClick === "function") options.onMenuClick();
    });
    el("header-filter-btn").addEventListener("click", () => togglePanel("filter"));
    el("header-settings-btn").addEventListener("click", () => togglePanel("settings"));
    el("header-share-btn").addEventListener("click", () => {
      if (typeof customShareHandler === "function") customShareHandler();
      else sharePage();
    });
    el("header-back-btn").addEventListener("click", () => {
      if (backTargetHash) window.location.hash = backTargetHash;
    });
    bindTabStrip();
    bindAutoHideOnScroll();
    syncMenuSide();

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && openKind) closePanel();
    });
    // 창 크기가 바뀌어 탭 줄의 폭이 달라져도 켜진 탭이 보이게 한다
    window.addEventListener("resize", scrollSelectedTabIntoView);
  }

  /**
   * 헤더 가운데의 탭을 바꾼다. 빈 배열이면 탭을 지운다.
   * 탭은 주소(#...)로 가는 링크라서 눌렀을 때의 화면 전환은 라우터가 맡는다.
   * @param {Array<{label: string, href: string, selected?: boolean}>} tabs
   */
  function setTabs(tabs = []) {
    const nav = el("header-tabs");
    if (!nav) return;
    nav.replaceChildren();

    let selectedTab = null;
    tabs.forEach(tab => {
      const link = document.createElement("a");
      link.className = "app-tab";
      link.setAttribute("role", "tab");
      link.setAttribute("aria-selected", String(!!tab.selected));
      link.href = tab.href;
      link.textContent = tab.label;
      link.title = tab.label;
      if (tab.selected) selectedTab = link;
      nav.appendChild(link);
    });

    scrollSelectedTabIntoView();
  }

  // 탭 줄이 제목과 아이콘에 밀려 다 보이지 않을 때: 가려진 쪽에 스크롤 버튼을 보이고, 탭 줄을 끌어서도 밀 수 있다
  function updateTabArrows() {
    const nav = el("header-tabs");
    const prev = el("header-tabs-prev");
    const next = el("header-tabs-next");
    if (!nav || !prev || !next) return;

    const maxScroll = nav.scrollWidth - nav.clientWidth;
    const isOverflowing = maxScroll > TAB_SCROLL_EPSILON_PX;
    prev.hidden = !isOverflowing || nav.scrollLeft <= TAB_SCROLL_EPSILON_PX;
    next.hidden = !isOverflowing || nav.scrollLeft >= maxScroll - TAB_SCROLL_EPSILON_PX;
    nav.classList.toggle("is-scrollable", isOverflowing);
  }

  function bindTabStrip() {
    const nav = el("header-tabs");
    const prev = el("header-tabs-prev");
    const next = el("header-tabs-next");

    const scrollByPage = (direction) => {
      nav.scrollBy({ left: direction * nav.clientWidth * TAB_SCROLL_PAGE_RATIO, behavior: "smooth" });
    };
    prev.addEventListener("click", () => scrollByPage(-1));
    next.addEventListener("click", () => scrollByPage(1));
    nav.addEventListener("scroll", updateTabArrows, { passive: true });

    // 마우스로 탭 줄을 끌어서 민다 (손가락으로 미는 것은 브라우저가 원래 처리한다)
    let drag = null;
    nav.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      drag = { startX: e.clientX, startScroll: nav.scrollLeft, moved: false };
    });
    window.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const delta = e.clientX - drag.startX;
      if (!drag.moved && Math.abs(delta) < TAB_DRAG_THRESHOLD_PX) return;
      drag.moved = true;
      nav.classList.add("is-dragging");
      nav.scrollLeft = drag.startScroll - delta;
    });
    window.addEventListener("pointerup", () => {
      if (!drag) return;
      const wasDragged = drag.moved;
      drag = null;
      nav.classList.remove("is-dragging");
      // 끌다가 놓은 자리의 탭이 눌리지 않게, 바로 뒤따르는 클릭 한 번만 막는다
      if (wasDragged) {
        const swallow = (clickEvent) => {
          clickEvent.preventDefault();
          clickEvent.stopPropagation();
        };
        nav.addEventListener("click", swallow, { capture: true, once: true });
        setTimeout(() => nav.removeEventListener("click", swallow, { capture: true }), 0);
      }
    });
    // 탭(링크)을 끌 때 브라우저의 링크 끌기가 시작되지 않게 한다
    nav.addEventListener("dragstart", (e) => e.preventDefault());
  }

  // 탭이 넘쳐서 가로로 밀리는 경우, 켜진 탭이 탭 줄의 가운데에 오도록 민다
  function scrollSelectedTabIntoView() {
    const nav = el("header-tabs");
    const selected = nav ? nav.querySelector('.app-tab[aria-selected="true"]') : null;
    updateTabArrows();
    if (!nav || !selected || nav.scrollWidth <= nav.clientWidth) return;

    const navRect = nav.getBoundingClientRect();
    const tabRect = selected.getBoundingClientRect();
    const tabCenter = tabRect.left + tabRect.width / 2;
    const navCenter = navRect.left + navRect.width / 2;
    nav.scrollLeft += tabCenter - navCenter;
    updateTabArrows();
  }

  function setTitle(text) {
    const title = el("header-title");
    if (title) title.textContent = text || "";
  }

  /**
   * 지금 화면의 필터/설정 패널 내용을 등록한다. 넘기지 않은 종류는 아이콘을 숨긴다.
   * @param {{filter?: HTMLElement, settings?: HTMLElement}} nextPanels
   */
  function setPanels(nextPanels = {}) {
    closePanel();
    panels.filter = nextPanels.filter || null;
    // 설정 아이콘은 어느 화면에나 있다: 화면별 설정이 없으면 안내 한 줄, 맨 아래 줄은 전체 설정 링크
    panels.settings = buildSettingsPanel(nextPanels.settings || null);
    PANEL_KINDS.forEach(kind => {
      const btn = el(`header-${kind}-btn`);
      if (btn) btn.hidden = !panels[kind] || (kind === "settings" && settingsHidden);
    });
    setFilterActive(false);
  }

  function buildSettingsPanel(pageSettings) {
    const wrap = document.createElement("div");
    wrap.className = "app-settings-panel";

    if (pageSettings) {
      wrap.appendChild(pageSettings);
    } else {
      const note = document.createElement("p");
      note.className = "app-drop-note";
      note.textContent = "이 화면에만 해당하는 설정은 없습니다.";
      wrap.appendChild(note);
    }

    // 공통 「테마」 줄 (상세설정 이동 버튼은 이 줄에 두지 않고 맨 아래 단독 행에 둔다)
    const footer = document.createElement("div");
    footer.className = "app-drop-foot app-drop-row";
    const label = document.createElement("span");
    label.className = "app-drop-label";
    label.textContent = "테마";
    const line = document.createElement("div");
    line.className = "controls-line";
    const Settings = window.SiteModules && window.SiteModules.Settings;
    // 테마 단추는 전체 설정 페이지와 같은 모양(아이콘 전용). 바꾼 테마는 토스트로만 알린다
    (Settings ? Settings.THEMES : []).forEach(option => {
      const btn = Settings.createThemeButton(option);
      btn.dataset.headerTheme = option.value;
      btn.addEventListener("click", () => {
        Settings.set("theme", option.value);
        syncThemeButtons();
        showToast(option.value === "custom" ? "테마: 사용자 · 세 색은 전체 설정에서 고칩니다" : `테마: ${option.label}`);
      });
      line.appendChild(btn);
    });
    footer.append(label, line);

    // 설정 서랍 가장 아래 행: 항상 「상세 설정으로 →」 단독 행 (Common GUI 표준)
    const detailRow = document.createElement("div");
    detailRow.className = "app-drop-detail-row";
    const link = document.createElement("a");
    link.className = "app-drop-detail";
    link.id = "header-global-settings-link";
    link.href = GLOBAL_SETTINGS_HREF;
    link.textContent = "상세 설정으로 →";
    link.title = "전체 설정 페이지로 이동";
    link.addEventListener("click", closePanel);
    detailRow.appendChild(link);

    wrap.append(footer, detailRow);
    return wrap;
  }

  /** 테마 단추의 눌림을 지금 설정에 맞춘다 (헤더 패널과 전체 설정 페이지의 테마 단추 모두) */
  function syncThemeButtons() {
    const Settings = window.SiteModules && window.SiteModules.Settings;
    if (!Settings) return;
    const theme = Settings.get("theme");
    document.querySelectorAll("[data-header-theme]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.headerTheme === theme)));
    document.querySelectorAll('.set-card [data-setting="theme"]').forEach(b => b.setAttribute("aria-pressed", String(b.dataset.value === theme)));
  }

  function setHeaderHidden(hidden) {
    if (!root) return;
    root.classList.toggle("is-scroll-hidden", !!hidden);
  }

  function showHeader() {
    setHeaderHidden(false);
  }

  // 스크롤 방향에 따른 헤더 자동 숨김(기본 기능): 아래로 스크롤 시 숨기고 위로 스크롤·상단·패널 열림 시 다시 표시
  function bindAutoHideOnScroll() {
    let lastTop = 0;
    let accum = 0;
    const SHOW_TOP_PX = 24;
    const HIDE_START_PX = 64;
    const HIDE_DELTA_PX = 14;
    const SHOW_DELTA_PX = -10;

    const getTop = () => {
      const main = document.getElementById("app-main");
      return main ? main.scrollTop : (window.scrollY || document.documentElement.scrollTop || 0);
    };

    const onScroll = () => {
      const Settings = window.SiteModules && window.SiteModules.Settings;
      if (Settings && typeof Settings.get === "function" && Settings.get("autoHideHeader") === "false") {
        accum = 0;
        setHeaderHidden(false);
        return;
      }

      const top = getTop();
      const delta = top - lastTop;
      lastTop = top;

      const Nav = window.SiteModules && window.SiteModules.Navigation;
      const overlayOpen = !!(Nav && typeof Nav.isOverlayPanelOpen === "function" && Nav.isOverlayPanelOpen());
      if (top <= SHOW_TOP_PX || openKind || overlayOpen) {
        accum = 0;
        setHeaderHidden(false);
        return;
      }

      // 방향이 바뀌면 누적 이동량 초기화
      if ((delta > 0 && accum < 0) || (delta < 0 && accum > 0)) accum = 0;
      accum += delta;

      if (top > HIDE_START_PX && accum >= HIDE_DELTA_PX) {
        setHeaderHidden(true);
        accum = 0;
      } else if (accum <= SHOW_DELTA_PX) {
        setHeaderHidden(false);
        accum = 0;
      }
    };

    // app-main 은 navigation.js 가 window scroll 이벤트를 함께 중계하므로 window 리스너로 통합 감지
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("hashchange", showHeader);
  }

  function openPanelNow(kind) {
    if (!panels[kind]) return;
    showHeader();
    const content = el("header-drop-content");
    content.replaceChildren(panels[kind]);
    if (kind === "settings") syncThemeButtons();   // 전체 설정 페이지에서 바꿨을 수 있다
    openKind = kind;
    el("header-drop").classList.add("is-open");
    PANEL_KINDS.forEach(k => {
      const btn = el(`header-${k}-btn`);
      if (btn) btn.setAttribute("aria-expanded", String(k === kind));
    });
  }

  function togglePanel(kind) {
    if (!panels[kind]) return;
    if (pendingOpenTimer) {
      clearTimeout(pendingOpenTimer);
      pendingOpenTimer = null;
    }
    if (openKind === kind) {
      closePanel();
      return;
    }

    // 미고정(덮기) 사이드 서랍이 열려 있으면 먼저 완전히 닫힌 뒤 드롭다운을 연다(고정 서랍은 유지)
    const Nav = window.SiteModules && window.SiteModules.Navigation;
    if (Nav && typeof Nav.isOverlayPanelOpen === "function" && Nav.isOverlayPanelOpen()) {
      Nav.closeOverlayPanel();
      const delay = handoffDelayMs();
      if (delay > 0) {
        pendingOpenTimer = setTimeout(() => {
          pendingOpenTimer = null;
          openPanelNow(kind);
        }, delay);
        return;
      }
    }

    openPanelNow(kind);
  }

  function closePanel() {
    if (pendingOpenTimer) {
      clearTimeout(pendingOpenTimer);
      pendingOpenTimer = null;
    }
    if (!openKind) return;
    openKind = null;
    const drop = el("header-drop");
    if (drop) drop.classList.remove("is-open");
    PANEL_KINDS.forEach(k => {
      const btn = el(`header-${k}-btn`);
      if (btn) btn.setAttribute("aria-expanded", "false");
    });
  }

  function isPanelOpen() {
    return !!openKind;
  }

  /** 필터가 걸려 있으면 필터 아이콘에 점을 찍는다. */
  function setFilterActive(isActive) {
    const dot = el("header-filter-dot");
    if (dot) dot.hidden = !isActive;
  }

  // 동작 단추의 아이콘 · 이름 · 눌림 상태 · 사용 가능 여부를 맞춘다 (넘기지 않은 값은 그대로 둔다)
  function applyActionState(button, state) {
    if (state.icon !== undefined) button.innerHTML = window.SiteModules.Icons.html(state.icon);
    if (state.label !== undefined) {
      button.setAttribute("aria-label", state.label);
      button.title = state.label;
    }
    if (state.pressed !== undefined) {
      // 켜고 끄는 단추가 아니면(null) 눌림 표시를 아예 없앤다
      if (state.pressed === null) button.removeAttribute("aria-pressed");
      else button.setAttribute("aria-pressed", String(!!state.pressed));
    }
    if (state.disabled !== undefined) button.disabled = !!state.disabled;
  }

  /**
   * 지금 화면의 동작 단추를 바꾼다. 필터/공유/설정 아이콘 앞에 넘긴 순서대로 놓인다. 빈 배열이면 모두 지운다.
   * 다른 문서로 옮기면 라우터가 비우므로, 문서 스크립트는 자기 화면이 그려질 때마다 등록한다.
   * @param {Array<{id: string, icon: string, label: string, pressed?: boolean, disabled?: boolean,
   *   onClick?: (event: MouseEvent, button: HTMLButtonElement) => void}>} actions
   *   icon 은 SiteModules.Icons 의 이름. pressed 를 주면 켜고 끄는 단추(aria-pressed)가 된다.
   */
  function setActions(actions = []) {
    actionButtons.forEach(button => button.remove());
    actionButtons.clear();

    const anchor = el("header-filter-btn");
    if (!anchor || !Array.isArray(actions)) return;

    actions.forEach(action => {
      if (!action || !action.id || actionButtons.has(action.id)) {
        console.warn("[Header] id 가 없거나 겹치는 동작 단추를 건너뜁니다:", action);
        return;
      }
      const button = document.createElement("button");
      button.type = "button";
      button.className = "icon-btn header-action";
      button.id = `header-action-${action.id}`;
      applyActionState(button, action);
      if (typeof action.onClick === "function") {
        button.addEventListener("click", (event) => action.onClick(event, button));
      }
      anchor.parentNode.insertBefore(button, anchor);
      actionButtons.set(action.id, button);
    });
  }

  /**
   * 동작 단추 하나의 모양을 바꾼다. (예: 재생 ↔ 일시 정지)
   * @param {string} id setActions 에 넘긴 id
   * @param {{icon?: string, label?: string, pressed?: boolean|null, disabled?: boolean}} patch 바꿀 값만 넘긴다
   * @returns {boolean} 그런 단추가 없으면 false
   */
  function updateAction(id, patch = {}) {
    const button = actionButtons.get(id);
    if (!button) return false;
    applyActionState(button, patch);
    return true;
  }

  /** 헤더 오른쪽 아래의 토스트에 한 줄을 띄운다. 사라지기 전에 새 글이 오면 바꿔 쓰고 시간을 다시 잰다 (screen.md 「토스트」) */
  function showToast(message) {
    const toast = el("header-toast");
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, TOAST_DURATION_MS);
  }

  async function sharePage() {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      showToast("주소를 복사했습니다");
    } catch (err) {
      console.warn("[Header] 주소 복사 실패:", err);
      showToast("복사하지 못했습니다");
    }
  }

  /** 레일 위치(data-rail-side)에 맞춰 헤더 메뉴 아이콘(☰)을 왼쪽 끝 또는 오른쪽 끝으로 옮긴다. */
  function syncMenuSide() {
    const menuBtn = el("header-menu-btn");
    if (!menuBtn || !root) return;
    const isRight = document.documentElement.getAttribute("data-rail-side") === "right";
    const target = root.querySelector(isRight ? ".app-header-right" : ".app-header-left");
    if (!target) return;
    if (isRight) target.appendChild(menuBtn);
    else target.insertBefore(menuBtn, target.firstChild);
  }

  /** 세팅 화면일 때 상단 헤더의 설정 아이콘(톱니)을 숨기거나 다시 보인다. */
  function setSettingsHidden(hidden) {
    settingsHidden = !!hidden;
    if (settingsHidden && openKind === "settings") closePanel();
    const btn = el("header-settings-btn");
    if (btn) btn.hidden = settingsHidden || !panels.settings;
  }

  /** 세팅 화면일 때 이전 화면(세팅이 아닌 화면)으로 돌아가는 헤더 버튼을 보이거나 숨긴다. */
  function setBackButton(targetHash) {
    backTargetHash = targetHash || null;
    const btn = el("header-back-btn");
    if (btn) btn.hidden = !backTargetHash;
  }

  /** 페이지 공유 아이콘은 기본적으로 숨기며, 사이트가 지정한 화면(또는 일정 화면)에서만 노출한다 (Common GUI 표준). */
  function setShareVisible(visible) {
    const btn = el("header-share-btn");
    if (btn) btn.hidden = !visible;
  }

  /** 일정 등 특정 화면이 헤더 공유 버튼의 동작을 직접 지정한다 (화면 이탈 시 null로 해제). */
  function setShareHandler(fn, label) {
    customShareHandler = typeof fn === "function" ? fn : null;
    const btn = el("header-share-btn");
    if (btn) {
      const title = label || (customShareHandler ? "일정 공유" : "페이지 공유 (주소 복사)");
      btn.title = title;
      btn.setAttribute("aria-label", customShareHandler ? "일정 공유" : "페이지 공유");
    }
  }

  return {
    init: init,
    setTitle: setTitle,
    setTabs: setTabs,
    setPanels: setPanels,
    togglePanel: togglePanel,
    closePanel: closePanel,
    isPanelOpen: isPanelOpen,
    showHeader: showHeader,
    setFilterActive: setFilterActive,
    setActions: setActions,
    updateAction: updateAction,
    toast: showToast,
    syncMenuSide: syncMenuSide,
    setBackButton: setBackButton,
    setSettingsHidden: setSettingsHidden,
    setShareVisible: setShareVisible,
    setShareHandler: setShareHandler
  };
})();
