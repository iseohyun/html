/**
 * @file modules/core/icons.js
 * @module SiteModules.Icons
 * @description 뼈대(레일·헤더·패널)에서 쓰는 선형 아이콘 묶음. 24px 격자, 선 굵기 1.75px, 끝과 모서리는 둥글게.
 *   한 기능에 아이콘 하나, 한 아이콘에 뜻 하나를 지킨다. 그림은 Lucide 아이콘 이름을 따른다.
 *   새 기능의 아이콘은 먼저 ICON_PATHS 에 더한 다음 쓴다.
 *   한 문서에서만 쓰는 아이콘은 그 문서의 스크립트가 register() 로 더한다 (레일 항목·헤더 동작 단추에 쓰기 전에):
 *     SiteModules.Icons.register("map", '<path d="..."/>');   // 24px 격자의 선 그림, 색은 currentColor
 * @exports ensureSprite, html, register
 */

window.SiteModules = window.SiteModules || {};

window.SiteModules.Icons = (function () {
  const SPRITE_ID = "app-icon-sprite";

  // 이름: 기능 (Lucide 이름)
  const ICON_PATHS = {
    // 헤더
    "menu": '<path d="M4 6h16M4 12h16M4 18h16"/>',                                   // 메뉴 (menu)
    "filter": '<path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z"/>',                        // 필터 (filter)
    "share": '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98"/>', // 페이지 공유 (share-2)
    "gear": '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>', // 설정 (settings)
    "chevron-left": '<path d="m15 18-6-6 6-6"/>',                                     // 왼쪽으로 (chevron-left)
    "chevron-right": '<path d="m9 18 6-6-6-6"/>',                                    // 오른쪽으로 (chevron-right)
    "user": '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',          // 로그인 · 계정 (user) — Common GUI 역할 아이콘 i-user
    "log-out": '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>', // 로그아웃 (log-out)
    "x": '<path d="M18 6 6 18M6 6l12 12"/>',                                         // 닫기 (x)
    "maximize": '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',                // 크게 보기 (maximize-2)
    "minimize": '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',                // 원래 크기로 (minimize-2)
    "tack": '<path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>', // 서랍 · 사이드바 고정 (pin · Common GUI i-tack 표준)

    // 레일
    "sitemap": '<path d="M21 12h-8M21 6H8M21 18h-8M3 6v4c0 1.1.9 2 2 2h3M3 10v6c0 1.1.9 2 2 2h3"/>', // 사이트맵 (list-tree)
    "calendar": '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>', // 달력 (calendar)
    "map": '<polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><path d="M9 3v15M15 6v15"/>', // 지도 (map)
    "list": '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',          // 목차 (list)
    "search": '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',           // 검색 (search)
    "info": '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',          // 문서 정보 (info)
    "school": '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0zM22 10v6M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>', // 튜토리얼 (graduation-cap)

    // 그 밖
    "user-plus": '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>', // 친구 추가 (user-plus)
    "bell": '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>', // 알림 (bell)
    "mail": '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>', // 메일 (mail)
    "chat": '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',                             // 채팅 (message-circle)
    "play": '<path d="M6 3l14 9-14 9V3z"/>',                                          // 재생 (play)
    "pause": '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>', // 일시 정지 (pause)
    "plus": '<path d="M5 12h14M12 5v14"/>',                                           // 확대 (plus)
    "minus": '<path d="M5 12h14"/>',                                                  // 축소 (minus)
    "rotate-ccw": '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>', // 처음으로 (rotate-ccw)
    "globe": '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 0 0 18M12 3a14 14 0 0 1 0 18"/>', // 지도 API 보기 (globe)
    "layers": '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>', // 범례 (layers)
    "lock": '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>', // 잠금 (lock)
    "unlock": '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>', // 잠금 해제 (unlock)
    "refresh-cw": '<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/>', // 새로고침 (refresh-cw)
    "download": '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>', // 미리 받기 · 내려받기 (download)
    "trash": '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>', // 삭제 (trash-2)
    "undo-2": '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/>', // 유턴 후 되돌아가기 (undo-2)
    "pin": '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>', // 지도 이동 · 위치 (map-pin · Common GUI i-pin 표준)
    "edit": '<path d="M17 3a2.85 2.85 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5z"/><path d="m15 5 4 4"/>', // 편집 (i-edit 표준)
    "copy": '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>', // 복사 (i-copy 표준)
    "link": '<path d="M9 17H7A5 5 0 0 1 7 7h2M15 7h2a5 5 0 1 1 0 10h-2M8 12h8"/>', // 실시간 링크 연동 (i-link · link-2)
    "unlink": '<path d="M15 7h2a5 5 0 0 1 0 10h-2m-6 0H7A5 5 0 0 1 7 7h2M2 2l20 20"/>', // 링크 끊김 (i-unlink · unlink-2)
    "car": '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>', // 자차 · 승용차 (i-car)
    "bus": '<rect x="4" y="3" width="16" height="15" rx="2"/><path d="M4 11h16M8 18v2M16 18v2M7.5 14.5h.01M16.5 14.5h.01M4 7h16"/>', // 대중교통 · 버스 (i-bus)
    "train": '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M12 3v8M8 21l2-4M16 21l-2-4M8.5 14h.01M15.5 14h.01"/>', // KTX · 기차 (i-train)
    "plane": '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>', // 비행기 (i-plane)
    "locate": '<line x1="2" x2="5" y1="12" y2="12"/><line x1="19" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="5"/><line x1="12" x2="12" y1="19" y2="22"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/>', // 내 위치 (i-locate · locate-fixed)
    "steps": '<path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0zM20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0zM16 17h4M4 13h4"/>', // 도보 · 발자국 (i-steps)
    "bike": '<circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/>', // 자전거 (i-bike)
    "ship": '<path d="M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1 .6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1M19.38 20A11.6 11.6 0 0 0 21 14l-9-4-9 4c0 2.9.94 5.34 2.81 7.76M19 13V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6M12 10v4M12 2v3"/>', // 배 · 선박 (i-ship)
    "bed": '<path d="M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9"/>', // 숙소 (i-bed)
    "home": '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>', // 집 (i-home)
    "reverse": '<path d="M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4"/>', // 역방향 전환 (i-reverse)
    "more": '<circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none"/>', // 더보기 · 빠른 메뉴 (i-more)
    "phone": '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>', // 전화 (i-phone)
    "trail": '<circle cx="5" cy="19" r="2.5" fill="none"/><path d="M7.5 19H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h7.5" stroke-dasharray="2.4 3"/><circle cx="19" cy="5" r="2.5" fill="currentColor"/>', // 발자취 · 이동 수단 토글 (i-trail)
  };

  function symbolMarkup(name) {
    return `<symbol id="i-${name}" viewBox="0 0 24 24">${ICON_PATHS[name]}</symbol>`;
  }

  /** 아이콘 모음(SVG sprite)을 문서에 한 번만 넣는다. */
  function ensureSprite() {
    if (document.getElementById(SPRITE_ID)) return;
    const symbols = Object.keys(ICON_PATHS).map(symbolMarkup).join("");
    const holder = document.createElement("div");
    holder.innerHTML = `<svg id="${SPRITE_ID}" width="0" height="0" style="position:absolute" aria-hidden="true">${symbols}</svg>`;
    document.body.insertBefore(holder.firstChild, document.body.firstChild);
  }

  // 옛 이름 별칭(하위 호환): "map-pin"은 Common GUI 표준 이름 "pin"으로 연결한다.
  const ICON_ALIASES = {
    "map-pin": "pin"
  };

  /**
   * 아이콘 SVG 마크업을 돌려준다.
   * @param {string} name ICON_PATHS 의 이름
   * @param {string} [extraClass] 크기 등 추가 클래스 (예: "ico-sm")
   */
  function html(name, extraClass = "") {
    const resolved = ICON_ALIASES[name] || name;
    if (!ICON_PATHS[resolved]) console.warn(`[Icons] 등록되지 않은 아이콘: ${name}`);
    return `<svg class="ico${extraClass ? " " + extraClass : ""}" aria-hidden="true"><use href="#i-${resolved}"/></svg>`;
  }

  /**
   * 아이콘을 더한다. 문서 스크립트가 자기만 쓰는 아이콘을 등록할 때 쓴다. 이미 있는 이름은 그대로 둔다.
   * @param {string} name 영문 소문자와 숫자, 하이픈으로 된 이름
   * @param {string} pathMarkup <symbol> 안에 들어갈 SVG 도형 마크업 (24px 격자)
   * @returns {boolean} 새로 등록했으면 true
   */
  function register(name, pathMarkup) {
    if (!/^[a-z0-9-]+$/.test(String(name)) || typeof pathMarkup !== "string") {
      console.warn("[Icons] 등록할 수 없는 아이콘입니다:", name);
      return false;
    }
    if (ICON_PATHS[name]) return false;
    ICON_PATHS[name] = pathMarkup;

    // 아이콘 모음이 이미 문서에 있으면 거기에도 더한다 (SVG 이름공간으로 풀리도록 <svg> 로 감싸 파싱한다)
    const sprite = document.getElementById(SPRITE_ID);
    if (sprite) {
      const holder = document.createElement("div");
      holder.innerHTML = `<svg>${symbolMarkup(name)}</svg>`;
      sprite.appendChild(holder.firstChild.firstChild);
    }
    return true;
  }

  return {
    ensureSprite: ensureSprite,
    html: html,
    register: register
  };
})();
