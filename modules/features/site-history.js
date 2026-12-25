/**
 * @file modules/features/site-history.js
 * @module SiteModules.UpdateLog
 * @description 홈 화면의 변경 이력(달력 보기 / 리스트 보기): changelog.json/holidays.json을 불러와 달력·필터·상세 팝업을 렌더링한다.
 * @requires SiteModules.Header (달력의 필터와 화면별 설정을 헤더 패널에 등록)
 * @exports getUpdateList, clearUpdateList, toggle
 */

window.SiteModules = window.SiteModules || {};

window.SiteModules.UpdateLog = (function () {
  const DEFAULT_YEARS = [2026, 2025, 2024];
  // Event(개인 일정)는 로그인했을 때만 보인다 (isEventVisible)
  const DEFAULT_ENVS = ['iseohyun.com', 'App', 'Video', 'Event'];
  const EVENT_ENV = 'Event';
  // 예전 환경 이름 → 지금 이름 (changelog.json에 옛 값이 남아 있어도 App으로 묶는다)
  const LEGACY_ENV_MAP = { 'WebApp': 'App', 'Android': 'App', 'Desktop': 'App' };
  const DEFAULT_TYPES = ['Add', 'Changed', 'Fixed', 'Deleted'];
  const DEFAULT_SEARCH_TARGETS = ['title', 'content', 'category'];

  let filterState = {
    years: [...DEFAULT_YEARS],
    envs: [...DEFAULT_ENVS],
    types: [...DEFAULT_TYPES],
    searchText: '',
    searchTargets: [...DEFAULT_SEARCH_TARGETS],
    hasUserFiltered: false
  };

  // 달력의 보기 방식: 'year'(잔디) | 'calendar'(달력) | 'list'(리스트)
  let currentView = 'year';
  // 리스트 보기 설정. 저장 키 끝의 판 번호는 저장 모양이 바뀌면 올린다.
  const LIST_SETTINGS_KEY = 'iseohyun_home_list_settings_v1';
  const LIST_VIEWS = ['table', 'card'];
  const LIST_SORTS = ['desc', 'asc'];
  let listSettings = loadListSettings();

  // 잔디(1년 보기) 설정: 요일표시 · 월 표시(체크 해제 시 숫자만) · 휴일표시
  const YEAR_SETTINGS_KEY = 'iseohyun_year_settings_v1';
  let yearSettings = loadYearSettings();
  let yearResizeBound = false;
  let lastYearIsMobile = null;

  let cachedUpdates = null;
  let cachedHierarchy = null;
  let cachedHolidays = new Map();

  function buildHolidayMap(rawData) {
    const map = new Map();
    if (!rawData || typeof rawData !== 'object') return map;
    Object.entries(rawData).forEach(([key, val]) => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
        const list = Array.isArray(val) ? val : [String(val)];
        map.set(key, list.filter(Boolean));
      } else if (val && typeof val === 'object' && !Array.isArray(val)) {
        Object.entries(val).forEach(([dateKey, names]) => {
          if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
            const list = Array.isArray(names) ? names : [String(names)];
            map.set(dateKey, list.filter(Boolean));
          }
        });
      }
    });
    return map;
  }

  const daysOfWeek = ['일', '월', '화', '수', '목', '금', '토'];

  const ENV_CLASS_MAP = {
    'iseohyun.com': 'env-iseohyun',
    'App': 'env-app',
    'Video': 'env-video',
    'Event': 'env-event'
  };

  const PREVIEW_LABEL = '미리보기';

  // Event 환경은 로그인한 사람에게만 보인다
  function isEventVisible() {
    const Auth = window.SiteModules.Auth;
    return !!(Auth && typeof Auth.isSignedIn === 'function' && Auth.isSignedIn());
  }

  // 미리보기(예정·진행 중) 항목인지
  function isPreviewItem(item) {
    return !!(item && typeof item === 'object' && item.preview === true);
  }

  const TYPE_CLASS_MAP = {
    'Add': 'type-add',
    'Changed': 'type-changed',
    'Fixed': 'type-fixed',
    'Deleted': 'type-deleted'
  };

  const TYPE_BADGE_MAP = {
    'Add': { emoji: '✨', label: 'Add' },
    'Changed': { emoji: '♻️', label: 'Changed' },
    'Fixed': { emoji: '🐛', label: 'Fixed' },
    'Deleted': { emoji: '🔥', label: 'Deleted' }
  };

  // 점 달력 펼침 패널의 높이 전환 시간(ms). index.html의 .cal-day-detail-anim transition 값과 같아야 한다.
  const DAY_DETAIL_ANIMATION_MS = 250;

  let bgAlphaPercent = 25;
  let titleFontSizePx = 9;
  let contentFontSizePx = 8;
  try {
    const savedPct = parseInt(localStorage.getItem('cal_env_bg_percent_v2') || '25', 10);
    if (!isNaN(savedPct) && savedPct >= 5 && savedPct <= 100) {
      bgAlphaPercent = savedPct;
    }
    const savedTitlePx = parseInt(localStorage.getItem('cal_title_font_size_px_v2') || '9', 10);
    if (!isNaN(savedTitlePx) && savedTitlePx >= 1 && savedTitlePx <= 24) {
      titleFontSizePx = savedTitlePx;
    }
    const savedContentPx = parseInt(localStorage.getItem('cal_content_font_size_px_v2') || '8', 10);
    if (!isNaN(savedContentPx) && savedContentPx >= 1 && savedContentPx <= 22) {
      contentFontSizePx = savedContentPx;
    }
  } catch (e) {}

  function applyBgAlphaPercent(pct) {
    bgAlphaPercent = Math.max(5, Math.min(100, Number(pct) || 25));
    document.documentElement.style.setProperty('--cal-env-bg-alpha', (bgAlphaPercent / 100).toFixed(2));
    try {
      localStorage.setItem('cal_env_bg_percent_v2', String(bgAlphaPercent));
    } catch (e) {}
  }

  function applyTitleFontSizePx(px) {
    titleFontSizePx = Math.max(1, Math.min(24, Number(px) || 9));
    // 브라우저 최소 글꼴 크기 제한(10px~12px)을 우회하기 위해 12px 미만은 기준 12px + zoom 비율로 렌더링
    if (titleFontSizePx < 12) {
      document.documentElement.style.setProperty('--cal-title-font-size', '12px');
      document.documentElement.style.setProperty('--cal-title-zoom', (titleFontSizePx / 12).toFixed(4));
    } else {
      document.documentElement.style.setProperty('--cal-title-font-size', `${titleFontSizePx}px`);
      document.documentElement.style.setProperty('--cal-title-zoom', '1');
    }
    try {
      localStorage.setItem('cal_title_font_size_px_v2', String(titleFontSizePx));
    } catch (e) {}
  }

  function applyContentFontSizePx(px) {
    contentFontSizePx = Math.max(1, Math.min(22, Number(px) || 8));
    if (contentFontSizePx < 12) {
      document.documentElement.style.setProperty('--cal-content-font-size', '12px');
      document.documentElement.style.setProperty('--cal-content-zoom', (contentFontSizePx / 12).toFixed(4));
    } else {
      document.documentElement.style.setProperty('--cal-content-font-size', `${contentFontSizePx}px`);
      document.documentElement.style.setProperty('--cal-content-zoom', '1');
    }
    try {
      localStorage.setItem('cal_content_font_size_px_v2', String(contentFontSizePx));
    } catch (e) {}
  }

  applyBgAlphaPercent(bgAlphaPercent);
  applyTitleFontSizePx(titleFontSizePx);
  applyContentFontSizePx(contentFontSizePx);

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function parseDateString(dateStr) {
    if (!dateStr) return new Date();
    if (dateStr instanceof Date) {
      return new Date(dateStr.getFullYear(), dateStr.getMonth(), dateStr.getDate());
    }
    const parts = String(dateStr).trim().split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      return new Date(year, month, day);
    }
    const d = new Date(dateStr);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function toDateKey(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatDateWithDay(dateStr) {
    const d = parseDateString(dateStr);
    const dayName = daysOfWeek[d.getDay()];
    return `${toDateKey(d)} (${dayName})`;
  }

  // 여러 날 일정의 끝날(endDate)은 첫날보다 뒤이고 MAX_EVENT_SPAN_DAYS일 안일 때만 받는다(잘못 적어도 달력이 끝없이 늘지 않게)
  const MAX_EVENT_SPAN_DAYS = 62;
  const DAY_MS = 24 * 60 * 60 * 1000;
  function parseEndDate(entry, startDate) {
    if (!entry || typeof entry !== 'object' || !entry.endDate) return null;
    const end = parseDateString(entry.endDate);
    const spanDays = Math.round((end.getTime() - startDate.getTime()) / DAY_MS);
    if (!(spanDays > 0 && spanDays <= MAX_EVENT_SPAN_DAYS)) {
      console.warn(`[UpdateLog] endDate를 무시하고 첫날에만 표시합니다: ${entry.date} ~ ${entry.endDate}`);
      return null;
    }
    return end;
  }

  // 일정이 놓이는 날짜 칸: 하루 일정은 그날, 여러 날 일정은 첫날부터 끝날까지
  function eventDayKeys(ev) {
    if (!ev.endDateObj) return [ev.dateKey];
    const keys = [];
    for (let day = ev.dateObj; day <= ev.endDateObj; day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)) {
      keys.push(toDateKey(day));
    }
    return keys;
  }

  // 일정 날짜 글: 여러 날 일정은 「2026-12-10 (목) ~ 12-15 (화)」(해가 바뀌면 끝날에도 연도)
  function formatEventDate(ev) {
    const start = formatDateWithDay(ev.dateObj);
    if (!ev.endDateObj) return start;
    const end = formatDateWithDay(ev.endDateObj);
    return `${start} ~ ${ev.endDateObj.getFullYear() === ev.dateObj.getFullYear() ? end.slice(5) : end}`;
  }

  // 플랜즈(plans.iseohyun.com)의 플랜 주소면 상세 창 단추를 「플랜즈에서 보기」로 보인다
  const PLANS_ORIGIN = 'https://plans.iseohyun.com';
  function isPlansLink(url) {
    return url === PLANS_ORIGIN || url.startsWith(PLANS_ORIGIN + '/');
  }

  // 분류(type) 정규화 -> 'Add' | 'Changed' | 'Fixed' | 'Deleted'
  function normalizeTypeKey(item) {
    if (typeof item === 'string') {
      if (item.includes('[신규]') || item.includes('[추가]')) return 'Add';
      if (item.includes('[bugfix]') || item.includes('[개선]')) return 'Fixed';
      if (item.includes('[삭제]')) return 'Deleted';
      return 'Changed';
    }
    const t = String(item.type || 'Changed').toLowerCase();
    if (t === 'added' || t === 'add' || t === 'new') return 'Add';
    if (t === 'fixed' || t === 'bugfix') return 'Fixed';
    if (t === 'removed' || t === 'deleted' || t === 'delete') return 'Deleted';
    return 'Changed';
  }

  // 환경(env) 정규화 -> 배열 반환 (예: ['App'] 또는 ['App', 'Video']). 옛 이름은 LEGACY_ENV_MAP으로 바꾼다.
  function normalizeEnvList(item) {
    if (!item || typeof item === 'string') return ['iseohyun.com'];
    let raw = [];
    if (Array.isArray(item.env) && item.env.length > 0) {
      raw = item.env;
    } else if (typeof item.env === 'string' && item.env.trim() !== '') {
      raw = [item.env.trim()];
    }
    if (raw.length > 0) {
      return [...new Set(raw.map(e => LEGACY_ENV_MAP[e] || e))];
    }
    const pPath = item.projectPath || '';
    if (pPath.includes('youtube.com')) return ['Video'];
    if (pPath.startsWith('/small-project/') || pPath.startsWith('http')) return ['App'];
    return ['iseohyun.com'];
  }

  // 계층 경로 찾기 함수
  function findPath(hierarchy, title, currentPath = '') {
    if (!hierarchy || !title) return null;
    const cleanTitle = title.replace(/\s*\(\s*v\d+(?:\.\d+)*\s*\)/gi, '');
    const titles = cleanTitle.split('>');
    let path = currentPath;

    for (const currentTitle of titles) {
      let found = false;

      for (const item of hierarchy) {
        if (item.주제 === currentTitle.trim()) {
          path = window.SiteModules.Hierarchy.resolveDirs(path, item.디렉토리);

          if (item.목록) {
            hierarchy = item.목록;
            found = true;
            break;
          } else {
            const fileName = Object.prototype.hasOwnProperty.call(item, '파일명') ? item.파일명 : 'index.html';
            return '/' + (path + fileName).replace(/^\/+/, '');
          }
        }
      }

      if (!found) {
        return null;
      }
    }

    return '/' + path.replace(/^\/+/, '');
  }

  // 개별 이벤트가 현재 필터 조건에 부합하는지 검사
  function matchesEventFilter(ev) {
    // 1. 연도 필터
    if (!filterState.years.includes(ev.year)) {
      return false;
    }

    // 2. 환경 필터 (복수 선택). 로그아웃 상태에서는 Event 환경을 고른 것으로 치지 않는다.
    const showEvent = isEventVisible();
    const hasEnvMatch = ev.envs.some(e => filterState.envs.includes(e) && (e !== EVENT_ENV || showEvent));
    if (!hasEnvMatch) {
      return false;
    }

    // 3. 분류 필터 (복수 선택)
    if (!filterState.types.includes(ev.typeKey)) {
      return false;
    }

    // 4. 검색어 필터
    const query = filterState.searchText.trim().toLowerCase();
    if (query.length > 0) {
      if (filterState.searchTargets.length === 0) {
        return false;
      }
      const item = ev.raw;
      const titleStr = (typeof item === 'string' ? item : (item.projectName || '')).toLowerCase();
      const contentStr = (typeof item === 'string' ? '' : `${item.summary || ''} ${item.detail || ''}`).toLowerCase();
      const categoryStr = `${ev.envs.join(' ')} ${ev.typeKey} ${item.type || ''} ${item.projectPath || ''}`.toLowerCase();

      let matchedQuery = false;
      if (filterState.searchTargets.includes('title') && titleStr.includes(query)) {
        matchedQuery = true;
      }
      if (!matchedQuery && filterState.searchTargets.includes('content') && contentStr.includes(query)) {
        matchedQuery = true;
      }
      if (!matchedQuery && filterState.searchTargets.includes('category') && categoryStr.includes(query)) {
        matchedQuery = true;
      }
      if (!matchedQuery) {
        return false;
      }
    }

    return true;
  }

  function ensureDetailModal() {
    let modal = document.getElementById('changelog-detail-modal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'changelog-detail-modal';
    modal.className = 'cal-modal-overlay';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = `
      <div class="cal-modal-card">
        <div class="cal-modal-header">
          <div class="cal-modal-meta" id="cal-modal-meta"></div>
          <button type="button" class="cal-modal-close" id="cal-modal-close" title="닫기 (ESC)">&times;</button>
        </div>
        <div class="cal-modal-body" id="cal-modal-body"></div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeBtn = modal.querySelector('#cal-modal-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        modal.classList.remove('active');
      });
    }

    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.classList.remove('active');
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal.classList.contains('active')) {
        modal.classList.remove('active');
      }
    });

    return modal;
  }

  /** changelog.json의 blog: "https://…" 또는 { url, label }. http(s) 주소만 받는다 */
  function normalizeBlog(blog) {
    const raw = typeof blog === 'string' ? { url: blog } : (blog && typeof blog === 'object' ? blog : null);
    if (!raw || typeof raw.url !== 'string' || !/^https?:\/\//i.test(raw.url)) return null;
    return { url: raw.url, label: typeof raw.label === 'string' && raw.label ? raw.label : '업데이트 소식 (블로그)' };
  }

  /** changelog.json의 images: ["/source/…"] 또는 [{ src, alt }]. 사이트 안 경로나 https 주소만 받는다 */
  function normalizeImages(images) {
    if (!Array.isArray(images)) return [];
    return images.map(img => (typeof img === 'string' ? { src: img, alt: '' } : img))
      .filter(img => img && typeof img.src === 'string' && (/^\/(?!\/)/.test(img.src) || /^https:\/\//i.test(img.src)))
      .map(img => ({ src: img.src, alt: typeof img.alt === 'string' ? img.alt : '' }));
  }

  function openEventDetailPopup(ev, hierarchy) {
    const modal = ensureDetailModal();
    const metaEl = modal.querySelector('#cal-modal-meta');
    const bodyEl = modal.querySelector('#cal-modal-body');

    const item = ev.raw;
    const typeKey = ev.typeKey;
    const badgeClassMap = { Add: 'added', Changed: 'changed', Fixed: 'fixed', Deleted: 'removed' };
    const iconMap = { Add: '✨', Changed: '♻️', Fixed: '🐛', Deleted: '🔥' };
    const labelMap = { Add: '추가 (Add)', Changed: '수정 (Changed)', Fixed: '개선 (Fixed)', Deleted: '삭제 (Deleted)' };

    const badgeClass = badgeClassMap[typeKey] || 'changed';
    const envBadgesHtml = ev.envs.map(envName => {
      const envCls = ENV_CLASS_MAP[envName] || 'env-iseohyun';
      return `<span class="cal-modal-env-badge ${envCls}">${escapeHtml(envName)}</span>`;
    }).join('');

    const badgeHtml = `<span class="changelog-badge ${badgeClass}">${iconMap[typeKey]} ${labelMap[typeKey]}</span>`;
    const previewHtml = ev.isPreview ? `<span class="cal-preview-badge">${PREVIEW_LABEL}</span>` : '';
    const dateHtml = `<span class="cal-modal-date">${escapeHtml(formatEventDate(ev))}</span>`;
    metaEl.innerHTML = `${badgeHtml}${previewHtml}${envBadgesHtml}${dateHtml}`;

    const projectName = item.projectName || '업데이트';
    const verHtml = item.version ? `<span class="cal-modal-version">v${escapeHtml(item.version)}</span>` : '';
    const summaryText = item.summary || '';
    const detailText = item.detail || item.summary || '';

    const resolvedPath = item.projectPath || findPath(hierarchy, projectName);
    // 상세 보기 전용: 업데이트 소식 글(blog)과 화면 그림(images, 최대 2장). 달력·목록에는 summary만 보인다
    const blog = normalizeBlog(item.blog);
    const images = normalizeImages(item.images).slice(0, 2);
    const blogBtnHtml = blog ? `
            <a class="cal-modal-link-btn is-secondary" href="${escapeHtml(blog.url)}" target="_blank" rel="noopener noreferrer">
              <span>${escapeHtml(blog.label)}</span>
              <span class="material-symbols-outlined" style="font-size:17px;">article</span>
            </a>` : '';
    const imagesHtml = images.length ? `
        <div class="cal-modal-detail-section">
          <div class="cal-modal-detail-label">화면</div>
          <div class="cal-modal-shots">
            ${images.map(img => `
              <a class="cal-modal-shot" href="${escapeHtml(img.src)}" target="_blank" rel="noopener" title="크게 보기">
                <img src="${escapeHtml(img.src)}" alt="${escapeHtml(img.alt)}" loading="lazy">
                ${img.alt ? `<span class="cal-modal-shot-cap">${escapeHtml(img.alt)}</span>` : ''}
              </a>`).join('')}
          </div>
        </div>` : '';
    let actionHtml = blogBtnHtml ? `<div class="cal-modal-actions">${blogBtnHtml}</div>` : '';
    if (resolvedPath) {
      const isExternal = resolvedPath.startsWith('http://') || resolvedPath.startsWith('https://');
      if (isExternal) {
        actionHtml = `
          <div class="cal-modal-actions">${blogBtnHtml}
            <a class="cal-modal-link-btn" href="${escapeHtml(resolvedPath)}" target="_blank" rel="noopener noreferrer">
              <span>${isPlansLink(resolvedPath) ? '플랜즈에서 보기' : '사이트 / 저장소 바로가기'}</span>
              <span class="material-symbols-outlined" style="font-size:17px;">open_in_new</span>
            </a>
          </div>
        `;
      } else {
        actionHtml = `
          <div class="cal-modal-actions">${blogBtnHtml}
            <a class="cal-modal-link-btn" href="${escapeHtml(resolvedPath)}" id="cal-modal-internal-link">
              <span>해당 페이지로 이동</span>
              <span class="material-symbols-outlined" style="font-size:17px;">arrow_forward</span>
            </a>
          </div>
        `;
      }
    }

    const formattedDetail = escapeHtml(detailText).replace(/\n/g, '<br>');
    const titleColorClass = TYPE_CLASS_MAP[typeKey] || 'type-changed';

    bodyEl.innerHTML = `
      <div class="cal-modal-title-row">
        <h3 class="cal-modal-title ${titleColorClass}">${escapeHtml(projectName)}</h3>
        ${verHtml}
      </div>
      ${summaryText ? `<div class="cal-modal-summary">${escapeHtml(summaryText)}</div>` : ''}
      ${formattedDetail && formattedDetail !== escapeHtml(summaryText) ? `
        <div class="cal-modal-detail-section">
          <div class="cal-modal-detail-label">상세 내용</div>
          <div class="cal-modal-detail-box">${formattedDetail}</div>
        </div>
      ` : ''}
      ${imagesHtml}
      ${actionHtml}
    `;

    const internalLink = bodyEl.querySelector('#cal-modal-internal-link');
    if (internalLink) {
      internalLink.addEventListener('click', () => {
        modal.classList.remove('active');
      });
    }

    modal.classList.add('active');
  }

  // 달력의 필터와 화면별 설정을 만들어 헤더 패널(필터 아이콘 / 설정 아이콘)에 등록한다
  function buildHeaderPanels(targetId) {
    const filterContent = document.createElement('div');
    filterContent.className = 'cal-filter-content';
    const settingsContent = document.createElement('div');
    settingsContent.className = 'cal-filter-content';

    filterContent.innerHTML = `
        <table class="cal-filter-table">
          <tbody>
            <tr>
              <th>연도</th>
              <td>
                <div class="cal-filter-options">
                  <label class="cal-filter-chip">
                    <input type="checkbox" name="cal-year" value="2026" checked>
                    <span>2026</span>
                  </label>
                  <label class="cal-filter-chip">
                    <input type="checkbox" name="cal-year" value="2025" checked>
                    <span>2025</span>
                  </label>
                  <label class="cal-filter-chip">
                    <input type="checkbox" name="cal-year" value="2024" checked>
                    <span>2024</span>
                  </label>
                </div>
              </td>
            </tr>
            <tr>
              <th>환경</th>
              <td>
                <div class="cal-filter-options">
                  <label class="cal-filter-chip env-chip env-iseohyun">
                    <input type="checkbox" name="cal-env" value="iseohyun.com" checked>
                    <span>iseohyun.com</span>
                  </label>
                  <label class="cal-filter-chip env-chip env-app">
                    <input type="checkbox" name="cal-env" value="App" checked>
                    <span>App</span>
                  </label>
                  <label class="cal-filter-chip env-chip env-video">
                    <input type="checkbox" name="cal-env" value="Video" checked>
                    <span>Video</span>
                  </label>
                  <label class="cal-filter-chip env-chip env-event" data-env-chip="Event"${isEventVisible() ? '' : ' hidden'}>
                    <input type="checkbox" name="cal-env" value="Event" checked>
                    <span>Event</span>
                  </label>
                </div>
              </td>
            </tr>
            <tr>
              <th>분류</th>
              <td>
                <div class="cal-filter-options">
                  <label class="cal-filter-chip type-chip">
                    <input type="checkbox" name="cal-type" value="Add" checked>
                    <span class="cal-filter-type-emoji">✨</span>
                    <span class="type-add">Add</span>
                  </label>
                  <label class="cal-filter-chip type-chip">
                    <input type="checkbox" name="cal-type" value="Changed" checked>
                    <span class="cal-filter-type-emoji">♻️</span>
                    <span class="type-changed">Changed</span>
                  </label>
                  <label class="cal-filter-chip type-chip">
                    <input type="checkbox" name="cal-type" value="Fixed" checked>
                    <span class="cal-filter-type-emoji">🐛</span>
                    <span class="type-fixed">Fixed</span>
                  </label>
                  <label class="cal-filter-chip type-chip">
                    <input type="checkbox" name="cal-type" value="Deleted" checked>
                    <span class="cal-filter-type-emoji">🔥</span>
                    <span class="type-deleted">Deleted</span>
                  </label>
                </div>
              </td>
            </tr>
            <tr>
              <th>검색</th>
              <td>
                <div class="cal-filter-options cal-search-options">
                  <input type="text" id="cal-search-input" class="cal-search-input" placeholder="검색어 입력..." autocomplete="off">
                  <label class="cal-filter-chip">
                    <input type="checkbox" name="cal-search-target" value="title" checked>
                    <span>제목</span>
                  </label>
                  <label class="cal-filter-chip">
                    <input type="checkbox" name="cal-search-target" value="content" checked>
                    <span>내용</span>
                  </label>
                  <label class="cal-filter-chip">
                    <input type="checkbox" name="cal-search-target" value="category" checked>
                    <span>분류</span>
                  </label>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
    `;

    settingsContent.innerHTML = `
        <table class="cal-filter-table cal-settings-table">
          <tbody>
            <tr>
              <th>배경농도</th>
              <td>
                <div class="cal-settings-wrap">
                  <input type="range" id="cal-bg-alpha-slider" class="cal-bg-slider" min="5" max="100" step="1" value="${bgAlphaPercent}">
                  <span id="cal-bg-alpha-label" class="cal-bg-percent-label">${bgAlphaPercent}%</span>
                </div>
              </td>
            </tr>
            <tr>
              <th>제목크기</th>
              <td>
                <div class="cal-settings-wrap">
                  <input type="range" id="cal-title-size-slider" class="cal-bg-slider" min="1" max="24" step="1" value="${titleFontSizePx}">
                  <span id="cal-title-size-label" class="cal-bg-percent-label">${titleFontSizePx}px</span>
                </div>
              </td>
            </tr>
            <tr>
              <th>내용크기</th>
              <td>
                <div class="cal-settings-wrap">
                  <input type="range" id="cal-content-size-slider" class="cal-bg-slider" min="1" max="22" step="1" value="${contentFontSizePx}">
                  <span id="cal-content-size-label" class="cal-bg-percent-label">${contentFontSizePx}px</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
    `;

    if (currentView === 'list') buildListSettings(settingsContent, targetId);
    else if (currentView === 'year') buildYearSettings(settingsContent, targetId);

    window.SiteModules.Header.setPanels({ filter: filterContent, settings: settingsContent });

    // 기본값에서 하나라도 벗어나 있으면 필터가 걸린 것으로 본다
    function isFilterApplied() {
      return filterState.years.length !== DEFAULT_YEARS.length
        || filterState.envs.length !== DEFAULT_ENVS.length
        || filterState.types.length !== DEFAULT_TYPES.length
        || filterState.searchTargets.length !== DEFAULT_SEARCH_TARGETS.length
        || filterState.searchText.trim() !== '';
    }

    function syncFilterStateAndRender() {
      const checkedYears = Array.from(filterContent.querySelectorAll('input[name="cal-year"]:checked'))
        .map(el => parseInt(el.value, 10));
      const checkedEnvs = Array.from(filterContent.querySelectorAll('input[name="cal-env"]:checked'))
        .map(el => el.value);
      const checkedTypes = Array.from(filterContent.querySelectorAll('input[name="cal-type"]:checked'))
        .map(el => el.value);
      const checkedTargets = Array.from(filterContent.querySelectorAll('input[name="cal-search-target"]:checked'))
        .map(el => el.value);
      const searchInput = filterContent.querySelector('#cal-search-input');

      filterState.years = checkedYears;
      filterState.envs = checkedEnvs;
      filterState.types = checkedTypes;
      filterState.searchTargets = checkedTargets;
      filterState.searchText = searchInput ? searchInput.value : '';
      filterState.hasUserFiltered = true;
      window.SiteModules.Header.setFilterActive(isFilterApplied());

      renderCurrentView(targetId);
    }

    filterContent.querySelectorAll('input[type="checkbox"]').forEach(chk => {
      chk.addEventListener('change', syncFilterStateAndRender);
    });

    const searchInput = filterContent.querySelector('#cal-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', syncFilterStateAndRender);
    }

    const bgSlider = settingsContent.querySelector('#cal-bg-alpha-slider');
    const bgLabel = settingsContent.querySelector('#cal-bg-alpha-label');
    if (bgSlider) {
      bgSlider.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        if (bgLabel) bgLabel.textContent = `${val}%`;
        applyBgAlphaPercent(val);
      });
    }

    const titleSlider = settingsContent.querySelector('#cal-title-size-slider');
    const titleLabel = settingsContent.querySelector('#cal-title-size-label');
    if (titleSlider) {
      titleSlider.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        if (titleLabel) titleLabel.textContent = `${val}px`;
        applyTitleFontSizePx(val);
      });
    }

    const contentSlider = settingsContent.querySelector('#cal-content-size-slider');
    const contentLabel = settingsContent.querySelector('#cal-content-size-label');
    if (contentSlider) {
      contentSlider.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        if (contentLabel) contentLabel.textContent = `${val}px`;
        applyContentFontSizePx(val);
      });
    }
  }

  // 변경 이력을 이벤트 단위로 펼치고 지금 필터를 통과한 것만 모은다
  function collectFilteredEvents() {
    const dateMap = new Map();
    const filteredEvents = [];

    cachedUpdates.forEach(entry => {
      if (!entry || !entry.date) return;
      const d = parseDateString(entry.date);
      const key = toDateKey(d);
      const endD = parseEndDate(entry, d);

      const rawItems = (Array.isArray(entry.updates) || Array.isArray(entry.content))
        ? (entry.updates || entry.content)
        : [entry];

      rawItems.forEach(item => {
        const typeKey = normalizeTypeKey(item);
        const envs = normalizeEnvList(item);
        const ev = {
          dateObj: d,
          dateKey: key,
          endDateObj: endD,
          year: d.getFullYear(),
          typeKey: typeKey,
          envs: envs,
          isPreview: isPreviewItem(item),
          raw: item
        };

        if (matchesEventFilter(ev)) {
          filteredEvents.push(ev);
          eventDayKeys(ev).forEach(dayKey => {
            if (!dateMap.has(dayKey)) {
              dateMap.set(dayKey, []);
            }
            dateMap.get(dayKey).push(ev);
          });
        }
      });
    });

    return { dateMap, filteredEvents };
  }

  // 달력의 지금 보기 방식(잔디 / 달력 / 리스트)으로 그린다
  function renderCurrentView(targetId = 'site-history') {
    if (currentView === 'year') renderYear(targetId);
    else if (currentView === 'list') renderList(targetId);
    else renderCalendar(targetId);
  }

  function loadYearSettings() {
    const defaults = { showWeekday: true, showMonthUnit: true, showHoliday: true, showHolidayLabel: true, showToday: true, holidayStyle: 'bottom' };
    try {
      const saved = JSON.parse(localStorage.getItem(YEAR_SETTINGS_KEY) || '{}');
      return {
        showWeekday: typeof saved.showWeekday === 'boolean' ? saved.showWeekday : defaults.showWeekday,
        showMonthUnit: typeof saved.showMonthUnit === 'boolean' ? saved.showMonthUnit : defaults.showMonthUnit,
        showHoliday: typeof saved.showHoliday === 'boolean' ? saved.showHoliday : defaults.showHoliday,
        showHolidayLabel: typeof saved.showHolidayLabel === 'boolean' ? saved.showHolidayLabel : defaults.showHolidayLabel,
        showToday: typeof saved.showToday === 'boolean' ? saved.showToday : defaults.showToday,
        holidayStyle: (saved.holidayStyle === 'square' || saved.holidayStyle === 'bottom') ? saved.holidayStyle : defaults.holidayStyle
      };
    } catch (err) {
      return defaults;
    }
  }

  // 공휴일 한 글자 표기: 대체공휴일(본래 공휴일)은 본래 공휴일 기준, 3·1절 계열은 예외적으로 '31', 그 외 첫 글자
  function holidayGlyph(name) {
    let s = String(name || '').trim();
    if (!s) return '';
    const subMatch = /^대체\s*공휴일\s*\(([^)]+)\)/.exec(s);
    if (subMatch) s = subMatch[1].trim();
    if (/^3[\sㆍ·.*-]?1절/.test(s)) return '31';
    return Array.from(s)[0] || '';
  }

  function saveYearSettings() {
    try {
      localStorage.setItem(YEAR_SETTINGS_KEY, JSON.stringify(yearSettings));
    } catch (err) {
      console.warn('[UpdateLog] 잔디 설정을 저장하지 못했습니다:', err);
    }
  }

  // 잔디 화면의 화면별 설정(헤더 톱니): 요일표시 · 월 표시 · 휴일표시 · 휴일 모양(아래변/정사각형)
  function buildYearSettings(settingsContent, targetId) {
    const items = [
      { key: 'showWeekday', label: '요일표시' },
      { key: 'showMonthUnit', label: '월 표시' },
      { key: 'showToday', label: '오늘표시' },
      { key: 'showHoliday', label: '휴일표시' },
      { key: 'showHolidayLabel', label: '휴일 글자' }
    ];
    const holidayStyles = [
      { value: 'bottom', label: '아래변' },
      { value: 'square', label: '정사각형' }
    ];
    const table = document.createElement('table');
    table.className = 'cal-filter-table';
    const tbody = document.createElement('tbody');
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.textContent = '표시';
    const td = document.createElement('td');
    const wrap = document.createElement('div');
    wrap.className = 'cal-filter-options';

    const styleButtons = [];
    let holidayLabelChk = null;
    const syncHolidayDependents = () => {
      styleButtons.forEach(btn => {
        btn.setAttribute('aria-pressed', String(btn.dataset.yearHolidayStyle === yearSettings.holidayStyle));
        btn.disabled = !yearSettings.showHoliday;
      });
      if (holidayLabelChk) holidayLabelChk.disabled = !yearSettings.showHoliday;
    };

    items.forEach(item => {
      const lbl = document.createElement('label');
      lbl.className = 'cal-filter-chip';
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = !!yearSettings[item.key];
      chk.dataset.yearSetting = item.key;
      if (item.key === 'showHolidayLabel') holidayLabelChk = chk;
      chk.addEventListener('change', () => {
        yearSettings[item.key] = chk.checked;
        saveYearSettings();
        syncHolidayDependents();
        renderCurrentView(targetId);
      });
      lbl.append(chk, document.createTextNode(' ' + item.label));
      wrap.appendChild(lbl);
    });

    td.appendChild(wrap);
    tr.append(th, td);
    tbody.appendChild(tr);

    // 휴일 표시 모양 선택 행: 아래변(기본) · 정사각형
    const trStyle = document.createElement('tr');
    const thStyle = document.createElement('th');
    thStyle.textContent = '휴일 모양';
    const tdStyle = document.createElement('td');
    const wrapStyle = document.createElement('div');
    wrapStyle.className = 'cal-filter-options';
    holidayStyles.forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pill-btn';
      btn.dataset.yearHolidayStyle = opt.value;
      btn.textContent = opt.label;
      btn.addEventListener('click', () => {
        if (!yearSettings.showHoliday) return;
        yearSettings.holidayStyle = opt.value;
        saveYearSettings();
        syncHolidayDependents();
        renderCurrentView(targetId);
      });
      styleButtons.push(btn);
      wrapStyle.appendChild(btn);
    });
    syncHolidayDependents();
    tdStyle.appendChild(wrapStyle);
    trStyle.append(thStyle, tdStyle);
    tbody.appendChild(trStyle);

    table.appendChild(tbody);
    settingsContent.replaceChildren(table);
  }

  // 잔디(1년 보기): 전체·반화면은 1~12월 스크롤 없이 한 줄, 모바일(600px 이하)은 1~6월 · 7~12월 두 줄
  function renderYear(targetId = 'site-history') {
    const container = document.getElementById(targetId);
    if (!container || !cachedUpdates) return;
    container.innerHTML = '';

    const isMobile = window.matchMedia('(max-width: 600px)').matches;
    lastYearIsMobile = isMobile;
    if (!yearResizeBound) {
      yearResizeBound = true;
      window.addEventListener('resize', () => {
        if (currentView !== 'year' || !document.getElementById('site-history')) return;
        const nextMobile = window.matchMedia('(max-width: 600px)').matches;
        if (nextMobile !== lastYearIsMobile) renderYear('site-history');
      });
    }

    const { dateMap } = collectFilteredEvents();
    const years = (filterState.years && filterState.years.length ? [...filterState.years] : [...DEFAULT_YEARS])
      .sort((a, b) => b - a);
    const pad2 = n => String(n).padStart(2, '0');
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
    const levelOf = count => (count <= 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : count <= 4 ? 3 : 4);
    const ranges = isMobile ? [[0, 5], [6, 11]] : [[0, 11]];

    const wrap = document.createElement('div');
    wrap.className = 'year-grass-wrap';

    years.forEach(year => {
      const section = document.createElement('section');
      section.className = 'year-grass-section';
      section.dataset.year = String(year);

      let totalCount = 0;
      const detailBox = document.createElement('div');
      detailBox.className = 'year-grass-detail';
      detailBox.hidden = true;
      let activeCell = null;

      function showDayDetail(cell, dateStr, events, holidays) {
        if (activeCell === cell) {
          activeCell.classList.remove('is-selected');
          activeCell = null;
          detailBox.hidden = true;
          detailBox.innerHTML = '';
          return;
        }
        if (activeCell) activeCell.classList.remove('is-selected');
        activeCell = cell;
        activeCell.classList.add('is-selected');

        const title = document.createElement('div');
        title.className = 'year-grass-detail-head';
        title.textContent = `${dateStr}${holidays.length ? ' · ' + holidays.join(', ') : ''} (${events.length}건)`;

        detailBox.replaceChildren(title);
        if (!events.length) {
          const empty = document.createElement('p');
          empty.className = 'year-grass-detail-empty';
          empty.textContent = '기록된 변경 이력이 없습니다.';
          detailBox.appendChild(empty);
        } else {
          const ul = document.createElement('ul');
          ul.className = 'year-grass-detail-list';
          events.forEach(ev => {
            const info = describeEvent(ev);
            const li = document.createElement('li');
            li.appendChild(createEnvTags(ev));
            li.appendChild(createTypeTag(info.badgeInfo));
            const strong = document.createElement('strong');
            strong.textContent = info.projectName;
            li.appendChild(strong);
            if (info.summaryText) {
              const span = document.createElement('span');
              span.textContent = ' — ' + info.summaryText;
              li.appendChild(span);
            }
            ul.appendChild(li);
          });
          detailBox.appendChild(ul);
        }
        detailBox.hidden = false;
      }

      const halvesWrap = document.createElement('div');
      halvesWrap.className = 'year-grass-halves';

      ranges.forEach(([startMonth, endMonth]) => {
        const start = new Date(year, startMonth, 1);
        const end = new Date(year, endMonth + 1, 0);
        const firstDow = start.getDay();
        const totalDays = Math.round((end - start) / 86400000) + 1;
        const weeks = Math.ceil((firstDow + totalDays) / 7);
        const monthStarts = new Map();

        const grid = document.createElement('div');
        grid.className = 'year-grass-grid';
        grid.style.setProperty('--weeks', String(weeks));

        for (let w = 0; w < weeks; w++) {
          for (let d = 0; d < 7; d++) {
            const dayOffset = w * 7 + d - firstDow;
            const cell = document.createElement('button');
            cell.type = 'button';
            cell.className = 'year-grass-cell';
            const cur = new Date(year, startMonth, 1 + dayOffset);
            if (cur < start || cur > end) {
              cell.classList.add('is-empty');
              cell.disabled = true;
              cell.tabIndex = -1;
              grid.appendChild(cell);
              continue;
            }
            if (cur.getDate() === 1 && !monthStarts.has(cur.getMonth())) {
              monthStarts.set(cur.getMonth(), w);
            }
            const dateStr = `${year}-${pad2(cur.getMonth() + 1)}-${pad2(cur.getDate())}`;
            const events = dateMap.get(dateStr) || [];
            const holidays = cachedHolidays.get(dateStr) || [];
            totalCount += events.length;

            cell.dataset.date = dateStr;
            cell.dataset.dow = String(d);
            cell.dataset.count = String(events.length);
            cell.dataset.level = String(levelOf(events.length));
            if (yearSettings.showToday && dateStr === todayStr) {
              cell.dataset.today = '1';
              cell.classList.add('is-today');
            }
            if (yearSettings.showHoliday && holidays.length) {
              cell.dataset.holiday = '1';
              cell.dataset.holidayStyle = yearSettings.holidayStyle || 'bottom';
              if (yearSettings.showHolidayLabel) {
                const glyph = holidayGlyph(holidays[0]);
                if (glyph) {
                  cell.textContent = glyph;
                  if (glyph.length > 1) cell.classList.add('is-two-char');
                }
              }
            }
            const label = `${dateStr} (${daysOfWeek[d]}) · ${events.length}건${dateStr === todayStr ? ' · 오늘' : ''}${holidays.length ? ' · ' + holidays.join(', ') : ''}`;
            cell.title = label;
            cell.setAttribute('aria-label', label);
            cell.addEventListener('click', () => showDayDetail(cell, dateStr, events, holidays));
            grid.appendChild(cell);
          }
        }

        const monthsRow = document.createElement('div');
        monthsRow.className = 'year-grass-months';
        monthsRow.style.setProperty('--weeks', String(weeks));
        monthStarts.forEach((col, monthIdx) => {
          const m = document.createElement('span');
          m.style.gridColumn = String(col + 1);
          m.textContent = yearSettings.showMonthUnit ? `${monthIdx + 1}월` : String(monthIdx + 1);
          monthsRow.appendChild(m);
        });

        const half = document.createElement('div');
        half.className = 'year-grass-half';
        if (yearSettings.showWeekday) {
          const dowCol = document.createElement('div');
          dowCol.className = 'year-grass-dows';
          dowCol.innerHTML = '<span>일</span><span></span><span>화</span><span></span><span>목</span><span></span><span>토</span>';
          half.appendChild(dowCol);
        }
        const scroll = document.createElement('div');
        scroll.className = 'year-grass-scroll';
        scroll.append(monthsRow, grid);
        half.appendChild(scroll);
        halvesWrap.appendChild(half);
      });

      const head = document.createElement('div');
      head.className = 'year-grass-head';
      head.innerHTML = `<strong class="year-grass-title">${year}년</strong><span class="year-grass-total">${totalCount}건</span>` +
        `<span class="year-grass-legend" aria-hidden="true"><span>적음</span>` +
        `<i class="year-grass-cell" data-level="0"></i><i class="year-grass-cell" data-level="1"></i>` +
        `<i class="year-grass-cell" data-level="2"></i><i class="year-grass-cell" data-level="3"></i>` +
        `<i class="year-grass-cell" data-level="4"></i><span>많음</span></span>`;

      section.append(head, halvesWrap, detailBox);
      wrap.appendChild(section);
    });

    container.appendChild(wrap);
  }

  function isAllowed(value, allowed, fallback) {
    return allowed.includes(value) ? value : fallback;
  }

  function loadListSettings() {
    const defaults = { view: 'table', sort: 'desc' };
    try {
      const saved = JSON.parse(localStorage.getItem(LIST_SETTINGS_KEY) || '{}');
      return {
        view: isAllowed(saved.view, LIST_VIEWS, defaults.view),
        sort: isAllowed(saved.sort, LIST_SORTS, defaults.sort)
      };
    } catch (err) {
      console.warn('[UpdateLog] 리스트 설정을 읽지 못해 기본값을 씁니다:', err);
      return defaults;
    }
  }

  function saveListSettings() {
    try {
      localStorage.setItem(LIST_SETTINGS_KEY, JSON.stringify(listSettings));
    } catch (err) {
      console.warn('[UpdateLog] 리스트 설정을 저장하지 못했습니다:', err);
    }
  }

  // 리스트 화면의 화면별 설정(헤더 설정 아이콘): 보기(표/카드)와 정렬
  function buildListSettings(settingsContent, targetId) {
    const groups = [
      { key: 'view', label: '리스트 보기', options: [['table', '표'], ['card', '카드']] },
      { key: 'sort', label: '정렬', options: [['desc', '최신순'], ['asc', '오래된순']] }
    ];

    const table = document.createElement('table');
    table.className = 'cal-filter-table';
    const tbody = document.createElement('tbody');

    groups.forEach(group => {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.textContent = group.label;
      const td = document.createElement('td');
      const line = document.createElement('div');
      line.className = 'cal-filter-options';

      group.options.forEach(([value, label]) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pill-btn';
        btn.textContent = label;
        btn.dataset.setting = group.key;
        btn.dataset.value = value;
        btn.setAttribute('aria-pressed', String(listSettings[group.key] === value));
        btn.addEventListener('click', () => {
          listSettings[group.key] = value;
          saveListSettings();
          line.querySelectorAll('.pill-btn').forEach(other => {
            other.setAttribute('aria-pressed', String(other === btn));
          });
          renderCurrentView(targetId);
        });
        line.appendChild(btn);
      });

      td.appendChild(line);
      tr.append(th, td);
      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    settingsContent.replaceChildren(table);
  }

  function describeEvent(ev) {
    const item = ev.raw;
    const badgeInfo = TYPE_BADGE_MAP[ev.typeKey] || TYPE_BADGE_MAP.Changed;
    return {
      badgeInfo: badgeInfo,
      projectName: typeof item === 'string' ? item : (item.projectName || '업데이트'),
      summaryText: typeof item === 'string' ? '' : (item.summary || ''),
      version: typeof item === 'string' ? '' : (item.version || '')
    };
  }

  function createEnvTags(ev) {
    const wrap = document.createElement('span');
    wrap.className = 'list-env-tags';
    ev.envs.forEach(envName => {
      const tag = document.createElement('span');
      tag.className = `list-env-tag ${ENV_CLASS_MAP[envName] || 'env-iseohyun'}`;
      tag.textContent = envName;
      wrap.appendChild(tag);
    });
    return wrap;
  }

  function createTypeTag(badgeInfo) {
    const tag = document.createElement('span');
    tag.className = 'list-type-tag';
    tag.textContent = `${badgeInfo.emoji} ${badgeInfo.label}`;
    return tag;
  }

  function createPreviewTag() {
    const tag = document.createElement('span');
    tag.className = 'cal-preview-badge';
    tag.textContent = PREVIEW_LABEL;
    return tag;
  }

  // 리스트 보기: 변경 이력을 표 또는 카드로 나열한다. 달력과 같은 필터를 따른다.
  function renderList(targetId = 'site-history') {
    const container = document.getElementById(targetId);
    if (!container || !cachedUpdates) return;
    container.innerHTML = '';

    const { filteredEvents } = collectFilteredEvents();
    const direction = listSettings.sort === 'asc' ? 1 : -1;
    const events = filteredEvents.slice().sort((a, b) => direction * (a.dateObj.getTime() - b.dateObj.getTime()));

    const wrap = document.createElement('li');
    wrap.className = 'update-list-view';

    const summaryRow = document.createElement('div');
    summaryRow.className = 'list-summary-row';
    const summaryText = document.createElement('span');
    summaryText.className = 'list-summary-text';
    summaryText.textContent = `${events.length}건`;
    const summaryHint = document.createElement('span');
    summaryHint.className = 'list-summary-hint';
    summaryHint.textContent = `${listSettings.sort === 'asc' ? '오래된순' : '최신순'} · 항목을 누르면 상세를 봅니다`;
    summaryRow.append(summaryText, summaryHint);
    wrap.appendChild(summaryRow);

    if (events.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'list-empty';
      empty.textContent = '선택한 필터 조건에 일치하는 업데이트가 없습니다.';
      wrap.appendChild(empty);
      container.appendChild(wrap);
      return;
    }

    const openDetail = ev => openEventDetailPopup(ev, cachedHierarchy);

    if (listSettings.view === 'card') {
      const grid = document.createElement('div');
      grid.className = 'list-card-grid';
      events.forEach(ev => {
        const info = describeEvent(ev);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = ev.isPreview ? 'list-card is-preview' : 'list-card';

        const body = document.createElement('div');
        body.className = 'list-card-body';
        const meta = document.createElement('div');
        meta.className = 'list-card-meta';
        meta.append(createTypeTag(info.badgeInfo), createEnvTags(ev));
        if (ev.isPreview) meta.appendChild(createPreviewTag());
        const title = document.createElement('strong');
        title.className = 'list-card-title';
        title.textContent = info.projectName;
        body.append(meta, title);
        if (info.summaryText) {
          const summary = document.createElement('span');
          summary.className = 'list-card-summary';
          summary.textContent = info.summaryText;
          body.appendChild(summary);
        }

        const foot = document.createElement('div');
        foot.className = 'list-card-foot';
        foot.textContent = formatEventDate(ev) + (info.version ? ` · v${info.version}` : '');

        card.append(body, foot);
        card.addEventListener('click', () => openDetail(ev));
        grid.appendChild(card);
      });
      wrap.appendChild(grid);
    } else {
      const scroll = document.createElement('div');
      scroll.className = 'list-table-scroll';
      const table = document.createElement('table');
      table.className = 'list-data-table';

      const thead = document.createElement('thead');
      const headRow = document.createElement('tr');
      ['날짜', '분류', '환경', '프로젝트', '요약'].forEach(label => {
        const th = document.createElement('th');
        th.textContent = label;
        headRow.appendChild(th);
      });
      thead.appendChild(headRow);
      table.appendChild(thead);

      const tbody = document.createElement('tbody');
      events.forEach(ev => {
        const info = describeEvent(ev);
        const tr = document.createElement('tr');
        tr.tabIndex = 0;
        if (ev.isPreview) tr.classList.add('is-preview');

        const dateTd = document.createElement('td');
        dateTd.className = 'list-date-cell';
        dateTd.textContent = formatEventDate(ev);
        const typeTd = document.createElement('td');
        typeTd.className = 'list-nowrap-cell';
        typeTd.appendChild(createTypeTag(info.badgeInfo));
        const envTd = document.createElement('td');
        envTd.appendChild(createEnvTags(ev));
        const titleTd = document.createElement('td');
        titleTd.className = 'list-title-cell';
        titleTd.textContent = info.projectName;
        if (ev.isPreview) titleTd.append(' ', createPreviewTag());
        const summaryTd = document.createElement('td');
        summaryTd.textContent = info.summaryText;

        tr.append(dateTd, typeTd, envTd, titleTd, summaryTd);
        tr.addEventListener('click', () => openDetail(ev));
        tr.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') openDetail(ev);
        });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      scroll.appendChild(table);
      wrap.appendChild(scroll);
    }

    container.appendChild(wrap);
  }

  function renderCalendar(targetId = 'site-history') {
    const container = document.getElementById(targetId);
    if (!container || !cachedUpdates) return;

    container.innerHTML = '';

    // 1. 전체 이벤트 정규화 및 필터링 수행
    const { dateMap, filteredEvents } = collectFilteredEvents();

    // 2. 달력 테이블 기본 뼈대 생성 (thead: 일, 월, 화, 수, 목, 금, 토)
    const tableWrap = document.createElement('div');
    tableWrap.className = 'update-calendar-wrapper';

    const table = document.createElement('table');
    table.className = 'update-calendar-table';

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    daysOfWeek.forEach((dayName, idx) => {
      const th = document.createElement('th');
      th.textContent = dayName;
      if (idx === 0) th.className = 'sun-col';
      if (idx === 6) th.className = 'sat-col';
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');

    // 필터 결과가 0건인 경우 빈 안내 행 출력
    if (filteredEvents.length === 0) {
      const emptyTr = document.createElement('tr');
      const emptyTd = document.createElement('td');
      emptyTd.colSpan = 7;
      emptyTd.style.cssText = 'padding: 40px 16px; text-align: center; color: #64748b; font-weight: 600;';
      emptyTd.textContent = '선택한 필터 조건에 일치하는 업데이트 이벤트가 없습니다.';
      emptyTr.appendChild(emptyTd);
      tbody.appendChild(emptyTr);
      table.appendChild(tbody);
      tableWrap.appendChild(table);
      container.appendChild(tableWrap);
      return;
    }

    // 3. 기준 주(1행) 및 마지막 주 계산
    // - 초기 로드 상태에서는 오늘(Today)이 포함된 주가 1행
    // - 필터가 선택/변경된 경우, 필터된 최신 이벤트 날짜가 포함된 주가 1행!
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayKey = toDateKey(today);

    const maxFilteredTime = Math.max(...filteredEvents.map(ev => (ev.endDateObj || ev.dateObj).getTime()));
    const minFilteredTime = Math.min(...filteredEvents.map(ev => ev.dateObj.getTime()));
    const latestEventDate = new Date(maxFilteredTime);
    const earliestEventDate = new Date(minFilteredTime);

    const anchorEndDate = filterState.hasUserFiltered
      ? latestEventDate
      : (today > latestEventDate ? today : latestEventDate);

    const firstRowSunday = new Date(
      anchorEndDate.getFullYear(),
      anchorEndDate.getMonth(),
      anchorEndDate.getDate() - anchorEndDate.getDay()
    );

    const lastRowSunday = new Date(
      earliestEventDate.getFullYear(),
      earliestEventDate.getMonth(),
      earliestEventDate.getDate() - earliestEventDate.getDay()
    );

    const totalWeeks = Math.max(
      1,
      Math.round((firstRowSunday.getTime() - lastRowSunday.getTime()) / (7 * 24 * 60 * 60 * 1000)) + 1
    );

    function formatDotDate(d) {
      return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
    }

    // 좁은 화면의 점 달력: 점을 누르면 해당 주 바로 아래에 이벤트 1건을 펼쳐 보여준다 (한 번에 1개만 열림)
    let openDayDetail = null; // { row, dot }

    function closeDayDetail() {
      if (!openDayDetail) return;
      const { row, dot } = openDayDetail;
      openDayDetail = null;

      dot.classList.remove('is-active');
      dot.setAttribute('aria-expanded', 'false');

      const anim = row.querySelector('.cal-day-detail-anim');
      const removeRow = () => row.remove();
      anim.addEventListener('transitionend', removeRow, { once: true });
      // transitionend가 오지 않는 경우(모션 축소 설정, 숨김 상태 등)를 대비한 보조 제거
      setTimeout(removeRow, DAY_DETAIL_ANIMATION_MS + 100);
      anim.classList.remove('is-open');
    }

    function toggleDayDetail(weekTr, dot, info) {
      const isSameDot = openDayDetail && openDayDetail.dot === dot;
      closeDayDetail();
      if (isSameDot) return;

      const row = document.createElement('tr');
      row.className = 'cal-day-detail-row';
      const cell = document.createElement('td');
      cell.colSpan = 7;
      cell.className = 'cal-day-detail-cell';

      const anim = document.createElement('div');
      anim.className = 'cal-day-detail-anim';
      const inner = document.createElement('div');
      inner.className = 'cal-day-detail-inner';

      const card = document.createElement('div');
      card.className = `cal-day-detail-card ${info.envClass}${info.ev.isPreview ? ' is-preview' : ''}`;

      const meta = document.createElement('div');
      meta.className = 'cal-day-detail-meta';
      meta.textContent = `${info.badgeInfo.emoji} ${info.badgeInfo.label}${info.ev.isPreview ? ` · ${PREVIEW_LABEL}` : ''} · ${formatEventDate(info.ev)}`;

      const title = document.createElement('strong');
      title.className = 'cal-day-detail-title';
      title.textContent = info.projectName;

      card.append(meta, title);

      if (info.summaryText) {
        const summary = document.createElement('p');
        summary.className = 'cal-day-detail-summary';
        summary.textContent = info.summaryText;
        card.appendChild(summary);
      }

      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'cal-day-detail-more';
      moreBtn.textContent = '자세히 보기';
      moreBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openEventDetailPopup(info.ev, cachedHierarchy);
      });
      card.appendChild(moreBtn);

      inner.appendChild(card);
      anim.appendChild(inner);
      cell.appendChild(anim);
      row.appendChild(cell);
      weekTr.after(row);

      dot.classList.add('is-active');
      dot.setAttribute('aria-expanded', 'true');
      openDayDetail = { row, dot };

      // 닫힌 상태의 레이아웃을 먼저 확정(강제 리플로우)해야 높이 전환 애니메이션이 재생된다
      void anim.offsetHeight;
      anim.classList.add('is-open');
    }

    const weekRows = [];

    for (let w = 0; w < totalWeeks; w++) {
      const weekSunday = new Date(
        firstRowSunday.getFullYear(),
        firstRowSunday.getMonth(),
        firstRowSunday.getDate() - w * 7
      );
      const weekSaturday = new Date(
        weekSunday.getFullYear(),
        weekSunday.getMonth(),
        weekSunday.getDate() + 6
      );

      // 선택된 연도에 속하는 날짜가 하루도 없는 주는 건너뜀 (단, 1행은 항상 표시)
      if (w > 0) {
        let hasActiveYearDay = false;
        for (let i = 0; i < 7; i++) {
          const d = new Date(weekSunday.getFullYear(), weekSunday.getMonth(), weekSunday.getDate() + i);
          if (filterState.years.includes(d.getFullYear())) {
            hasActiveYearDay = true;
            break;
          }
        }
        if (!hasActiveYearDay) continue;
      }

      const tr = document.createElement('tr');
      let weekEventCount = 0;

      for (let dIdx = 0; dIdx < 7; dIdx++) {
        const cellDate = new Date(
          weekSunday.getFullYear(),
          weekSunday.getMonth(),
          weekSunday.getDate() + dIdx
        );
        const cellKey = toDateKey(cellDate);
        const isToday = cellKey === todayKey;
        const isFirstOfMonth = cellDate.getDate() === 1;
        const holidayNames = cachedHolidays.get(cellKey) || [];
        const isHoliday = holidayNames.length > 0;

        const td = document.createElement('td');
        td.className = 'cal-cell';
        if (dIdx === 0) td.classList.add('sun-cell');
        if (dIdx === 6) td.classList.add('sat-cell');
        if (isHoliday) td.classList.add('holiday-cell');
        if (isToday) td.classList.add('is-today');
        if (!filterState.years.includes(cellDate.getFullYear()) && !isToday) {
          td.classList.add('out-of-year');
        }

        // 셀 상단 날짜 표시줄
        const dateHeader = document.createElement('div');
        dateHeader.className = 'cal-date-header';

        const dateLabel = document.createElement('span');
        dateLabel.className = 'cal-date-num';
        if (isFirstOfMonth || (w === 0 && dIdx === 0)) {
          const yearPrefix = (cellDate.getMonth() === 0 && isFirstOfMonth) || (w === 0 && dIdx === 0)
            ? `${cellDate.getFullYear()}.`
            : '';
          dateLabel.textContent = `${yearPrefix}${cellDate.getMonth() + 1}.${cellDate.getDate()}`;
          if (isFirstOfMonth) dateLabel.classList.add('month-start-badge');
        } else {
          dateLabel.textContent = `${cellDate.getMonth() + 1}.${cellDate.getDate()}`;
        }
        dateHeader.appendChild(dateLabel);

        if (isHoliday || isToday) {
          const rightGroup = document.createElement('div');
          rightGroup.className = 'cal-date-right';

          if (isHoliday) {
            const holidayBadge = document.createElement('span');
            holidayBadge.className = 'cal-holiday-label';
            const joinedHoliday = holidayNames.join(' · ');
            holidayBadge.textContent = joinedHoliday;
            holidayBadge.title = joinedHoliday;
            rightGroup.appendChild(holidayBadge);
          }

          if (isToday) {
            const todayBadge = document.createElement('span');
            todayBadge.className = 'cal-today-badge';
            todayBadge.textContent = '오늘';
            rightGroup.appendChild(todayBadge);
          }

          dateHeader.appendChild(rightGroup);
        }

        td.appendChild(dateHeader);

        // 해당 날짜의 필터링된 이벤트 카드 렌더링
        const dayEvents = dateMap.get(cellKey) || [];
        if (dayEvents.length > 0) {
          weekEventCount += dayEvents.length;
          const eventsWrap = document.createElement('div');
          eventsWrap.className = 'cal-events-wrap';
          // 좁은 화면 전용: 카드 대신 이벤트당 점 1개를 표시 (CSS가 화면 너비에 따라 둘 중 하나만 노출)
          const dotsWrap = document.createElement('div');
          dotsWrap.className = 'cal-dots';

          dayEvents.forEach(ev => {
            const item = ev.raw;
            // 배경색: 활성화된 환경 중 첫 번째 매칭 환경 색상 적용
            const matchedEnv = ev.envs.find(e => filterState.envs.includes(e)) || ev.envs[0] || 'iseohyun.com';
            const envClass = ENV_CLASS_MAP[matchedEnv] || 'env-iseohyun';
            // 우상단 border 걸침 배지: 분류(type) 이모지 배지
            const badgeInfo = TYPE_BADGE_MAP[ev.typeKey] || TYPE_BADGE_MAP.Changed;

            const card = document.createElement('div');
            card.className = `cal-event-card ${envClass}${ev.isPreview ? ' is-preview' : ''}`;
            if (ev.isPreview) card.title = PREVIEW_LABEL;

            const projectName = typeof item === 'string' ? item : (item.projectName || '업데이트');
            const summaryText = typeof item === 'string' ? '' : (item.summary || '');

            card.innerHTML = `<span class="cal-type-badge" title="${escapeHtml(badgeInfo.label)}">${badgeInfo.emoji}</span><strong class="cal-event-project" title="${escapeHtml(projectName)}">${escapeHtml(projectName)}</strong>${
              summaryText ? `<span class="cal-event-summary">${escapeHtml(summaryText)}</span>` : ''
            }`;

            card.addEventListener('click', (e) => {
              e.stopPropagation();
              openEventDetailPopup(ev, cachedHierarchy);
            });

            eventsWrap.appendChild(card);

            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = `cal-dot ${envClass.replace('env-', 'dot-')}${ev.isPreview ? ' is-preview' : ''}`;
            dot.setAttribute('aria-label', `${ev.isPreview ? PREVIEW_LABEL + ' ' : ''}${projectName}${summaryText ? ': ' + summaryText : ''}`);
            dot.setAttribute('aria-expanded', 'false');
            dot.addEventListener('click', (e) => {
              e.stopPropagation();
              toggleDayDetail(tr, dot, {
                dateKey: cellKey,
                ev: ev,
                envClass: envClass,
                badgeInfo: badgeInfo,
                projectName: projectName,
                summaryText: summaryText
              });
            });
            dotsWrap.appendChild(dot);
          });

          td.appendChild(eventsWrap);
          td.appendChild(dotsWrap);
        }

        tr.appendChild(td);
      }

      weekRows.push({
        w,
        weekSunday,
        weekSaturday,
        tr,
        isEmpty: weekEventCount === 0
      });
    }

    // 4. 한 주간 내용이 없는 경우 기본 접기 제공 (연속된 빈 주는 하나로 묶어서 접기)
    let idx = 0;
    while (idx < weekRows.length) {
      const current = weekRows[idx];
      if (!current.isEmpty) {
        tbody.appendChild(current.tr);
        idx++;
        continue;
      }

      const emptyGroup = [];
      while (idx < weekRows.length && weekRows[idx].isEmpty) {
        emptyGroup.push(weekRows[idx]);
        idx++;
      }

      const newestSat = emptyGroup[0].weekSaturday;
      const oldestSun = emptyGroup[emptyGroup.length - 1].weekSunday;
      const rangeLabel = `${formatDotDate(oldestSun)} ~ ${formatDotDate(newestSat)}`;
      const weekCountLabel = emptyGroup.length === 1
        ? '1주간 내용 없음'
        : `${emptyGroup.length}주 연속 내용 없음`;

      const toggleTr = document.createElement('tr');
      toggleTr.className = 'cal-empty-weeks-toggle-row';
      toggleTr.title = '클릭하여 빈 주간 펼치기/접기';

      const toggleTd = document.createElement('td');
      toggleTd.colSpan = 7;
      toggleTd.className = 'cal-empty-weeks-toggle-cell';
      toggleTd.innerHTML = `
        <div class="cal-empty-weeks-bar">
          <span class="cal-empty-weeks-chevron">▶</span>
          <span class="cal-empty-weeks-range">${escapeHtml(rangeLabel)}</span>
          <span class="cal-empty-weeks-badge">${escapeHtml(weekCountLabel)}</span>
          <span class="cal-empty-weeks-action">펼치기</span>
        </div>
      `;
      toggleTr.appendChild(toggleTd);

      const actionSpan = toggleTd.querySelector('.cal-empty-weeks-action');
      toggleTr.addEventListener('click', () => {
        const expanded = toggleTr.classList.toggle('is-expanded');
        emptyGroup.forEach(item => {
          item.tr.classList.toggle('is-collapsed', !expanded);
        });
        if (actionSpan) {
          actionSpan.textContent = expanded ? '접기' : '펼치기';
        }
      });

      tbody.appendChild(toggleTr);
      emptyGroup.forEach(item => {
        item.tr.classList.add('cal-empty-week-row', 'is-collapsed');
        tbody.appendChild(item.tr);
      });
    }

    table.appendChild(tbody);
    tableWrap.appendChild(table);
    container.appendChild(tableWrap);
  }

  async function getUpdateList(cnt = 'all', date = '2023-01-01', edate = '', keywords = '', targetId = 'site-history', view = 'year') {
    const updateList = document.getElementById(targetId);
    if (!updateList) return;

    currentView = view === 'list' ? 'list' : view === 'calendar' ? 'calendar' : 'year';
    bindAuthListener();

    if (targetId === 'site-history') {
      filterState = {
        years: [...DEFAULT_YEARS],
        envs: [...DEFAULT_ENVS],
        types: [...DEFAULT_TYPES],
        searchText: '',
        searchTargets: [...DEFAULT_SEARCH_TARGETS],
        hasUserFiltered: false
      };
      buildHeaderPanels(targetId);
    }

    try {
      // hierarchy.json은 Navigation이 이미 받아둔 캐시가 있으면 재사용한다
      const preloadedHierarchy = window.SiteModules.hierarchyListCached;
      const [updatesResponse, hierarchyData, holidaysResponse] = await Promise.all([
        fetch('/changelog.json', { cache: 'no-cache' }),
        preloadedHierarchy ? Promise.resolve(preloadedHierarchy) : fetch('/hierarchy.json').then(res => res.json()),
        fetch('/holidays.json', { cache: 'no-cache' }).catch(() => null)
      ]);
      if (!updatesResponse.ok) {
        throw new Error(`changelog.json 로드 실패 (status ${updatesResponse.status})`);
      }
      cachedUpdates = await updatesResponse.json();
      cachedHierarchy = hierarchyData;
      if (holidaysResponse && holidaysResponse.ok) {
        const rawHolidays = await holidaysResponse.json();
        cachedHolidays = buildHolidayMap(rawHolidays);
      }

      renderCurrentView(targetId);
    } catch (error) {
      console.error('Error fetching or rendering changelog calendar:', error);
      const errorNotice = document.createElement('li');
      errorNotice.style.cssText = 'list-style: none; padding: 40px 10px; text-align: center; color: #747775;';
      errorNotice.textContent = '변경 이력을 불러오지 못했습니다. 잠시 후 새로고침해 주세요.';
      updateList.appendChild(errorNotice);
    }
  }

  // 로그인 상태가 바뀌면 Event 필터 칩을 보이거나 숨기고, 홈 달력/리스트를 다시 그린다
  let authListenerBound = false;
  function bindAuthListener() {
    const Auth = window.SiteModules.Auth;
    if (authListenerBound || !Auth || typeof Auth.onChange !== 'function') return;
    authListenerBound = true;
    Auth.onChange(() => {
      const showEvent = isEventVisible();
      document.querySelectorAll('[data-env-chip="Event"]').forEach(chip => { chip.hidden = !showEvent; });
      if (cachedUpdates && document.getElementById('site-history')) {
        renderCurrentView('site-history');
      }
    });
  }

  function clearUpdateList() {
    const updateList = document.getElementById('site-history');
    if (updateList) {
      updateList.innerHTML = '';
    }
  }

  function toggle(tag) {
    renderCurrentView('site-history');
  }

  return {
    getUpdateList: getUpdateList,
    clearUpdateList: clearUpdateList,
    toggle: toggle
  };
})();

// 글로벌 객체 매핑 및 대기열(Queue) 실행 처리
(function () {
  const UpdateLog = window.SiteModules.UpdateLog;
  window.getUpdateList = UpdateLog.getUpdateList;
  window.clearUpdateList = UpdateLog.clearUpdateList;
  window.toggle = UpdateLog.toggle;

  if (window.SiteModules.updateLogQueue) {
    window.SiteModules.updateLogQueue.forEach(args => UpdateLog.getUpdateList(...args));
    delete window.SiteModules.updateLogQueue;
  }
  if (window.SiteModules.clearUpdateQueue) {
    window.SiteModules.clearUpdateQueue.forEach(args => UpdateLog.clearUpdateList(...args));
    delete window.SiteModules.clearUpdateQueue;
  }
  if (window.SiteModules.toggleQueue) {
    window.SiteModules.toggleQueue.forEach(args => UpdateLog.toggle(...args));
    delete window.SiteModules.toggleQueue;
  }
})();
