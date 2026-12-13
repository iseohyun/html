/**
 * @file modules/features/slides.js
 * @module SiteModules.Slides
 * @description 보고서 형식 문서(<div class="slides-doc">)의 동작. 문서를 열 때마다 라우터가 이 파일을 다시 실행한다.
 *   규칙의 원문은 WebApp Common GUI 의 design/12-보고서.md(슬라이드·읽어 주기)와 13-그림-보기.md.
 *
 *   슬라이드(.slide-frame)가 있는 문서에서 하는 일
 *   - 전체 화면 보기: 슬라이드마다 단추. 브라우저의 전체 화면을 쓰고, 막혀 있으면 창 안을 가득 채운다.
 *     닫기 Esc. 그동안 사이트의 다른 단축키는 받지 않는다.
 *   - 키 (본문과 전체 화면에서 같다. 입력 칸에 글자를 넣는 중에는 받지 않는다)
 *       스페이스        재생 / 멈춤 (멈춘 자리에서 이어 읽는다)
 *       PageDown/PageUp 다음 / 이전 슬라이드. 읽는 중이면 그 슬라이드의 처음부터 이어 읽는다
 *       → / ←           읽는 중에는 다음 / 이전 문장(음성). 슬라이드의 끝에서는 다음 슬라이드로 이어진다.
 *                       읽지 않는 전체 화면에서는 다음 / 이전 슬라이드 (↓ ↑ 도 같다)
 *       C               자막 켜기 / 끄기
 *       + / -           읽는 속도 25%p 올리기 / 내리기 (= 도 + 로 받는다). 읽는 중이면 지금 문장부터 새 속도로
 *   - 읽어 주기(speechSynthesis): 스크립트를 문장으로 나눠 읽고, 읽는 곳을 문단·문장·단어로 표시한다.
 *     발음 사전(say-words.json)의 낱말은 문서의 도메인(경로 규칙 또는 data-say-domain)에 맞춰 한글 발음으로 읽는다.
 *     화면 글자와 자막은 그대로 둔다. 기호는 <code> 안에서만 바꾼다.
 *     스크립트의 data-cue="이름:방식" 이 가리키는 슬라이드 요소(data-key="이름")를 밑줄·테두리·체크로 짚는다.
 *     circle 은 손으로 그린 듯한 동그라미이고, 그 cue 를 단 낱말을 읽는 순간에 그린다(문단·문장에 달면 문장의 처음에).
 *   - 자막(전체 화면에서만. 읽기를 멈춘 동안에도 멈춘 문장을 계속 보여 준다. 스크립트의 <wbr data-cap> 자리에서 줄을 바꾸고,
 *     없으면 넘쳐서 여러 줄이 되는 자막을 고르게 나눈다), 화면 맨 아래의 진행 막대(눌러서 옮기기),
 *     헤더의 이어 재생 단추.
 *   - 읽기 설정: 헤더의 화면 설정 패널(Header.setPanels)에 등록한다. 전체 화면에서는 같은 줄을 슬라이드 위 창으로 옮겨 쓴다.
 *   - 그림 크게 보기: a[data-view] 를 누르면 그 슬라이드 안에서 연다.
 *   항목 카드(.note.claude)가 있는 문서에서 하는 일
 *   - 헤더의 필터 패널에 「글쓴이」(전체 / 내 경험과 생각 / Claude의 의견)를 등록한다.
 *
 *   화면을 떠날 때(Navigation.onLeave) 음성·타이머·덮개·진행 막대·리스너를 모두 거둔다.
 *   읽던 자리는 문서 경로별로 기억해(SiteModules.SlidesMemory) 다른 장에 다녀와도 이어 읽는다. 새로 고치면 사라진다.
 * @requires SiteModules.Header, SiteModules.Navigation, SiteModules.Icons
 * @exports init, destroy, isActive
 */

window.SiteModules = window.SiteModules || {};

// 읽던 자리: 문서 경로 → { resume: [슬라이드마다 다음에 읽을 문장 번호], autoAt: 이어 재생이 머문 슬라이드, ctx: 막대가 보여 주는 것,
//   heard: [슬라이드마다 한 번이라도 읽었는지 (멈춘 동안 자막을 보여 줄지 정한다)] }
window.SiteModules.SlidesMemory = window.SiteModules.SlidesMemory || {};

window.SiteModules.Slides = (function () {
  // 이 파일은 문서를 열 때마다 다시 실행된다. 앞 문서의 것이 남아 있으면 먼저 거둔다.
  const previous = window.SiteModules.Slides;
  if (previous && typeof previous.destroy === "function") {
    try {
      previous.destroy();
    } catch (err) {
      console.error("[Slides] 앞 문서의 정리에 실패했습니다:", err);
    }
  }

  const ROOT_SELECTOR = "article .slides-doc";
  const SETTINGS_KEY = "iseohyun_slides_settings_v1";
  const PACE_KEY = "iseohyun_slides_pace_v1";
  const PLAY_ACTION_ID = "slides-play";
  const HIGHLIGHT_NAME = "sl-tts-word";
  const SVG_NS = "http://www.w3.org/2000/svg";

  const RATE_MIN = 50;                                     // 읽는 속도(%)
  const RATE_MAX = 300;
  const RATE_STEP = 5;
  const RATE_SNAPS = [75, 100, 125, 150, 175, 200, 250];   // 자석이 붙는 지점
  const RATE_SNAP_RANGE = 5;                               // 지점의 ±5% 안에서 붙는다
  const RATE_KEY_STEP = 25;                                // + / - 키로 바꾸는 폭(%p)
  const RATE_TOAST_MS = 1200;                              // 바꾼 속도를 보여 주는 시간
  // 읽을 때만 바꿔 읽는 낱말의 도메인별 사전 (화면의 글자와 자막은 그대로). 형식은 파일 머리의 _about.
  // 문장마다 다르게 읽어야 하면 스크립트에 data-say 를 쓴다.
  const SAY_WORDS_URL = "/modules/features/say-words.json";
  const SAY_DOMAIN_ATTR = "data-say-domain";               // .slides-doc 에 적으면 경로 규칙 대신 이 도메인을 쓴다
  const UNITS = ["paragraph", "sentence", "word"];
  const CUE_HOW = ["underline", "box", "check", "circle"];
  // 손글씨 동그라미 (cue 방식 circle)
  const CIRCLE_DRAW_MS = 650;                              // 그리는 데 걸리는 시간
  const CUE_WAIT_BREATH_MS = 220;                          // data-cue-wait 애니메이션 완료 후 다음 대사 전 자연스러운 휴지
  const CIRCLE_STEPS = 60;                                 // 선을 이루는 점의 수
  const CIRCLE_OVERSHOOT = [0.3, 0.55];                    // 출발점(6시)을 지나쳐 더 도는 각도(rad) 범위
  const CUE_PRESETS = [["#d32f2f", "빨강"], ["#e65100", "주황"], ["#2e7d32", "초록"], ["#1565c0", "파랑"]];
  const VOICE_DUBBING = "";                                // 기본 목소리: 더빙(음원이 있으면 더빙, 없으면 자동 TTS)
  const VOICE_TTS_AUTO = "__tts_auto__";                   // 더빙을 쓰지 않고 자동 TTS 만 사용
  const DEFAULTS = {
    voice: VOICE_DUBBING, rate: 1.5, unit: "word", cue: "#d32f2f",
    caption: true, capV: "top", capH: "right", capBg: "#000000", capAlpha: 30, capBlur: 4, capSize: 100
  };
  const CAP_SIZE_MIN = 50;                                 // 자막 글자 크기(%). 100%가 화면 폭의 2.1%
  const CAP_SIZE_MAX = 200;
  const CAP_SIZE_STEP = 10;
  // 자막은 문장 하나가 단위지만, 긴 문장은 쉼표에서 끊어 조각씩 보여 준다 (captionParts)
  const CAP_SPLIT_MIN_SENTENCE = 36;                       // 이보다 긴 문장만 끊는다 (글자 수)
  const CAP_SPLIT_MIN_PART = 14;                           // 끊은 조각 하나의 최소 길이. 모자라면 옆 조각에 붙인다
  const CAP_LIST_ITEM_MAX = 8;                             // 쉼표 사이가 이보다 짧으면 나열(예시)로 보고 끊지 않는다
  const CAP_COMMA = /[,，、]\s+/g;
  const CAP_BREAK_SELECTOR = "wbr[data-cap]";             // 스크립트에서 자막의 줄을 직접 바꾸는 자리
  const CAP_BALANCE_MAX_LINES = 4;                        // 저절로 줄이 넘치는 자막을 고르게 나눌 때 시도하는 최대 줄 수
  const FIRST_PACE_CHARS_PER_SEC = 8;                      // 재 본 적이 없는 목소리: 100% 속도에서 1초에 8글자
  const PACE_MIN_SAMPLE_MS = 200;
  const AUTO_SETTLE_MIN_MS = 600;                          // 이어 재생: 다음 슬라이드를 읽기 전에 두는 최소 쉼
  const SCROLL_IDLE_MS = 100;                              // 스크롤 끝 신호가 없는 브라우저: 이만큼 스크롤 이벤트가 없으면 끝난 것으로 본다
  const CAPTION_LINE_FADE_MS = 140;                        // 자막 단어 상자가 줄을 바꿀 때 사라졌다 나타나는 시간
  const NARROW_SLIDE_PX = 560;                             // 이 폭 아래에서는 16:9를 풀고, 그림은 창 전체에서 연다
  const SENTENCE_END = /[.!?]["”’)\]]*\s*$/;
  const SENTENCE_PIECES = /[^.!?]+[.!?]+["”’)\]]*\s*|[^.!?]+$|[.!?]+\s*/g;

  // 이 문서에서만 쓰는 아이콘 (24px 격자의 선 그림)
  const EXTRA_ICONS = {
    "stop": '<rect x="5" y="5" width="14" height="14" rx="2"/>',
    "volume": '<path d="M11 5 6 9H2v6h4l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M18.4 5.6a9 9 0 0 1 0 12.8"/>',
    "captions": '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 15h4M15 15h2M7 11h2M13 11h4"/>',
    "image": '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
    "fullscreen": '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/>'
  };

  // ----- 문서 하나의 상태. init() 에서 채우고 destroy() 에서 비운다 -----
  let root = null;            // .slides-doc
  let frames = [];            // 슬라이드 자리(.slide-frame)들
  let frameSents = [];        // 슬라이드마다 그 스크립트의 문장(.sent)들
  let offsets = [];           // 슬라이드마다 앞선 문장 수
  let totalSents = 0;
  let synth = null;
  let state = Object.assign({}, DEFAULTS);
  let pace = {};              // "목소리@속도" → 길이 하나에 드는 시간(ms)
  let memory = null;          // 이 문서의 읽던 자리 (SlidesMemory 의 한 칸)
  let disposers = [];         // destroy() 에서 부를 리스너 해제 함수
  let wordMark = null;        // CSS Custom Highlight
  let reading = null;         // { index, frame, list(문장들), at, onDone, guess, waitTimer, audioData, lastWordKey }
  let autoplay = null;        // { at, timer, started, pendingAt }
  let audioEl = null;         // 사전 녹음 음원(<audio>) 재생기 (data-audio 가 붙은 슬라이드 전용)
  let audioRaf = 0;           // 음원 재생 중 단어·자막·진행 막대 동기화 rAF id
  let cueRings = new Map();   // data-key 요소 → .sl-box-ring (시계방향 회전 하이라이트)
  let cueLines = new Map();   // data-key 요소 → .sl-check-line[] (밑줄 이동 하이라이트)
  let cuePlan = null;         // 현재 문장의 짚기 계획: { slide, base, timed, lastMask }
  let circlePending = [];     // 지금 문장에서 아직 그리지 않은 동그라미: { at(문장 안 글자 위치), slide, targets }
  let cueRelayoutRaf = 0;     // 화면 크기·전체 화면 변경 시 오버레이 재계산 rAF id
  let fullOn = false;
  let fullFrame = null;
  let settingsEl = null;      // 읽기 설정 줄의 제자리 (헤더의 화면 설정 패널 안)
  let slidePop = null;        // 전체 화면 안의 설정 창
  let playbar = null;
  let captionEl = null, capText = null, capHl = null, capLast = null, capTimer = null;
  let capSent = null, capParts = null, capPart = 0;   // 자막에 띄운 문장, 그 조각들([시작, 끝]), 지금 조각
  let capMarks = [], capFit = "";                     // 문장 안의 <wbr data-cap> 자리, 줄을 나눌 때의 화면 크기·글자 크기
  let viewer = null, viewList = [], viewAt = 0, viewFrom = null;
  let rateDrag = false;
  let rateToast = null, rateToastTimer = null;   // + / - 키로 바꾼 속도를 잠깐 보여 주는 표시
  let author = "all";

  function all(selector, scope) {
    return Array.prototype.slice.call((scope || document).querySelectorAll(selector));
  }

  function icon(name) {
    return window.SiteModules.Icons.html(name);
  }

  function listen(target, type, handler, options) {
    target.addEventListener(type, handler, options);
    disposers.push(function () { target.removeEventListener(type, handler, options); });
  }

  function isActive() {
    return !!root;
  }

  // ---------------------------------------------------------------------------
  // 설정 기억: 항목마다 허용된 값인지 확인하고, 어긋나면 기본값을 쓴다
  // ---------------------------------------------------------------------------
  function loadSettings() {
    state = Object.assign({}, DEFAULTS);
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") || {};
      const isColor = function (v) { return /^#[0-9a-f]{6}$/i.test(v); };
      if (typeof saved.voice === "string") state.voice = saved.voice;
      if (typeof saved.rate === "number" && saved.rate >= RATE_MIN / 100 && saved.rate <= RATE_MAX / 100) state.rate = saved.rate;
      if (UNITS.indexOf(saved.unit) !== -1) state.unit = saved.unit;
      if (isColor(saved.cue)) state.cue = saved.cue.toLowerCase();
      if (typeof saved.caption === "boolean") state.caption = saved.caption;
      if (saved.capV === "top" || saved.capV === "bottom") state.capV = saved.capV;
      if (["left", "center", "right"].indexOf(saved.capH) !== -1) state.capH = saved.capH;
      if (isColor(saved.capBg)) state.capBg = saved.capBg.toLowerCase();
      if (typeof saved.capAlpha === "number" && saved.capAlpha >= 0 && saved.capAlpha <= 100) state.capAlpha = saved.capAlpha;
      if (typeof saved.capBlur === "number" && saved.capBlur >= 0 && saved.capBlur <= 20) state.capBlur = saved.capBlur;
      if (typeof saved.capSize === "number" && saved.capSize >= CAP_SIZE_MIN && saved.capSize <= CAP_SIZE_MAX) state.capSize = saved.capSize;
    } catch (err) {
      console.warn("[Slides] 읽기 설정을 읽지 못해 기본값으로 엽니다:", err);
    }
    pace = {};
    try {
      pace = JSON.parse(localStorage.getItem(PACE_KEY) || "{}") || {};
    } catch (err) {
      console.warn("[Slides] 읽는 빠르기 기록을 읽지 못해 어림값으로 시작합니다:", err);
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn("[Slides] 읽기 설정을 저장하지 못했습니다:", err);
    }
  }

  // ---------------------------------------------------------------------------
  // 스크립트 문단을 문장으로 나눠 <span class="sent">로 감싼다. 마침표·물음표·느낌표에서 끊는다.
  // ---------------------------------------------------------------------------
  function splitSentences(p) {
    if (p.querySelector(".sent")) return;   // 이미 나눈 문단 (같은 본문에 두 번 붙거나 직접 .sent를 적은 경우)
    const nodes = Array.prototype.slice.call(p.childNodes);
    let cur = null;
    function open() {
      if (!cur) {
        cur = document.createElement("span");
        cur.className = "sent";
        p.appendChild(cur);
      }
      return cur;
    }
    nodes.forEach(function (n) { p.removeChild(n); });
    nodes.forEach(function (n) {
      if (n.nodeType === Node.TEXT_NODE) {
        (n.nodeValue.match(SENTENCE_PIECES) || []).forEach(function (piece) {
          if (!cur && !piece.trim()) {
            p.appendChild(document.createTextNode(piece));
            return;
          }
          const lead = !cur && piece.match(/^\s+/);   // 문장 앞의 빈칸은 문장 밖에 둔다
          if (lead) {
            p.appendChild(document.createTextNode(lead[0]));
            piece = piece.slice(lead[0].length);
          }
          open().appendChild(document.createTextNode(piece));
          if (SENTENCE_END.test(piece)) cur = null;
        });
      } else {
        open().appendChild(n);
        if (SENTENCE_END.test(n.textContent)) cur = null;
      }
    });
  }

  // ---------------------------------------------------------------------------
  // 목소리
  // ---------------------------------------------------------------------------
  function docLangPattern() {
    const holder = root.closest("[lang]");
    const lang = (holder && holder.getAttribute("lang")) || document.documentElement.lang || "ko";
    return new RegExp("^" + lang.split("-")[0].replace(/[^a-z]/gi, ""), "i");
  }

  // 자동일 때 목소리를 고르는 순서. font-family처럼 앞에서부터 찾아 처음 있는 것을 쓴다.
  const VOICE_ORDER = [
    // 시스템 설정 엔진: 추후 개발. 사용자의 목소리 지문을 학습해 사용자가 읽는 것처럼 들리게 하는 엔진. 지금은 항상 없음.
    { name: "시스템 설정 엔진", find: function () { return null; } },
    { name: "Google", find: function (vs) { return vs.filter(function (v) { return /google/i.test(v.name); })[0]; } },
    { name: "Microsoft", find: function (vs) { return vs.filter(function (v) { return /microsoft/i.test(v.name); })[0]; } },
    { name: "시스템 기본", find: function (vs) { return vs.filter(function (v) { return v.default; })[0] || vs[0]; } }
  ];

  function autoVoice() {
    const voices = synth.getVoices();
    const langRe = docLangPattern();
    const matched = voices.filter(function (v) { return langRe.test(v.lang); });
    const pool = matched.length ? matched : voices;   // 문서의 언어에 맞는 목소리 안에서 먼저 고른다
    for (let i = 0; i < VOICE_ORDER.length; i++) {
      const v = VOICE_ORDER[i].find(pool);
      if (v) return v;
    }
    return null;
  }

  function isVoiceAvailable(uri) {
    if (uri === VOICE_DUBBING || uri === VOICE_TTS_AUTO) return true;
    if (!synth) return false;
    const voices = synth.getVoices();
    if (!voices.length) return true;
    return voices.some(function (v) { return v.voiceURI === uri; });
  }

  function useDubbing() {
    return state.voice === VOICE_DUBBING || !isVoiceAvailable(state.voice);
  }

  function pickVoice() {
    if (state.voice === VOICE_DUBBING || state.voice === VOICE_TTS_AUTO) return autoVoice();
    return synth.getVoices().filter(function (v) { return v.voiceURI === state.voice; })[0] || autoVoice();
  }

  function fillVoices() {
    if (!synth || !settingsEl) return;
    const select = settingsEl.querySelector("#sl-voice") || (slidePop && slidePop.querySelector("#sl-voice"));
    if (!select) return;
    const langRe = docLangPattern();
    const voices = synth.getVoices().toSorted(function (a, b) {
      return (langRe.test(b.lang) - langRe.test(a.lang)) || a.name.localeCompare(b.name);
    });
    const auto = autoVoice();
    const autoName = auto ? auto.name : "시스템 기본";
    while (select.options.length > 0) select.remove(0);

    const dubOpt = document.createElement("option");
    dubOpt.value = VOICE_DUBBING;
    dubOpt.textContent = "더빙 (없으면 자동 · " + autoName + ")";
    select.appendChild(dubOpt);

    const autoOpt = document.createElement("option");
    autoOpt.value = VOICE_TTS_AUTO;
    autoOpt.textContent = "자동 · " + autoName;
    select.appendChild(autoOpt);

    voices.forEach(function (v) {
      const o = document.createElement("option");
      o.value = v.voiceURI;
      o.textContent = v.name + " · " + v.lang;
      select.appendChild(o);
    });
    // 기억해 둔 목소리가 기기에 없으면 기본값(더빙)으로 읽는다
    select.value = isVoiceAvailable(state.voice) ? state.voice : VOICE_DUBBING;
  }

  // ---------------------------------------------------------------------------
  // 읽기 설정 줄. 헤더의 화면 설정 패널에 등록하고, 전체 화면에서는 같은 줄을 슬라이드 위 창으로 옮겨 쓴다.
  // ---------------------------------------------------------------------------
  function pill(attr, value, label) {
    return '<button class="pill-btn" type="button" ' + attr + '="' + value + '" aria-pressed="false">' + label + "</button>";
  }

  function buildSettingsPanel() {
    const box = document.createElement("div");
    box.className = "sl-settings";
    box.id = "sl-settings";
    const cuePills = CUE_PRESETS.map(function (c) {
      return '<button class="pill-btn sl-swatch-btn" type="button" data-cue-color="' + c[0] + '" aria-pressed="false"><i style="background:' + c[0] + '"></i>' + c[1] + "</button>";
    }).join("");
    box.innerHTML =
      '<div class="sl-row" data-sl-setting><label class="sl-label" for="sl-voice">목소리</label><div class="sl-line">' +
        '<select class="sl-select" id="sl-voice"><option value="">더빙</option></select></div></div>' +
      '<div class="sl-row" data-sl-setting><label class="sl-label" for="sl-rate">읽는 속도</label><div class="sl-line">' +
        '<span class="sl-range-wrap"><span class="sl-range-dots" id="sl-rate-dots" aria-hidden="true"></span>' +
        '<input class="sl-range" type="range" id="sl-rate" min="' + RATE_MIN + '" max="' + RATE_MAX + '" step="' + RATE_STEP + '" value="150"></span>' +
        '<output class="sl-range-value" id="sl-rate-value" for="sl-rate">150%</output></div></div>' +
      '<div class="sl-row" data-sl-setting><span class="sl-label">읽는 곳</span><div class="sl-line" id="sl-unit">' +
        pill("data-unit", "paragraph", "문단") + pill("data-unit", "sentence", "문장") + pill("data-unit", "word", "단어") + "</div></div>" +
      '<div class="sl-row" data-sl-setting><span class="sl-label">짚는 색</span><div class="sl-line" id="sl-cue">' + cuePills +
        '<label class="sl-color-pick" title="직접 고르기"><input type="color" id="sl-cue-color" value="#d32f2f" aria-label="짚는 색 직접 고르기"><span>직접</span></label></div></div>' +
      '<div class="sl-row" data-sl-setting><span class="sl-label">자막</span><div class="sl-line">' +
        '<span class="sl-line" id="sl-cap">' + pill("data-cap", "on", "보기") + pill("data-cap", "off", "끄기") + "</span>" +
        '<span class="sl-sep" aria-hidden="true"></span>' +
        '<span class="sl-line" id="sl-cap-v">' + pill("data-cap-v", "top", "위") + pill("data-cap-v", "bottom", "아래") + "</span>" +
        '<span class="sl-sep" aria-hidden="true"></span>' +
        '<span class="sl-line" id="sl-cap-h">' + pill("data-cap-h", "left", "왼쪽") + pill("data-cap-h", "center", "가운데") + pill("data-cap-h", "right", "오른쪽") + "</span></div></div>" +
      '<div class="sl-row" data-sl-setting><span class="sl-label">자막 모양</span><div class="sl-line">' +
        '<label class="sl-color-pick is-on" title="자막 배경색"><input type="color" id="sl-cap-bg" value="#000000" aria-label="자막 배경색"><span>배경색</span></label>' +
        '<span class="sl-sep" aria-hidden="true"></span>' +
        '<label class="sl-range-label" for="sl-cap-alpha">불투명도</label>' +
        '<span class="sl-range-wrap is-short"><input class="sl-range" type="range" id="sl-cap-alpha" min="0" max="100" step="5" value="30"></span>' +
        '<output class="sl-range-value" id="sl-cap-alpha-value" for="sl-cap-alpha">30%</output>' +
        '<span class="sl-sep" aria-hidden="true"></span>' +
        '<label class="sl-range-label" for="sl-cap-blur">흐림</label>' +
        '<span class="sl-range-wrap is-short"><input class="sl-range" type="range" id="sl-cap-blur" min="0" max="20" step="1" value="4"></span>' +
        '<output class="sl-range-value" id="sl-cap-blur-value" for="sl-cap-blur">4px</output>' +
        '<span class="sl-sep" aria-hidden="true"></span>' +
        '<label class="sl-range-label" for="sl-cap-size">글자 크기</label>' +
        '<span class="sl-range-wrap is-short"><input class="sl-range" type="range" id="sl-cap-size" min="' + CAP_SIZE_MIN + '" max="' + CAP_SIZE_MAX + '" step="' + CAP_SIZE_STEP + '" value="100"></span>' +
        '<output class="sl-range-value" id="sl-cap-size-value" for="sl-cap-size">100%</output></div></div>';

    const q = function (selector) { return box.querySelector(selector); };

    // 자석 지점의 점
    RATE_SNAPS.forEach(function (v) {
      const dot = document.createElement("i");
      dot.dataset.at = v;
      dot.style.left = ((v - RATE_MIN) / (RATE_MAX - RATE_MIN) * 100) + "%";
      q("#sl-rate-dots").appendChild(dot);
    });

    q("#sl-voice").addEventListener("change", function (e) {
      state.voice = e.target.value;
      saveSettings();
      if (reading) startTts(reading.index, reading.onDone, true, reading.at);
    });
    // 읽는 속도: 마우스나 손가락으로 끌 때만 자석 지점에 붙인다. 키보드는 5%씩 그대로 움직인다(붙으면 빠져나올 수 없다).
    const rate = q("#sl-rate");
    rate.addEventListener("pointerdown", function () { rateDrag = true; });
    rate.addEventListener("keydown", function () { rateDrag = false; });
    rate.addEventListener("input", function () {
      let v = Number(rate.value);
      if (rateDrag) RATE_SNAPS.forEach(function (snap) { if (Math.abs(v - snap) <= RATE_SNAP_RANGE) v = snap; });
      state.rate = v / 100;
      paintSettings();
      saveSettings();
      if (reading && reading.audioData && audioEl) audioEl.playbackRate = audioRate();
    });
    q("#sl-unit").addEventListener("click", function (e) {
      const b = e.target.closest("[data-unit]");
      if (!b) return;
      state.unit = b.dataset.unit;
      paintSettings();
      saveSettings();
      paintTts();
    });
    q("#sl-cue").addEventListener("click", function (e) {
      const b = e.target.closest("[data-cue-color]");
      if (b) setOption("cue", b.dataset.cueColor);
    });
    q("#sl-cue-color").addEventListener("input", function (e) { setOption("cue", e.target.value.toLowerCase()); });
    q("#sl-cap").addEventListener("click", function (e) {
      const b = e.target.closest("[data-cap]");
      if (b) setOption("caption", b.dataset.cap === "on");
    });
    q("#sl-cap-v").addEventListener("click", function (e) {
      const b = e.target.closest("[data-cap-v]");
      if (b) setOption("capV", b.dataset.capV);
    });
    q("#sl-cap-h").addEventListener("click", function (e) {
      const b = e.target.closest("[data-cap-h]");
      if (b) setOption("capH", b.dataset.capH);
    });
    q("#sl-cap-bg").addEventListener("input", function (e) { setOption("capBg", e.target.value.toLowerCase()); });
    q("#sl-cap-alpha").addEventListener("input", function (e) { setOption("capAlpha", Number(e.target.value)); });
    q("#sl-cap-blur").addEventListener("input", function (e) { setOption("capBlur", Number(e.target.value)); });
    q("#sl-cap-size").addEventListener("input", function (e) { setOption("capSize", Number(e.target.value)); });
    return box;
  }

  // 짚는 색과 자막 값 하나를 바꾸고 화면에 바로 반영한다
  function setOption(key, value) {
    state[key] = value;
    paintSettings();
    saveSettings();
    paintFull();
    paintCaption();
  }

  // 설정 줄은 헤더 패널과 전체 화면의 창 사이를 오가므로 두 곳에서 모두 찾는다
  function settingNodes(selector) {
    let nodes = settingsEl ? all(selector, settingsEl) : [];
    if (slidePop) nodes = nodes.concat(all(selector, slidePop));
    return nodes;
  }

  function paintSettings() {
    // 짚는 색과 자막 모양은 진행 막대(body)와 헤더 패널에서도 쓰이므로 :root 에 적는다 (destroy 에서 지운다)
    const rootStyle = document.documentElement.style;
    const cr = parseInt(state.capBg.slice(1, 3), 16), cg = parseInt(state.capBg.slice(3, 5), 16), cb = parseInt(state.capBg.slice(5, 7), 16);
    rootStyle.setProperty("--sl-cue", state.cue);
    rootStyle.setProperty("--sl-cap-bg", "rgba(" + cr + ", " + cg + ", " + cb + ", " + (state.capAlpha / 100) + ")");
    // 자막 글자색은 배경의 밝기에 맞춰 고른다
    rootStyle.setProperty("--sl-cap-fg", (0.299 * cr + 0.587 * cg + 0.114 * cb) > 150 ? "#111" : "#fff");
    rootStyle.setProperty("--sl-cap-blur", state.capBlur ? "blur(" + state.capBlur + "px)" : "none");
    rootStyle.setProperty("--sl-cap-scale", String(state.capSize / 100));
    if (!settingsEl) return;

    const pct = Math.round(state.rate * 100);
    const press = function (selector, isOn) {
      settingNodes(selector).forEach(function (b) { b.setAttribute("aria-pressed", String(!!isOn(b))); });
    };
    const setValue = function (selector, value) { settingNodes(selector).forEach(function (n) { n.value = value; }); };
    const setText = function (selector, text) { settingNodes(selector).forEach(function (n) { n.textContent = text; }); };

    setValue("#sl-rate", pct);
    setText("#sl-rate-value", pct + "%");
    settingNodes("#sl-rate-dots i").forEach(function (d) { d.classList.toggle("is-on", Number(d.dataset.at) === pct); });
    press("#sl-unit .pill-btn", function (b) { return b.dataset.unit === state.unit; });
    let isPreset = false;
    press("#sl-cue [data-cue-color]", function (b) {
      const on = b.dataset.cueColor === state.cue;
      if (on) isPreset = true;
      return on;
    });
    setValue("#sl-cue-color", state.cue);
    settingNodes("#sl-cue-color").forEach(function (n) { n.parentNode.classList.toggle("is-on", !isPreset); });
    press("#sl-cap .pill-btn", function (b) { return (b.dataset.cap === "on") === state.caption; });
    press("#sl-cap-v .pill-btn", function (b) { return b.dataset.capV === state.capV; });
    press("#sl-cap-h .pill-btn", function (b) { return b.dataset.capH === state.capH; });
    setValue("#sl-cap-bg", state.capBg);
    setValue("#sl-cap-alpha", state.capAlpha);
    setText("#sl-cap-alpha-value", state.capAlpha + "%");
    setValue("#sl-cap-blur", state.capBlur);
    setText("#sl-cap-blur-value", state.capBlur + "px");
    setValue("#sl-cap-size", state.capSize);
    setText("#sl-cap-size-value", state.capSize + "%");
  }

  // 전체 화면 안의 설정 창. 브라우저의 popover(<dialog popover="auto">)로 띄운다.
  // 창 밖을 누르거나 Esc 를 누르면 브라우저가 닫고, 톱니 단추가 여닫는 단추(popovertarget)라 다시 누르면 닫힌다.
  // 내용은 헤더 설정의 읽기 줄(data-sl-setting)을 열 때 옮겨 와 쓰고, 닫힐 때 제자리로 돌려놓는다.
  let popEl = null;

  function buildSlidePop() {
    if (popEl || !settingsEl) return popEl;
    popEl = document.createElement("dialog");
    popEl.className = "sl-settings sl-settings-pop";
    popEl.setAttribute("popover", "auto");
    popEl.setAttribute("aria-label", "읽기 설정");
    popEl.addEventListener("beforetoggle", function (e) {
      if (e.newState !== "open") return;
      // 위층(top layer)에 뜨므로 자리는 톱니 단추에 맞춰 직접 정한다
      const gear = fullFrame && fullFrame.querySelector(".sl-gear");
      if (gear) {
        const r = gear.getBoundingClientRect();
        popEl.style.setProperty("--pop-top", Math.round(r.bottom + 6) + "px");
        popEl.style.setProperty("--pop-right", Math.max(8, Math.round(window.innerWidth - r.right)) + "px");
      }
      all("[data-sl-setting]", settingsEl).forEach(function (row) { popEl.appendChild(row); });
      slidePop = popEl;
      all(".sl-gear", root).forEach(function (g) { g.setAttribute("aria-expanded", "true"); });
    });
    popEl.addEventListener("toggle", function (e) {
      if (e.newState === "closed") restoreSlideSettingRows();
    });
    return popEl;
  }

  // 설정 줄을 헤더의 설정 패널로 돌려놓는다. 닫힘 신호(toggle)는 늦게 오므로 닫는 쪽에서도 바로 부른다.
  function restoreSlideSettingRows() {
    if (popEl && settingsEl) all("[data-sl-setting]", popEl).forEach(function (row) { settingsEl.appendChild(row); });
    slidePop = null;
    if (root) all(".sl-gear", root).forEach(function (g) { g.setAttribute("aria-expanded", "false"); });
  }

  function closeSlideSettings() {
    if (!popEl) return;
    if (popEl.matches(":popover-open")) popEl.hidePopover();
    restoreSlideSettingRows();
  }

  // 톱니 단추를 누를 때: 닫혀 있으면 창을 그 슬라이드 자리로 옮겨 둔다. 여닫는 일은 popovertarget 이 한다.
  function prepareSlideSettings(frame) {
    if (!fullOn || !buildSlidePop()) return;
    if (!popEl.matches(":popover-open") && popEl.parentNode !== frame) frame.appendChild(popEl);
  }

  // ---------------------------------------------------------------------------
  // 자막: 전체 화면에서 지금 읽는 문장을 정해 둔 자리에 보여 준다. 읽기를 멈춘 동안에도 멈춘 문장을 계속 보여 준다.
  // ---------------------------------------------------------------------------
  function removeCaption() {
    clearTimeout(capTimer);
    if (captionEl) captionEl.remove();
    captionEl = null;
    capLast = null;
    capSent = null;
    capParts = null;
    capPart = 0;
    capMarks = [];
    capFit = "";
  }

  /**
   * 자막에 띄울 조각으로 문장을 나눈다. 단위는 문장 하나지만, 문장이 길면 쉼표에서 끊는다.
   *   - 짧은 문장(CAP_SPLIT_MIN_SENTENCE 이하)은 끊지 않는다.
   *   - 나열(예시)의 쉼표에서는 끊지 않는다: 쉼표 앞 토막이 짧거나, 다음 쉼표까지의 토막이 짧으면 나열로 본다.
   *   - 끊은 조각이 너무 짧으면(CAP_SPLIT_MIN_PART 미만) 옆 조각에 붙인다.
   * @param {string} text 문장
   * @returns {number[][]} 조각마다 [시작, 끝] 글자 위치. 끊지 않으면 조각 하나
   */
  function captionParts(text) {
    const whole = [[0, text.length]];
    if (text.trim().length <= CAP_SPLIT_MIN_SENTENCE) return whole;
    // 괄호 안의 쉼표는 끊는 자리에 넣지 않는다 (예: (CDO, Collateralized Debt Obligation))
    function parenDepthAt(idx) {
      let depth = 0;
      for (let k = 0; k < idx; k++) {
        const ch = text[k];
        if (ch === "(" || ch === "（" || ch === "[") depth++;
        else if ((ch === ")" || ch === "）" || ch === "]") && depth > 0) depth--;
      }
      return depth;
    }
    const commas = [];   // 쉼표마다 [쉼표 자리, 다음 조각이 시작하는 자리]
    let m;
    CAP_COMMA.lastIndex = 0;
    while ((m = CAP_COMMA.exec(text))) {
      if (parenDepthAt(m.index) === 0) commas.push([m.index, m.index + m[0].length]);
    }
    if (!commas.length) return whole;

    const parts = [];
    let from = 0;
    commas.forEach(function (comma, i) {
      const before = text.slice(i ? commas[i - 1][1] : 0, comma[0]).trim().length;
      const after = i + 1 < commas.length ? text.slice(comma[1], commas[i + 1][0]).trim().length : Infinity;
      if (before <= CAP_LIST_ITEM_MAX || after <= CAP_LIST_ITEM_MAX) return;       // 나열의 쉼표
      if (text.slice(from, comma[1]).trim().length < CAP_SPLIT_MIN_PART) return;   // 조각이 너무 짧다
      parts.push([from, comma[1]]);
      from = comma[1];
    });
    parts.push([from, text.length]);
    const last = parts[parts.length - 1];
    if (parts.length > 1 && text.slice(last[0], last[1]).trim().length < CAP_SPLIT_MIN_PART) {
      parts.pop();
      parts[parts.length - 1][1] = text.length;
    }
    return parts;
  }

  // 문장 안의 <wbr data-cap> 자리(문장 글자 위치)를 모은다. 자막은 그 자리에서 줄을 바꾼다.
  function captionMarks(sent) {
    const marks = [];
    let pos = 0;
    (function walk(node) {
      for (let c = node.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === Node.TEXT_NODE) pos += c.nodeValue.length;
        else if (c.nodeType === Node.ELEMENT_NODE) {
          if (c.matches(CAP_BREAK_SELECTOR)) marks.push(pos);
          else walk(c);
        }
      }
    })(sent);
    return marks;
  }

  // 자막 줄 나누기를 다시 해야 하는지 가리는 값: 창 크기 · 글자 크기 · 가로 자리
  function captionFitKey() {
    return window.innerWidth + "x" + window.innerHeight + "|" + state.capSize + "|" + state.capH;
  }

  // 자막 글자를 breaks 자리에서 <br>로 나눠 넣는다. 글자는 하나도 빼지 않으므로 글자 위치(단어 상자)는 그대로다.
  function fillCaption(text, breaks) {
    capText.replaceChildren();
    let from = 0;
    breaks.concat([text.length]).forEach(function (at, i) {
      if (i) capText.appendChild(document.createElement("br"));
      capText.appendChild(document.createTextNode(text.slice(from, at)));
      from = at;
    });
  }

  // 자막이 지금 몇 줄로 보이는지 센다
  function captionLines() {
    const range = document.createRange();
    range.selectNodeContents(capText);
    const tops = new Set();
    Array.prototype.forEach.call(range.getClientRects(), function (r) {
      if (r.width > 1) tops.add(Math.round(r.top));
    });
    return tops.size;
  }

  /**
   * 넘쳐서 여러 줄이 되는 자막을 고르게 나눌 자리를 고른다. 한 줄로 늘어놓은 폭을 재서,
   * 띄어쓰기 자리 가운데 n 등분 지점에 가장 가까운 곳에서 끊는다 (2줄이면 대략 가운데).
   * @param {string} text 자막 조각 (capText 에 한 줄로 들어 있어야 한다)
   * @param {number} n 나눌 줄 수
   * @returns {number[]} 줄을 바꿀 글자 위치들
   */
  function balancedBreaks(text, n) {
    const node = capText.firstChild;
    const range = document.createRange();
    const widthTo = function (at) {
      range.setStart(node, 0);
      range.setEnd(node, at);
      return range.getBoundingClientRect().width;
    };
    capText.style.whiteSpace = "nowrap";
    const total = widthTo(text.length);
    const spots = [];   // [다음 줄이 시작하는 자리, 그 앞까지의 폭]
    text.replace(/\s+/g, function (m, i) {
      if (i > 0 && i + m.length < text.length) spots.push([i + m.length, widthTo(i)]);
      return m;
    });
    capText.style.whiteSpace = "";
    const picked = [];
    let from = 0;
    for (let k = 1; k < n; k++) {
      const goal = total * k / n;
      let best = null;
      spots.forEach(function (s, i) {
        if (i < from) return;
        if (!best || Math.abs(s[1] - goal) < Math.abs(best[1][1] - goal)) best = [i, s];
      });
      if (!best) break;
      picked.push(best[1][0]);
      from = best[0] + 1;
    }
    return picked;
  }

  // 자막 조각을 넣는다. <wbr data-cap> 이 있으면 그 자리에서, 없는데 넘쳐서 여러 줄이 되면 고르게 나눠 줄을 바꾼다.
  function layCaption(text, marks) {
    capFit = captionFitKey();
    if (marks.length) {
      fillCaption(text, marks);
      return;
    }
    fillCaption(text, []);
    const lines = captionLines();
    if (lines < 2 || !capText.firstChild) return;
    // 고르게 나눈 줄이 다시 넘치면 한 줄씩 늘려 다시 나눈다
    for (let n = lines; n <= CAP_BALANCE_MAX_LINES; n++) {
      fillCaption(text, []);
      const breaks = balancedBreaks(text, n);
      if (!breaks.length) return;
      fillCaption(text, breaks);
      if (captionLines() <= breaks.length + 1) return;
    }
  }

  // 자막에 지금 조각을 띄운다. 조각이 바뀌면 단어 상자를 감추고, 다음 단어 신호에서 새 자리에 나타난다.
  function showCapPart() {
    const part = capParts[capPart];
    const text = capSent.textContent.slice(part[0], part[1]).replace(/\s+$/, "");
    if (capText.textContent !== text || state.unit !== "word" || capFit !== captionFitKey()) {
      clearTimeout(capTimer);
      const marks = capMarks
        .filter(function (m) { return m > part[0] && m < part[0] + text.length; })
        .map(function (m) { return m - part[0]; });
      layCaption(text, marks);
      capHl.classList.remove("is-slide");
      capHl.style.opacity = 0;
      capLast = null;
    }
  }

  // 읽는 자리(문장 안의 글자 위치)가 다음 조각으로 넘어가면 자막을 그 조각으로 바꾼다
  function followCaption(start) {
    if (!captionEl || !capParts) return;
    let i = capParts.length - 1;
    while (i > 0 && start < capParts[i][0]) i--;
    if (i === capPart) return;
    capPart = i;
    showCapPart();
  }

  // 자막에 띄울 문장: 읽는 중이면 그 문장, 멈춰 있으면 보고 있는 슬라이드에서 멈춘(다음에 읽을) 문장.
  // 한 번도 읽지 않은 슬라이드에는 자막을 띄우지 않는다.
  function captionSentence() {
    if (reading) return reading.list[reading.at];
    if (!fullOn || !fullFrame) return null;
    const i = frames.indexOf(fullFrame);
    const list = frameSents[i] || [];
    if (!list.length || !memory.heard[i]) return null;
    return list[Math.min(memory.resume[i] || 0, list.length - 1)];
  }

  function paintCaption() {
    const sent = captionSentence();
    if (!(fullOn && sent && state.caption)) {
      removeCaption();
      return;
    }
    if (!captionEl) {
      captionEl = document.createElement("div");
      captionEl.className = "sl-caption";
      capHl = document.createElement("span");
      capHl.className = "sl-caption-hl";
      capText = document.createElement("span");
      capText.className = "sl-caption-text";
      captionEl.appendChild(capHl);
      captionEl.appendChild(capText);
    }
    if (captionEl.parentNode !== root) root.appendChild(captionEl);
    captionEl.dataset.v = state.capV;
    captionEl.dataset.h = state.capH;
    if (capSent !== sent) {
      capSent = sent;
      capParts = captionParts(sent.textContent);
      capMarks = captionMarks(sent);
      capPart = 0;
    }
    showCapPart();
  }

  function placeCapHl(box) {
    capHl.style.left = box.x + "px";
    capHl.style.top = box.y + "px";
    capHl.style.width = box.w + "px";
    capHl.style.height = box.h + "px";
  }

  // 자막의 단어 상자를 옮긴다. 같은 줄이면 미끄러지고, 줄이 바뀌면 사라졌다가 새 자리에서 나타난다.
  // 자막 글자 위치 -> 그 글자가 든 글자 마디와 마디 안의 자리. 자막은 줄마다 마디가 나뉘어 있다(<br> 사이).
  // 줄 경계의 자리는 시작이면 다음 줄 처음, 끝이면 앞 줄 끝으로 본다.
  function capPoint(offset, isEnd) {
    let last = null;
    for (let c = capText.firstChild; c; c = c.nextSibling) {
      if (c.nodeType !== Node.TEXT_NODE) continue;
      last = c;
      if (offset < c.length || (isEnd && offset === c.length)) return [c, offset];
      offset -= c.length;
    }
    return last ? [last, last.length] : null;
  }

  function moveCapHl(start, len) {
    if (!captionEl || !len) return;
    const a = capPoint(start, false), b = capPoint(start + len, true);
    if (!a || !b) return;
    const range = document.createRange();
    range.setStart(a[0], a[1]);
    range.setEnd(b[0], b[1]);
    const rect = range.getClientRects()[0];
    if (!rect) return;
    const base = captionEl.getBoundingClientRect();
    const box = { x: rect.left - base.left - 3, y: rect.top - base.top, w: rect.width + 6, h: rect.height };
    clearTimeout(capTimer);
    if (!capLast) {
      capHl.classList.remove("is-slide");
      placeCapHl(box);
      capHl.style.opacity = 1;
    } else if (Math.abs(box.y - capLast.y) > 2) {
      capHl.classList.remove("is-slide");
      capHl.style.opacity = 0;
      capTimer = setTimeout(function () {
        if (!captionEl) return;
        placeCapHl(box);
        capHl.style.opacity = 1;
      }, CAPTION_LINE_FADE_MS);
    } else {
      capHl.classList.add("is-slide");
      placeCapHl(box);
      capHl.style.opacity = 1;
    }
    capLast = box;
  }

  // ---------------------------------------------------------------------------
  // 읽는 곳 표시와 슬라이드 짚기
  // ---------------------------------------------------------------------------
  function slideBoxMetrics(slide) {
    const sw = slide.clientWidth, sh = slide.clientHeight;
    if (!sw || !sh) return null;
    const rect = slide.getBoundingClientRect();
    const cs = getComputedStyle(slide);
    return {
      left: rect.left + (parseFloat(cs.borderLeftWidth) || 0),
      top: rect.top + (parseFloat(cs.borderTopWidth) || 0),
      w: sw,
      h: sh
    };
  }

  function createBoxRing() {
    const ring = document.createElement("div");
    ring.className = "sl-box-ring";
    ring.setAttribute("aria-hidden", "true");
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("preserveAspectRatio", "none");
    [
      "sl-ring-base",
      "sl-ring-w sl-ring-w1", "sl-ring-w sl-ring-w2", "sl-ring-w sl-ring-w3", "sl-ring-w sl-ring-w4",
      "sl-ring-w sl-ring-w5", "sl-ring-w sl-ring-w6", "sl-ring-w sl-ring-w7", "sl-ring-w sl-ring-w8"
    ].forEach(function (cls) {
      const r = document.createElementNS(SVG_NS, "rect");
      r.setAttribute("class", cls);
      r.setAttribute("pathLength", "100");
      svg.appendChild(r);
    });
    ring.appendChild(svg);
    return ring;
  }

  function layoutBoxRing(ring, target, m) {
    const tRect = target.getBoundingClientRect();
    if (tRect.width === 0 && tRect.height === 0) return false;
    const pad = Math.max(3, m.w * 0.0032);
    const minDim = Math.max(10, m.w * 0.011);
    const cx = (tRect.left + tRect.right) / 2 - m.left;
    const cy = (tRect.top + tRect.bottom) / 2 - m.top;
    const rw = Math.max(tRect.width + pad * 2, minDim);
    const rh = Math.max(tRect.height + pad * 2, minDim);
    const x1 = Math.max(2, cx - rw / 2);
    const y1 = Math.max(2, cy - rh / 2);
    const x2 = Math.min(m.w - 2, cx + rw / 2);
    const y2 = Math.min(m.h - 2, cy + rh / 2);
    const w = x2 - x1, h = y2 - y1;
    if (w <= 0 || h <= 0) return false;

    ring.style.left = (x1 / m.w * 100).toFixed(3) + "%";
    ring.style.top = (y1 / m.h * 100).toFixed(3) + "%";
    ring.style.width = (w / m.w * 100).toFixed(3) + "%";
    ring.style.height = (h / m.h * 100).toFixed(3) + "%";

    // 슬라이드 폭을 1000 단위로 정규화해 전체 화면에서도 선 굵기와 모서리 반지름이 비례하도록 맞춘다
    const scale = 1000 / m.w;
    const vw = w * scale, vh = h * scale;
    const rawR = parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0;
    const rx = Math.min(vw / 2, vh / 2, rawR > 0 ? (rawR + pad) * scale : Math.max(6, Math.min(10, Math.min(vw, vh) * 0.2)));
    const svg = ring.firstChild;
    svg.setAttribute("viewBox", "0 0 " + vw.toFixed(2) + " " + vh.toFixed(2));
    for (let i = 0; i < svg.childNodes.length; i++) {
      const r = svg.childNodes[i];
      r.setAttribute("x", "0");
      r.setAttribute("y", "0");
      r.setAttribute("width", vw.toFixed(2));
      r.setAttribute("height", vh.toFixed(2));
      r.setAttribute("rx", rx.toFixed(2));
      r.setAttribute("ry", rx.toFixed(2));
    }
    const dur = Math.min(4.2, Math.max(2.4, (w + h) * 2 / 280));
    ring.style.setProperty("--sl-orbit-dur", dur.toFixed(2) + "s");
    return true;
  }

  // 체크 대상 문장의 각 시각 줄(좌표)을 모은다. 위첨자·굵은 글씨 등은 같은 줄로 합친다
  function collectTextLines(target) {
    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const lines = [];
    let node;
    while ((node = walker.nextNode())) {
      const val = node.nodeValue;
      const start = val.search(/\S/);
      if (start === -1) continue;
      let end = val.length;
      while (end > start && /\s/.test(val[end - 1])) end--;
      range.setStart(node, start);
      range.setEnd(node, end);
      const rects = range.getClientRects();
      for (let i = 0; i < rects.length; i++) {
        const r = rects[i];
        if (r.width < 0.5 || r.height < 0.5) continue;
        const midY = (r.top + r.bottom) / 2;
        let hit = null;
        for (let j = 0; j < lines.length; j++) {
          const g = lines[j];
          if (Math.abs(midY - g.midY) < Math.max(g.h, r.height) * 0.65) { hit = g; break; }
        }
        if (hit) {
          hit.left = Math.min(hit.left, r.left);
          hit.right = Math.max(hit.right, r.right);
          hit.bottom = Math.max(hit.bottom, r.bottom);
          if (r.height > hit.h) { hit.midY = midY; hit.h = r.height; }
        } else {
          lines.push({ left: r.left, right: r.right, bottom: r.bottom, midY: midY, h: r.height });
        }
      }
    }
    lines.sort(function (a, b) { return a.bottom - b.bottom; });
    return lines;
  }

  function mountCheckLines(slide, target, m) {
    if (typeof SVGElement !== "undefined" && target instanceof SVGElement) return null;
    // 커스텀 형광펜·스케치 카드(.hl-pen · .qd)에는 일반 밑줄을 덧그리지 않는다
    if (target.matches && target.matches(".hl-pen, .qd")) return null;
    const lines = collectTextLines(target);
    if (!lines.length) return null;

    let totalW = 0;
    for (let i = 0; i < lines.length; i++) totalW += Math.max(1, lines[i].right - lines[i].left);
    const beamPx = Math.max(28, totalW * 0.38);
    const dur = Math.min(4.2, Math.max(2.25, totalW / 213));
    const els = [];
    let offset = 0;
    for (let i = 0; i < lines.length; i++) {
      const g = lines[i];
      const lw = Math.max(1, g.right - g.left);
      const left = Math.max(0, g.left - m.left);
      const width = Math.min(m.w - left, lw);
      const top = Math.min(m.h - 3, Math.max(0, g.bottom - m.top + Math.max(1, m.w * 0.0012)));
      const el = document.createElement("span");
      el.className = "sl-check-line";
      el.setAttribute("aria-hidden", "true");
      el.style.left = (left / m.w * 100).toFixed(3) + "%";
      el.style.top = (top / m.h * 100).toFixed(3) + "%";
      el.style.width = (width / m.w * 100).toFixed(3) + "%";
      el.style.setProperty("--sl-beam-w", (beamPx / lw * 100).toFixed(2) + "%");
      el.style.setProperty("--sl-from", ((-1 - offset / beamPx) * 100).toFixed(2) + "%");
      el.style.setProperty("--sl-to", (((totalW - offset) / beamPx) * 100).toFixed(2) + "%");
      el.style.setProperty("--sl-sweep-dur", dur.toFixed(2) + "s");
      slide.appendChild(el);
      els.push(el);
      offset += lw;
    }
    return els;
  }

  function removeCueRing(target) {
    const ring = cueRings.get(target);
    if (ring) {
      ring.remove();
      cueRings.delete(target);
    }
    target.classList.remove("has-ring");
  }

  function removeCheckLines(target) {
    const els = cueLines.get(target);
    if (els) {
      els.forEach(function (el) { el.remove(); });
      cueLines.delete(target);
    }
  }

  function relayoutCueOverlays() {
    cueRelayoutRaf = 0;
    if (!root || !reading) return;
    const slide = reading.frame.querySelector(".slide");
    if (!slide) return;
    const m = slideBoxMetrics(slide);
    if (!m) return;
    cueRings.forEach(function (ring, target) {
      if (ring.parentNode === slide) layoutBoxRing(ring, target, m);
    });
    const entries = Array.from(cueLines.entries());
    entries.forEach(function (pair) {
      const target = pair[0], oldEls = pair[1];
      oldEls.forEach(function (el) { el.remove(); });
      cueLines.delete(target);
      if (slide.contains(target)) {
        const nextEls = mountCheckLines(slide, target, m);
        if (nextEls) cueLines.set(target, nextEls);
      }
    });
  }

  function scheduleCueRelayout() {
    if (!reading || cueRelayoutRaf) return;
    cueRelayoutRaf = requestAnimationFrame(relayoutCueOverlays);
  }

  // el 안에서 node 앞에 있는 글자 수 (문장 안의 글자 위치)
  function textOffsetIn(el, node) {
    const range = document.createRange();
    range.setStart(el, 0);
    range.setEndBefore(node);
    return range.toString().length;
  }

  // 읽는 낱말이 [start, start+len) 일 때, 그 자리에 닿은 동그라미를 그린다
  function fireCircles(start, len) {
    if (!circlePending.length) return;
    const reach = start + Math.max(1, len);
    circlePending = circlePending.filter(function (c) {
      if (c.at >= reach) return true;
      c.targets.forEach(function (target) { drawCircle(target, c.slide); });
      return false;
    });
  }

  /**
   * target 둘레에 손으로 그린 듯한 동그라미를 그린다. 6시에서 출발해 시계 방향으로 돌고, 출발점을 조금 지나쳐 끝낸다.
   * 반지름의 흔들림 · 기울기 · 지나치는 정도는 그릴 때마다 조금씩 다르다.
   */
  function drawCircle(target, slide) {
    const s = slide.getBoundingClientRect(), t = target.getBoundingClientRect();
    if (!t.width || !t.height) return;
    const ox = s.left + slide.clientLeft, oy = s.top + slide.clientTop;
    const w = slide.clientWidth, h = slide.clientHeight;
    const cx = t.left - ox + t.width / 2, cy = t.top - oy + t.height / 2;
    const rx = t.width / 2 + Math.max(6, t.height * 0.45), ry = t.height / 2 + Math.max(5, t.height * 0.35);
    const rnd = function (a, b) { return a + Math.random() * (b - a); };
    const tilt = rnd(-0.1, 0.1), p1 = rnd(0, 6.28), p2 = rnd(0, 6.28);
    const sweep = Math.PI * 2 + rnd(CIRCLE_OVERSHOOT[0], CIRCLE_OVERSHOOT[1]);
    const grow = rnd(0.05, 0.1);   // 끝으로 갈수록 조금 벌어져, 출발한 선과 겹치지 않고 비껴 지나간다
    const pts = [];
    for (let i = 0; i <= CIRCLE_STEPS; i++) {
      const k = i / CIRCLE_STEPS;
      const a = Math.PI / 2 + sweep * k;   // 화면은 y 가 아래로 자라므로 각이 커지면 시계 방향(6 → 9 → 12 → 3시)
      const r = (1 + 0.045 * Math.sin(2 * a + p1) + 0.03 * Math.sin(3 * a + p2)) * (1 + grow * (k - 0.5));
      const x = rx * r * Math.cos(a), y = ry * r * Math.sin(a);
      pts.push([cx + x * Math.cos(tilt) - y * Math.sin(tilt), cy + x * Math.sin(tilt) + y * Math.cos(tilt)]);
    }
    let d = "M" + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
      d += "Q" + pts[i][0].toFixed(1) + " " + pts[i][1].toFixed(1) + " " + mx.toFixed(1) + " " + my.toFixed(1);
    }
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "sl-circle");
    svg.setAttribute("viewBox", "0 0 " + w + " " + h);
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", d);
    path.style.strokeWidth = Math.max(2, w * 0.0035) + "px";
    svg.appendChild(path);
    slide.appendChild(svg);
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const len = path.getTotalLength();
    path.style.strokeDasharray = len + " " + len;
    path.style.strokeDashoffset = String(len);
    path.getBoundingClientRect();   // 시작 상태를 먼저 그리게 한다
    path.style.transition = "stroke-dashoffset " + CIRCLE_DRAW_MS + "ms cubic-bezier(.45,.05,.35,1)";
    path.style.strokeDashoffset = "0";
  }

  function renderCues(slide, wantUnderline, wantBox, wantCheck) {
    all(".cue-underline", root).forEach(function (t) {
      if (!wantUnderline.has(t)) t.classList.remove("cue-underline");
    });
    all(".cue-box", root).forEach(function (t) {
      if (!wantBox.has(t)) {
        t.classList.remove("cue-box");
        removeCueRing(t);
      }
    });
    Array.from(cueRings.keys()).forEach(function (t) {
      if (!wantBox.has(t) || !slide.contains(t)) removeCueRing(t);
    });
    all(".cue-check", root).forEach(function (t) {
      if (!slide.contains(t)) {
        t.classList.remove("cue-check");
        removeCheckLines(t);
      }
    });
    // 밑줄 애니메이션은 현재 재생 중인 대상에만 표시하고, 실행이 끝나면 즉시 밑줄을 제거한다
    Array.from(cueLines.keys()).forEach(function (t) {
      if (!wantCheck.has(t) || !slide.contains(t)) removeCheckLines(t);
    });

    const m = slideBoxMetrics(slide);

    wantUnderline.forEach(function (t) { t.classList.add("cue-underline"); });

    wantBox.forEach(function (t) {
      const hadRing = cueRings.has(t) && cueRings.get(t).parentNode === slide;
      t.classList.add("cue-box");
      if (hadRing) return;
      // SVG 선 강조(.curve · .dg · .l-svg · .w-svg 등)처럼 outline 을 끈 대상은 원래 선 강조를 존중한다
      if (!m || getComputedStyle(t).outlineStyle === "none") return;
      const ring = createBoxRing();
      if (layoutBoxRing(ring, t, m)) {
        slide.appendChild(ring);
        cueRings.set(t, ring);
        t.classList.add("has-ring");
      }
    });

    wantCheck.forEach(function (t) {
      t.classList.add("cue-check");
      if (cueLines.has(t) || !m) return;
      const els = mountCheckLines(slide, t, m);
      if (els) cueLines.set(t, els);
    });
  }

  // 읽는 낱말이 [start, start+len) 일 때, 문장 안의 부분 구절 data-cue 를 핀포인트로 전환한다
  function syncTimedCues(start, len, force) {
    if (!cuePlan) return;
    const timed = cuePlan.timed;
    if (!force && !timed.length) return;
    const reach = start + Math.max(1, len);
    let mask = "";
    for (let i = 0; i < timed.length; i++) {
      const c = timed[i];
      mask += (start < c.end && reach > c.start) ? "1" : "0";
    }
    if (!force && mask === cuePlan.lastMask) return;
    cuePlan.lastMask = mask;

    const wantUnderline = new Set(cuePlan.base.u);
    const wantBox = new Set(cuePlan.base.b);
    const wantCheck = new Set(cuePlan.base.c);
    for (let i = 0; i < timed.length; i++) {
      if (mask[i] !== "1") continue;
      const c = timed[i];
      const bucket = c.how === "box" ? wantBox : (c.how === "check" ? wantCheck : wantUnderline);
      c.targets.forEach(function (t) { bucket.add(t); });
    }
    renderCues(cuePlan.slide, wantUnderline, wantBox, wantCheck);
  }

  // 지금 읽는 문장에 걸린 data-cue를 모은다: 문단·전체 문장 단위와 문장 안 부분 구절 단위를 구분해 핀포인트로 짚는다.
  // 같은 대상이 이어지면 기존 오버레이를 유지해 애니메이션이 끊기지 않게 한다.
  function applyCues(sent) {
    const slide = reading.frame.querySelector(".slide");
    if (!slide) return;
    all(".sl-circle", root).forEach(function (c) { c.remove(); });
    circlePending = [];
    const base = { u: new Set(), b: new Set(), c: new Set() };
    const timed = [];
    const sentText = sent.textContent;
    const holders = all("[data-cue]", sent);
    if (sent.hasAttribute("data-cue")) holders.push(sent);
    const p = sent.closest("p");
    if (p && p.hasAttribute("data-cue")) holders.push(p);

    holders.forEach(function (holder) {
      const isWhole = holder === sent || holder === p || (function () {
        const s = textOffsetIn(sent, holder);
        const e = s + holder.textContent.length;
        return !/\S/.test(sentText.slice(0, s)) && !/\S/.test(sentText.slice(e));
      })();
      const spanStart = isWhole ? 0 : textOffsetIn(sent, holder);
      const spanEnd = isWhole ? sentText.length : spanStart + holder.textContent.length;

      holder.getAttribute("data-cue").split(/\s+/).forEach(function (token) {
        if (!token) return;
        const pair = token.split(":");
        const how = CUE_HOW.indexOf(pair[1]) !== -1 ? pair[1] : "underline";
        const targets = all('[data-key~="' + CSS.escape(pair[0]) + '"]', slide);
        if (!targets.length) return;
        if (how === "circle") {
          // 문장 안의 낱말에 단 동그라미는 그 낱말을 읽을 때, 문단·문장에 단 것은 문장의 처음에 그린다
          const at = holder === sent || holder === p ? 0 : textOffsetIn(sent, holder);
          circlePending.push({ at: at, slide: slide, targets: targets });
          return;
        }
        if (isWhole) {
          const bucket = how === "box" ? base.b : (how === "check" ? base.c : base.u);
          targets.forEach(function (target) { bucket.add(target); });
        } else {
          timed.push({ start: spanStart, end: spanEnd, how: how, targets: targets });
        }
      });
    });

    cuePlan = { slide: slide, base: base, timed: timed, lastMask: "" };
    syncTimedCues(0, 1, true);
  }

  function clearCues(includeChecks) {
    all(".cue-underline, .cue-box", root).forEach(function (t) { t.classList.remove("cue-underline", "cue-box", "has-ring"); });
    Array.from(cueRings.keys()).forEach(removeCueRing);
    Array.from(cueLines.keys()).forEach(removeCheckLines);
    all(".sl-circle", root).forEach(function (c) { c.remove(); });
    circlePending = [];
    cuePlan = null;
    if (includeChecks) {
      all(".cue-check", root).forEach(function (t) { t.classList.remove("cue-check"); });
    }
  }

  function paintTts() {
    if (!root) return;
    all(".sl-tts", root).forEach(function (b) {
      const on = !!reading && reading.frame === b.parentNode;
      const label = on ? "읽기 멈춤" : "스크립트 읽어 주기";
      b.setAttribute("aria-pressed", String(on));
      b.setAttribute("aria-label", label);
      b.title = label;
      b.innerHTML = icon(on ? "play" : "volume");
    });
    all(".is-reading", root).forEach(function (el) { el.classList.remove("is-reading"); });
    if (wordMark) wordMark.clear();
    if (!reading) {
      // 읽기가 끝나거나 멈추면 체크와 모든 오버레이까지 함께 거둔다
      clearCues(true);
      paintCaption();
      paintProg();
      return;
    }
    const sent = reading.list[reading.at];
    const mark = state.unit === "paragraph" ? sent.closest("p") : sent;
    mark.classList.add("is-reading");
    // 읽는 곳이 화면 밖이면 보이는 자리까지만 스크롤한다. 이어 재생 중에는 슬라이드를 화면에 둔다.
    if (!fullOn && !autoplay) mark.scrollIntoView({ block: "nearest", behavior: "smooth" });
    applyCues(sent);
    paintCaption();
  }

  // 문장 안의 글자 위치(start~end)를 화면의 범위로 바꾼다
  function rangeIn(el, start, end) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let pos = 0, began = false, node;
    while ((node = walker.nextNode())) {
      const len = node.nodeValue.length;
      if (!began && start < pos + len) {
        range.setStart(node, start - pos);
        began = true;
      }
      if (began && end <= pos + len) {
        range.setEnd(node, end - pos);
        return range;
      }
      pos += len;
    }
    return null;
  }

  // ----- 바꿔 읽는 낱말 사전 -----
  // 사전 파일은 페이지에서 한 번만 받는다 (이 파일은 문서마다 다시 실행되므로 SiteModules 에 둔다)
  function loadSayWords() {
    const cache = window.SiteModules.SayWords || (window.SiteModules.SayWords = { data: null, ready: null });
    if (!cache.ready) {
      cache.ready = fetch(SAY_WORDS_URL + "?v=" + (window.SiteVersion || ""))
        .then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          return res.json();
        })
        .then(function (data) { cache.data = data; return data; })
        .catch(function (err) {
          console.warn("[Slides] 발음 사전을 읽지 못해 낱말을 바꾸지 않고 읽습니다:", err);
          cache.data = { paths: {}, domains: {} };
          return cache.data;
        });
    }
    return cache.ready;
  }

  // 이 문서가 쓰는 도메인: common + (data-say-domain 이 있으면 그것, 없으면 경로 규칙)
  function sayDomains(data) {
    const list = ["common"];
    const attr = root ? root.getAttribute(SAY_DOMAIN_ATTR) : null;
    if (attr !== null) {
      attr.split(/\s+/).forEach(function (d) { if (d && list.indexOf(d) < 0) list.push(d); });
      return list;
    }
    const path = ((window.SiteModules.state && window.SiteModules.state.currentPath) || window.location.hash.replace(/^#/, ""))
      .replace(/^\/?/, "/");
    Object.keys(data.paths || {}).forEach(function (prefix) {
      if (path.indexOf(prefix) !== 0) return;
      data.paths[prefix].forEach(function (d) { if (list.indexOf(d) < 0) list.push(d); });
    });
    return list;
  }

  // 낱말 묶음 하나를 정규식 하나로 만든다. 긴 것이 먼저 맞도록 길이순으로 늘어놓는다.
  function compileSayMap(map, asWords) {
    const keys = Object.keys(map);
    if (!keys.length) return null;
    const norm = function (s) { return s.toLowerCase().replace(/\s+/g, " "); };
    const lookup = {};
    keys.forEach(function (k) { lookup[norm(k)] = map[k]; });
    keys.sort(function (a, b) { return b.length - a.length; });
    const alt = keys.map(function (k) {
      return k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ +/g, "\\s+");
    }).join("|");
    // 낱말은 앞뒤에 영문자가 없을 때만 (숫자는 붙어도 된다: 8bit → 8빗). 기호는 어디서든.
    const re = asWords ? new RegExp("(?<![A-Za-z])(?:" + alt + ")(?![A-Za-z])", "gi") : new RegExp(alt, "g");
    return { re: re, say: function (m) { return lookup[norm(m)]; } };
  }

  // 이 문서의 사전 { words, code }. 사전을 아직 받지 못했으면 null. 도메인이 같으면 만든 것을 다시 쓴다.
  let sayRule = null, sayRuleKey = "";
  function currentSayRule() {
    const cache = window.SiteModules.SayWords;
    if (!cache || !cache.data || !root) return null;
    const domains = sayDomains(cache.data);
    const key = domains.join(" ");
    if (key === sayRuleKey) return sayRule;
    const words = {}, code = {};
    domains.forEach(function (d) {
      const dict = (cache.data.domains || {})[d];
      if (!dict) return;
      Object.assign(words, dict.words || {});
      Object.assign(code, dict.code || {});
    });
    sayRuleKey = key;
    sayRule = { words: compileSayMap(words, true), code: compileSayMap(code, false) };
    return sayRule;
  }

  function hasSayWord(text) {
    const rule = currentSayRule();
    if (!rule) return false;
    return [rule.words, rule.code].some(function (r) { if (!r) return false; r.re.lastIndex = 0; return r.re.test(text); });
  }

  // 글자를 [화면 글자, 읽을 말 또는 null(그대로 읽음)] 조각들로 나눈다. 기호는 <code> 안의 글자에서만 바꾼다.
  function sayWordPieces(text, inCode) {
    const rule = currentSayRule();
    const hits = [];
    if (rule) {
      [rule.words, inCode ? rule.code : null].forEach(function (r) {
        if (!r) return;
        r.re.lastIndex = 0;
        let m;
        while ((m = r.re.exec(text))) hits.push([m.index, m.index + m[0].length, r.say(m[0])]);
      });
    }
    // 같은 자리에서 시작하면 긴 것이 먼저
    hits.sort(function (a, b) { return a[0] - b[0] || b[1] - a[1]; });
    const pieces = [];
    let pos = 0;
    hits.forEach(function (h) {
      if (h[0] < pos) return;   // 겹치는 것은 앞의 것만 쓴다
      if (h[0] > pos) pieces.push([text.slice(pos, h[0]), null]);
      pieces.push([text.slice(h[0], h[1]), h[2]]);
      pos = h[1];
    });
    if (pos < text.length || !pieces.length) pieces.push([text.slice(pos), null]);
    return pieces;
  }

  // 문장(.sent)에서 실제로 읽을 문자열(text)과, 읽는 글자 위치 -> 화면 글자 위치 변환기(toDom)를 만든다.
  // .sent 자체의 data-say 또는 문장 안쪽 요소의 data-say="읽을 말"을 모두 지원한다.
  function speechPlan(sent) {
    const domText = sent.textContent;
    const direct = sent.getAttribute("data-say");
    if (direct === null && !sent.querySelector("[data-say]") && !hasSayWord(domText)) {
      return {
        text: domText,
        toDom: function (start, len) { return [start, start + len]; }
      };
    }
    const domWords = [];
    domText.replace(/\S+/g, function (m, i) { domWords.push([i, i + m.length]); return m; });
    if (direct !== null) {
      const total = Math.max(1, direct.length);
      return {
        text: direct,
        toDom: function (start, len) {
          if (!domWords.length || !len) return [0, 0];
          const idx = Math.min(domWords.length - 1, Math.max(0, Math.floor((start / total) * domWords.length)));
          return domWords[idx];
        }
      };
    }
    const segs = [];
    let sayText = "", domPos = 0;
    function walk(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        // 바꿔 읽는 낱말은 data-say 처럼 따로 떼고, 나머지 글자는 그대로 잇는다
        const inCode = !!(node.parentElement && node.parentElement.closest("code"));
        sayWordPieces(node.nodeValue, inCode).forEach(function (p) {
          const say = p[1] === null ? p[0] : p[1];
          segs.push([sayText.length, sayText.length + say.length, domPos, domPos + p[0].length, p[1] === null]);
          sayText += say;
          domPos += p[0].length;
        });
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const say = node.getAttribute("data-say");
        if (say !== null) {
          const dLen = node.textContent.length;
          segs.push([sayText.length, sayText.length + say.length, domPos, domPos + dLen, false]);
          sayText += say;
          domPos += dLen;
        } else {
          for (let c = node.firstChild; c; c = c.nextSibling) walk(c);
        }
      }
    }
    for (let c = sent.firstChild; c; c = c.nextSibling) walk(c);
    return {
      text: sayText,
      toDom: function (start, len) {
        if (!len) return [0, 0];
        for (let i = 0; i < segs.length; i++) {
          const s = segs[i];
          if (start >= s[0] && start < s[1]) {
            if (s[4]) {
              const d0 = s[2] + (start - s[0]);
              return [d0, Math.min(s[3], d0 + len)];
            }
            return [s[2], s[3]];
          }
        }
        return domWords.length ? domWords[domWords.length - 1] : [0, 0];
      }
    };
  }

  // data-cue-wait 가 들어 있는 문장은 대기 구간 단위로 발화 조각(chunks)을 나눈다.
  // 각 조각의 toDom 은 원래 문장(.sent) 전체 기준의 글자 위치를 돌려주어 자막·단어 강조·짚기 타이밍이 끊기지 않는다.
  function speechChunks(sent) {
    if (!sent.querySelector("[data-cue-wait]")) {
      return [{ plan: speechPlan(sent), waitMs: 0, domStart: 0, domEnd: sent.textContent.length }];
    }
    const raw = [];
    let domPos = 0;
    function walk(node, waitEl) {
      if (node.nodeType === Node.TEXT_NODE) {
        const inCode = !!(node.parentElement && node.parentElement.closest("code"));
        sayWordPieces(node.nodeValue, inCode).forEach(function (p) {
          const say = p[1] === null ? p[0] : p[1];
          raw.push({ waitEl: waitEl, say: say, d0: domPos, d1: domPos + p[0].length, isRaw: p[1] === null });
          domPos += p[0].length;
        });
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const nextWait = node.hasAttribute("data-cue-wait") ? node : waitEl;
        const say = node.getAttribute("data-say");
        if (say !== null) {
          const dLen = node.textContent.length;
          raw.push({ waitEl: nextWait, say: say, d0: domPos, d1: domPos + dLen, isRaw: false });
          domPos += dLen;
        } else {
          for (let c = node.firstChild; c; c = c.nextSibling) walk(c, nextWait);
        }
      }
    }
    for (let c = sent.firstChild; c; c = c.nextSibling) walk(c, null);

    const groups = [];
    raw.forEach(function (seg) {
      const last = groups[groups.length - 1];
      if (last && last.waitEl === seg.waitEl) last.segs.push(seg);
      else groups.push({ waitEl: seg.waitEl, segs: [seg] });
    });

    const chunks = [];
    groups.forEach(function (g) {
      const localSegs = [];
      let sayText = "", dStart = Infinity, dEnd = 0;
      g.segs.forEach(function (s) {
        if (s.d0 < dStart) dStart = s.d0;
        if (s.d1 > dEnd) dEnd = s.d1;
        localSegs.push([sayText.length, sayText.length + s.say.length, s.d0, s.d1, s.isRaw]);
        sayText += s.say;
      });
      if (!sayText.trim()) return;
      let waitMs = 0;
      if (g.waitEl) {
        const custom = parseInt(g.waitEl.getAttribute("data-cue-wait"), 10);
        waitMs = (custom > 0) ? custom : CIRCLE_DRAW_MS;
      }
      chunks.push({
        waitMs: waitMs,
        domStart: dStart === Infinity ? 0 : dStart,
        domEnd: dEnd,
        plan: {
          text: sayText,
          toDom: function (start, len) {
            if (!len) return [dStart === Infinity ? 0 : dStart, dStart === Infinity ? 0 : dStart];
            for (let i = 0; i < localSegs.length; i++) {
              const s = localSegs[i];
              if (start >= s[0] && start < s[1]) {
                if (s[4]) {
                  const d0 = s[2] + (start - s[0]);
                  return [d0, Math.min(s[3], d0 + len)];
                }
                return [s[2], s[3]];
              }
            }
            const last = localSegs[localSegs.length - 1];
            return last ? [last[2], last[3]] : [0, 0];
          }
        }
      });
    });
    return chunks.length ? chunks : [{ plan: speechPlan(sent), waitMs: 0, domStart: 0, domEnd: sent.textContent.length }];
  }

  function markWord(sent, start, len) {
    followCaption(start);   // 자막의 조각은 「읽는 곳」 설정과 상관없이 읽는 자리를 따라간다
    fireCircles(start, len);   // 동그라미도 「읽는 곳」 설정과 상관없이 그 낱말을 읽을 때 그린다
    syncTimedCues(start, len, false);   // 문장 안 부분 구절 짚기도 「읽는 곳」 설정과 상관없이 핀포인트로 전환한다
    if (state.unit !== "word") return;
    if (wordMark) {
      wordMark.clear();
      const range = len ? rangeIn(sent, start, start + len) : null;
      if (range) wordMark.add(range);
    }
    moveCapHl(start - (capParts ? capParts[capPart][0] : 0), len);   // 자막에는 조각만 있으므로 조각 안의 자리로 바꾼다
  }

  // ---------------------------------------------------------------------------
  // 읽는 빠르기: 문장을 다 읽을 때마다 걸린 시간을 재서 목소리와 속도별로 기억해 둔다.
  // 단어 위치를 알려 주지 않는 목소리의 단어 넘기기와, 진행 막대가 문장 안에서 움직이는 빠르기에 쓴다.
  // ---------------------------------------------------------------------------
  // 낱말 하나의 길이: 글자 수 + 띄어쓰기 1, 쉼표로 끝나면 쉬는 만큼 2를 더한다
  function wordUnits(word) {
    return word.length + 1 + (/[,，、:;]$/.test(word) ? 2 : 0);
  }

  function textUnits(text) {
    let n = 0;
    text.replace(/\S+/g, function (m) { n += wordUnits(m); return m; });
    return n || 1;
  }

  function paceKey(voice) {
    return (voice ? voice.voiceURI : "default") + "@" + state.rate;
  }

  function msPerUnit(voice) {
    const v = pace[paceKey(voice)];
    return (typeof v === "number" && v > 5 && v < 2000) ? v : 1000 / (FIRST_PACE_CHARS_PER_SEC * state.rate);
  }

  function learnPace(voice, units, ms) {
    if (ms < PACE_MIN_SAMPLE_MS) return;
    const key = paceKey(voice), now = ms / units;
    // 새로 잰 값을 6, 앞의 값을 4의 비율로 섞는다
    pace[key] = (typeof pace[key] === "number") ? pace[key] * 0.4 + now * 0.6 : now;
    try {
      localStorage.setItem(PACE_KEY, JSON.stringify(pace));
    } catch (err) {
      console.warn("[Slides] 읽는 빠르기 기록을 저장하지 못했습니다:", err);
    }
  }

  // ---------------------------------------------------------------------------
  // 진행 막대: 화면 맨 아래의 1px 선. 다 읽은 문장 수를 기준으로 하고, 읽는 문장 안에서는 어림한 시간만큼 부드럽게 나아간다.
  // 한 번 재생한 뒤에는 멈춰도 지우지 않고, 다시 재생하면 기억해 둔 자리부터 읽는다.
  // memory.ctx 는 막대가 보여 주는 것: "auto"(이어 재생 = 문서 전체) 또는 슬라이드 번호.
  // ---------------------------------------------------------------------------
  function progInfo() {
    if (autoplay) {
      memory.ctx = "auto";
      return { done: offsets[autoplay.at] + (reading ? reading.at : (autoplay.pendingAt || 0)), total: totalSents };
    }
    if (reading) {
      memory.ctx = reading.index;
      return { done: reading.at, total: reading.list.length };
    }
    if (memory.ctx === null || memory.ctx === undefined) return null;
    if (memory.ctx === "auto") {
      const i = Math.min(memory.autoAt || 0, frames.length - 1);
      return { done: offsets[i] + (memory.resume[i] || 0), total: totalSents };
    }
    if (!frameSents[memory.ctx]) return null;
    return { done: memory.resume[memory.ctx] || 0, total: frameSents[memory.ctx].length };
  }

  // ms가 있으면 지금 문장의 끝까지 그 시간 동안 나아가고, 없으면 다 읽은 자리에 맞춘다
  function paintProg(ms) {
    if (!playbar || !root) return;
    const p = progInfo();
    if (!p || !p.total) {
      playbar.hidden = true;
      return;
    }
    const host = fullOn ? root : document.body;   // 전체 화면에서는 그 안에 있어야 보인다
    if (playbar.parentNode !== host) host.appendChild(playbar);
    playbar.hidden = false;
    const bar = playbar.firstChild;
    bar.style.transition = "none";
    bar.style.width = (p.done / p.total * 100) + "%";
    if (!ms) return;
    void bar.offsetWidth;   // 위에서 맞춘 자리를 먼저 그리게 한 다음 움직인다
    bar.style.transition = "width " + Math.round(ms) + "ms linear";
    bar.style.width = ((p.done + 1) / p.total * 100) + "%";
  }

  // 읽던 슬라이드 안에서 k번째 문장으로 옮겨 거기서부터 읽는다
  function jumpTo(k) {
    const r = reading;
    if (!r) return;
    clearCues(true);
    clearTimeout(r.guess);
    clearTimeout(r.waitTimer);
    if (r.audioData && audioEl) {
      const sents = r.audioData.sentences || [];
      const target = sents[Math.min(k, sents.length - 1)];
      r.at = k;
      r.lastWordKey = "";
      memory.resume[r.index] = k;
      paintTts();
      const sec = target ? target.s : 0;
      try { audioEl.currentTime = sec; } catch (err) {}
      syncAudioAt(r, sec);
      return;
    }
    reading = { index: r.index, frame: r.frame, list: r.list, at: k, onDone: r.onDone, guess: null, waitTimer: null, audioData: null, lastWordKey: "" };   // 새 객체로 바꿔 앞 문장의 신호를 버린다
    if (synth) synth.cancel();
    speakNext();
  }

  // 문서 전체에서 k번째 문장이 든 슬라이드 번호
  function frameIndexOf(k) {
    let i = frames.length - 1;
    while (i > 0 && offsets[i] > k) i--;
    return i;
  }

  function onPlaybarClick(e) {
    const p = progInfo();
    if (!p) return;
    const k = Math.min(p.total - 1, Math.max(0, Math.floor(e.clientX / window.innerWidth * p.total)));
    if (autoplay) {
      const a = autoplay, i = frameIndexOf(k);
      clearTimeout(a.timer);
      if (reading && i === a.at) jumpTo(k - offsets[i]);
      else {
        stopTts(true);
        playAt(i, k - offsets[i]);
      }
    } else if (reading) jumpTo(k);
    else if (memory.ctx === "auto") beginAuto(k);       // 멈춰 있을 때: 기억해 둔 것을 그 자리부터 다시 읽는다
    else startTts(memory.ctx, null, false, k);
  }

  // ---------------------------------------------------------------------------
  // 사전 녹음 음원(data-audio) + 단어 타임스탬프(.tts.json) 재생
  // ---------------------------------------------------------------------------
  function slideAudioInfo(frame) {
    const section = frame && frame.closest("section");
    const holder = (frame && frame.hasAttribute("data-audio")) ? frame : (section && section.hasAttribute("data-audio") ? section : null);
    if (!holder) return null;
    const src = holder.getAttribute("data-audio");
    if (!src) return null;
    const cue = holder.getAttribute("data-audio-cue") || src.replace(/\.[^./?#]+(?=[?#]|$)/, ".tts.json");
    return { src: src, cue: cue };
  }

  // 사전 녹음 음원은 기본 속도(150%)에서 원래 녹음 속도(1.0x)로 재생하고, +/-·슬라이더 조절에 비례해 가감속한다
  function audioRate() {
    return Math.min(2.5, Math.max(0.5, state.rate / DEFAULTS.rate));
  }

  function loadAudioCues(cueUrl) {
    const store = window.SiteModules.SlideAudioCache || (window.SiteModules.SlideAudioCache = {});
    if (!store[cueUrl]) {
      store[cueUrl] = fetch(cueUrl + (cueUrl.indexOf("?") === -1 ? "?v=" : "&v=") + (window.SiteVersion || ""))
        .then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          return res.json();
        })
        .catch(function (err) {
          console.warn("[Slides] 음원 타임스탬프를 읽지 못해 브라우저 읽어 주기로 전환합니다:", cueUrl, err);
          delete store[cueUrl];
          return null;
        });
    }
    return store[cueUrl];
  }

  function stopAudio() {
    if (audioRaf) {
      cancelAnimationFrame(audioRaf);
      audioRaf = 0;
    }
    if (audioEl) {
      audioEl.onended = null;
      audioEl.onerror = null;
      audioEl.onloadedmetadata = null;
      audioEl.onseeked = null;
      audioEl.onplay = null;
      try { audioEl.pause(); } catch (err) {}
    }
  }

  function syncAudioAt(r, t) {
    const data = r.audioData;
    if (!data || !data.sentences || !data.sentences.length) return;
    const sents = data.sentences;
    const maxIdx = Math.min(sents.length, r.list.length) - 1;
    let si = 0;
    for (let i = 0; i <= maxIdx; i++) {
      if (t >= sents[i].s - 0.02) si = i;
      else break;
    }
    if (si !== r.at) {
      r.at = si;
      memory.resume[r.index] = si;
      paintTts();
    }
    const words = sents[si].words || [];
    let wi = -1;
    for (let j = 0; j < words.length; j++) {
      if (t >= words[j][0] - 0.015) wi = j;
      else break;
    }
    if (wi >= 0) {
      const key = si + ":" + wi;
      if (key !== r.lastWordKey) {
        r.lastWordKey = key;
        const w = words[wi];
        markWord(r.list[si], w[2], w[3]);
      }
    }
    // 진행 막대를 실제 오디오 시각에 맞춰 부드럽게 갱신한다
    if (playbar && !playbar.hidden) {
      const sInfo = sents[si];
      const sDur = Math.max(0.05, (sInfo.e || sInfo.s) - sInfo.s);
      const frac = Math.min(1, Math.max(0, (t - sInfo.s) / sDur));
      const p = progInfo();
      if (p && p.total) {
        const done = autoplay ? (offsets[r.index] + si + frac) : (si + frac);
        playbar.firstChild.style.transition = "none";
        playbar.firstChild.style.width = (Math.min(1, done / p.total) * 100).toFixed(2) + "%";
      }
    }
  }

  function startAudioPlayback(r, info) {
    memory.resume[r.index] = r.at;
    memory.heard[r.index] = true;
    paintTts();
    paintProg();

    // 클릭 제스처 안에서 오디오 요소를 먼저 준비해 메타데이터와 .tts.json 을 병렬로 불러온다
    if (!audioEl) {
      audioEl = new Audio();
      audioEl.preload = "auto";
    }
    audioEl.preservesPitch = true;
    if (audioEl.getAttribute("data-src") !== info.src || audioEl.error) {
      audioEl.setAttribute("data-src", info.src);
      audioEl.src = info.src;
      try { audioEl.load(); } catch (err) {}
    }
    audioEl.playbackRate = audioRate();

    loadAudioCues(info.cue).then(function (data) {
      if (reading !== r) return;
      if (!data || !Array.isArray(data.sentences) || !data.sentences.length) {
        if (synth) speakNext();
        else stopTts();
        return;
      }
      r.audioData = data;
      audioEl.playbackRate = audioRate();

      const startSent = data.sentences[Math.min(r.at, data.sentences.length - 1)];
      const startSec = r.at > 0 && startSent ? startSent.s : 0;

      function beginLoop() {
        if (reading !== r) return;
        if (audioRaf) {
          cancelAnimationFrame(audioRaf);
          audioRaf = 0;
        }
        syncAudioAt(r, audioEl.currentTime);
        (function tick() {
          if (reading !== r) { audioRaf = 0; return; }
          syncAudioAt(r, audioEl.currentTime);
          if (!audioEl.paused && !audioEl.ended) audioRaf = requestAnimationFrame(tick);
          else audioRaf = 0;
        })();
      }

      function fallbackToSynth(reason) {
        if (reading !== r) return;
        console.warn("[Slides] 음원 파일을 재생하지 못해 브라우저 읽어 주기로 전환합니다:", info.src, reason || "");
        stopAudio();
        r.audioData = null;
        if (synth) speakNext();
        else stopTts();
      }

      audioEl.onended = function () {
        if (reading !== r) return;
        stopAudio();
        memory.resume[r.index] = r.list.length;
        reading = null;
        paintTts();
        paintProg();
        if (r.onDone) r.onDone();
      };
      audioEl.onerror = function () { fallbackToSynth(audioEl.error && audioEl.error.message); };
      audioEl.onseeked = function () {
        if (reading !== r) return;
        syncAudioAt(r, audioEl.currentTime);
      };
      audioEl.onplay = function () {
        if (reading !== r || audioRaf) return;
        beginLoop();
      };

      if (audioEl.error) {
        fallbackToSynth(audioEl.error.message);
        return;
      }

      function seekAndPlay() {
        if (reading !== r) return;
        try { audioEl.currentTime = startSec > 0 ? startSec : 0; } catch (err) {}
        const p = audioEl.play();
        if (p && typeof p.then === "function") {
          p.then(beginLoop, fallbackToSynth);
        } else {
          beginLoop();
        }
      }

      if (audioEl.readyState >= 1) seekAndPlay();
      else {
        audioEl.onloadedmetadata = function () {
          audioEl.onloadedmetadata = null;
          seekAndPlay();
        };
      }
    });
  }

  // ---------------------------------------------------------------------------
  // 읽어 주기
  // ---------------------------------------------------------------------------
  function stopTts(keepAuto) {
    if (!keepAuto && autoplay) {
      clearTimeout(autoplay.timer);
      autoplay = null;
      paintPlay();
    }
    if (!reading) return;
    clearTimeout(reading.guess);
    clearTimeout(reading.waitTimer);
    stopAudio();
    reading = null;
    if (synth) synth.cancel();
    paintTts();
  }

  function speakNext() {
    const r = reading;
    if (!r) return;
    if (r.at >= r.list.length) {
      memory.resume[r.index] = r.list.length;
      reading = null;
      paintTts();
      if (r.onDone) r.onDone();
      return;
    }
    // 발음 사전을 아직 받는 중이면 받은 뒤에 읽는다 (문서를 열자마자 재생하면 첫 문장을 사전 없이 읽게 된다)
    const sayCache = window.SiteModules.SayWords;
    if (sayCache && sayCache.ready && !sayCache.data) {
      sayCache.ready.then(function () { if (reading === r) speakNext(); });
      return;
    }
    memory.resume[r.index] = r.at;
    memory.heard[r.index] = true;
    paintTts();
    paintProg();
    const sent = r.list[r.at];
    const chunks = speechChunks(sent);
    const voice = pickVoice();
    const per = msPerUnit(voice);
    const reducedMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    let totalEstMs = 0;
    chunks.forEach(function (c) {
      const est = textUnits(c.plan.text) * per;
      totalEstMs += est;
      if (c.waitMs > 0 && !reducedMotion) {
        totalEstMs += Math.max(0, c.waitMs - est) + CUE_WAIT_BREATH_MS;
      }
    });

    function speakChunk(ci) {
      if (reading !== r) return;
      if (ci >= chunks.length) {
        r.at++;
        speakNext();
        return;
      }
      const chunk = chunks[ci];
      const plan = chunk.plan;
      const utter = new SpeechSynthesisUtterance(plan.text);
      utter.lang = voice ? voice.lang : "ko-KR";
      if (voice) utter.voice = voice;
      utter.rate = state.rate;
      const units = textUnits(utter.text);
      // 멈추거나 다른 슬라이드를 읽기 시작한 뒤에 오는 신호는 버린다
      let real = false, startedAt = 0;
      utter.onstart = function () {
        if (reading !== r) return;
        startedAt = Date.now();
        if (ci === 0) paintProg(totalEstMs);
        // data-cue-wait 구간은 대사가 시작되는 순간 애니메이션을 즉시 시작한다
        if (chunk.waitMs > 0) {
          const spanLen = Math.max(1, chunk.domEnd - chunk.domStart);
          fireCircles(chunk.domStart, spanLen);
          syncTimedCues(chunk.domStart, spanLen, false);
        }
        // 단어 위치를 알려 주지 않는 목소리(온라인 목소리 등)는 재어 둔 빠르기로 어림해 단어를 넘긴다.
        // 진짜 신호가 한 번이라도 오면 어림을 그만둔다.
        const words = [];
        let k = 0;
        utter.text.replace(/\S+/g, function (m, i) { words.push([i, m]); return m; });
        (function tick() {
          if (reading !== r || real || k >= words.length) return;
          const dom = plan.toDom(words[k][0], words[k][1].length);
          markWord(sent, dom[0], dom[1] - dom[0]);
          r.guess = setTimeout(tick, wordUnits(words[k][1]) * per);
          k++;
        })();
      };
      utter.onboundary = function (e) {
        if (reading !== r) return;
        if (e.name && e.name !== "word") return;
        real = true;
        clearTimeout(r.guess);
        const len = e.charLength || (utter.text.slice(e.charIndex).match(/^\S+/) || [""])[0].length;
        const dom = plan.toDom(e.charIndex, len);
        markWord(sent, dom[0], dom[1] - dom[0]);
      };
      utter.onend = function () {
        if (reading !== r) return;
        clearTimeout(r.guess);
        const elapsed = startedAt ? Date.now() - startedAt : 0;
        if (startedAt) learnPace(voice, units, elapsed);
        // 대사가 끝났을 때 애니메이션이 아직 진행 중이면 끝날 때까지 기다린 뒤 자연스럽게 이어 읽는다
        if (chunk.waitMs > 0 && !reducedMotion) {
          const remain = Math.max(0, chunk.waitMs - elapsed) + CUE_WAIT_BREATH_MS;
          r.waitTimer = setTimeout(function () {
            r.waitTimer = null;
            if (reading === r) speakChunk(ci + 1);
          }, remain);
          return;
        }
        speakChunk(ci + 1);
      };
      utter.onerror = function (e) {
        if (reading !== r) return;
        clearTimeout(r.guess);
        clearTimeout(r.waitTimer);
        console.warn("[Slides] 읽어 주기를 멈췄습니다:", e.error);
        stopTts();
      };
      synth.speak(utter);
    }

    speakChunk(0);
  }

  /**
   * index번째 슬라이드의 스크립트를 읽는다.
   * @param {number} index 슬라이드 번호
   * @param {Function|null} onDone 끝까지 읽었을 때 부를 함수 (이어 재생이 다음 슬라이드로 넘어갈 때 쓴다)
   * @param {boolean} keepAuto 이어 재생을 멈추지 않는다
   * @param {number|null} startAt 읽기 시작할 문장. 없으면 기억해 둔 자리부터, 끝까지 읽었던 슬라이드는 처음부터
   */
  function startTts(index, onDone, keepAuto, startAt) {
    stopTts(keepAuto);
    const list = frameSents[index] || [];
    if (!list.length) {
      if (onDone) onDone();
      return;
    }
    if (synth) synth.cancel();
    let at = (startAt === null || startAt === undefined) ? (memory.resume[index] || 0) : startAt;
    if (at >= list.length) at = 0;
    reading = { index: index, frame: frames[index], list: list, at: at, onDone: onDone || null, guess: null, waitTimer: null, audioData: null, lastWordKey: "" };
    const audioInfo = useDubbing() ? slideAudioInfo(frames[index]) : null;
    if (audioInfo) startAudioPlayback(reading, audioInfo);
    else if (synth) speakNext();
    else stopTts();
  }

  // ---------------------------------------------------------------------------
  // 이어 재생: 헤더의 재생 단추. 문서의 첫 슬라이드(또는 기억해 둔 자리)부터 끝 슬라이드까지 차례로 읽는다
  // ---------------------------------------------------------------------------
  function paintPlay() {
    const on = !!autoplay;
    window.SiteModules.Header.updateAction(PLAY_ACTION_ID, {
      icon: on ? "stop" : "play",
      label: on ? "재생 멈춤" : "슬라이드 이어 재생",
      pressed: on
    });
    paintProg();
  }

  // i번째 슬라이드를 startAt번째 문장부터 읽는다. startAt이 없으면 그 슬라이드에서 기억해 둔 자리부터.
  function playAt(i, startAt) {
    const a = autoplay;
    if (!a) return;
    if (i >= frames.length) {
      autoplay = null;
      paintPlay();
      return;
    }
    const hasStart = !(startAt === null || startAt === undefined);
    a.at = i;
    a.pendingAt = hasStart ? startAt : (memory.resume[i] || 0);
    memory.autoAt = i;
    const frame = frames[i];
    if (fullOn) {
      // 전체 화면에서는 스크롤 대신 다음 슬라이드로 넘긴다
      closeViewer();
      closeSlideSettings();
      fullFrame = frame;
      paintFull();
    }
    const scrolled = fullOn ? null : scrollIntoViewDone(frame.closest("section"), { block: "start", behavior: "smooth" });
    const startedAt = Date.now();
    paintProg();
    const begin = function () {
      startTts(i, function () { if (autoplay === a) playAt(i + 1, 0); }, true, hasStart ? startAt : null);
    };
    // 스크롤이 끝난 다음(적어도 0.6초 쉬고) 읽기 시작한다. 처음 시작할 때와 전체 화면에서는 바로 읽는다.
    if (!a.started || fullOn) {
      a.started = true;
      begin();
      return;
    }
    scrolled.then(function () {
      if (autoplay !== a) return;   // 그사이 멈췄거나 다른 슬라이드로 옮겨 갔다
      a.timer = setTimeout(function () {
        if (autoplay === a) begin();
      }, Math.max(0, AUTO_SETTLE_MIN_MS - (Date.now() - startedAt)));
    });
  }

  // scrollIntoView 가 끝나면 풀리는 Promise. 브라우저가 Promise 를 돌려주면 그것을 쓰고,
  // 아니면 스크롤 영역의 scrollend 를 기다리되, 스크롤이 없거나 scrollend 가 없는 브라우저를 위해 잠잠해지면 끝난 것으로 본다.
  function scrollIntoViewDone(el, options) {
    const result = el.scrollIntoView(options);
    if (result && typeof result.then === "function") return result;
    const nav = window.SiteModules && window.SiteModules.Navigation;
    const scroller = (nav && typeof nav.getScroller === "function" && nav.getScroller()) || window;
    return new Promise(function (resolve) {
      let idle = null;
      const finish = function () {
        clearTimeout(idle);
        scroller.removeEventListener("scrollend", finish);
        scroller.removeEventListener("scroll", onScroll);
        resolve();
      };
      const onScroll = function () {
        clearTimeout(idle);
        idle = setTimeout(finish, SCROLL_IDLE_MS);
      };
      scroller.addEventListener("scrollend", finish, { once: true });
      scroller.addEventListener("scroll", onScroll, { passive: true });
      idle = setTimeout(finish, SCROLL_IDLE_MS);   // 이미 그 자리라 스크롤이 일어나지 않을 때
    });
  }

  // 이어 재생을 시작한다. k가 있으면 문서 전체에서 k번째 문장부터, 없으면 기억해 둔 자리부터.
  function beginAuto(k) {
    if (!totalSents) return;
    stopTts();
    let i, at = null;
    if (k === null || k === undefined) {
      i = Math.min(memory.autoAt || 0, frames.length - 1);
      if ((memory.resume[i] || 0) >= frameSents[i].length) {
        // 그 슬라이드를 끝까지 읽었으면 다음 슬라이드로. 마지막 슬라이드였으면 처음으로 돌아간다.
        if (i < frames.length - 1) {
          i++;
          at = 0;
        } else {
          i = 0;
          at = 0;
          frames.forEach(function (f, n) { memory.resume[n] = 0; });
        }
      }
    } else {
      i = frameIndexOf(k);
      at = k - offsets[i];
    }
    autoplay = { at: i, timer: null, started: false, pendingAt: 0 };
    paintPlay();
    playAt(i, at);
  }

  function togglePlay() {
    if (autoplay) stopTts();
    else beginAuto(null);
  }

  // ---------------------------------------------------------------------------
  // 키로 하는 동작: 재생/멈춤, 슬라이드 넘기기, 문장 넘기기
  // ---------------------------------------------------------------------------
  // 본문에서 지금 보고 있는 슬라이드: 화면에 걸친 슬라이드 가운데 위쪽 끝이 화면 위쪽에 가장 가까운 것
  function nearestFrameIndex() {
    let best = 0, bestDistance = Infinity;
    frames.forEach(function (frame, i) {
      const box = frame.getBoundingClientRect();
      if (box.bottom <= 0) return;
      const distance = Math.abs(box.top);
      if (distance < bestDistance) {
        best = i;
        bestDistance = distance;
      }
    });
    return best;
  }

  // 지금 다루는 슬라이드: 읽는 슬라이드 → 이어 재생이 머문 슬라이드 → 전체 화면의 슬라이드 → 화면에 보이는 슬라이드
  function currentIndex() {
    if (reading) return reading.index;
    if (autoplay) return autoplay.at;
    if (fullOn && fullFrame) return frames.indexOf(fullFrame);
    return nearestFrameIndex();
  }

  // i번째 슬라이드에서 이어 읽을 문장 (끝까지 읽었으면 처음부터)
  function resumeAt(i) {
    const at = memory.resume[i] || 0;
    return at >= (frameSents[i] || []).length ? 0 : at;
  }

  // 스페이스: 읽는 중이면 멈추고, 멈춰 있으면 멈춘 자리에서 이어 읽는다.
  //   이어 재생을 듣던 중이었거나 아직 아무것도 듣지 않았으면 이어 재생으로, 한 슬라이드만 듣던 중이었으면 그 슬라이드만 읽는다.
  function toggleSpeech() {
    if (!synth || !totalSents) return;
    if (reading || autoplay) {
      stopTts();
      return;
    }
    const isSingle = typeof memory.ctx === "number";
    if (fullOn) {
      const i = frames.indexOf(fullFrame);
      if (isSingle) startTts(i, null, false, null);
      else beginAuto(offsets[i] + resumeAt(i));
    } else if (isSingle) {
      startTts(memory.ctx, null, false, null);
    } else if (memory.ctx === "auto") {
      beginAuto(null);
    } else {
      beginAuto(offsets[nearestFrameIndex()]);
    }
  }

  // n번째 슬라이드로 옮긴다. 읽는 중이었으면 그 슬라이드의 startAt번째 문장부터 이어 읽는다.
  function goToSlide(n, startAt) {
    if (n < 0 || n >= frames.length) return;   // 첫 장과 끝 장에서는 더 가지 않는다
    const wasAuto = !!autoplay, wasReading = !!reading;
    if (wasAuto) {
      // 이어 재생: playAt 이 화면(스크롤 또는 전체 화면의 슬라이드)을 옮기고 읽는다
      clearTimeout(autoplay.timer);
      stopTts(true);
      playAt(n, startAt);
      return;
    }
    stopTts();
    if (fullOn) {
      closeViewer();
      closeSlideSettings();
      fullFrame = frames[n];
      paintFull();
    } else {
      frames[n].closest("section").scrollIntoView({ block: "start", behavior: "smooth" });
    }
    if (wasReading) startTts(n, null, false, startAt);
  }

  // 본문 스크립트의 문장을 두 번 누른 자리부터 읽는다. 이어 재생 중이면 이어 재생을 그 자리에서 이어 간다.
  function playFromSentence(sent) {
    const index = frameSents.findIndex(function (list) { return list.indexOf(sent) !== -1; });
    if (index < 0) return;   // 출처·날짜 줄처럼 읽지 않는 글
    const at = frameSents[index].indexOf(sent);
    const sel = window.getSelection && window.getSelection();
    if (sel) sel.removeAllRanges();   // 두 번 누르면 낱말이 선택되므로 지운다
    if (autoplay) {
      clearTimeout(autoplay.timer);
      stopTts(true);
      playAt(index, at);
      return;
    }
    startTts(index, null, false, at);   // 보고 있는 글을 누른 것이므로 화면은 옮기지 않는다
  }

  // PageDown / PageUp: 다음 / 이전 슬라이드
  function stepSlide(direction) {
    goToSlide(currentIndex() + direction, 0);
  }

  // → / ← (읽는 중): 다음 / 이전 문장. 슬라이드의 끝을 넘으면 다음 슬라이드의 첫 문장, 처음을 넘으면 앞 슬라이드의 끝 문장.
  function stepSentence(direction) {
    const r = reading;
    if (!r) return;
    const k = r.at + direction;
    if (k >= 0 && k < r.list.length) {
      jumpTo(k);
      return;
    }
    const n = r.index + direction;
    if (n < 0) {
      jumpTo(0);   // 문서의 맨 처음: 첫 문장을 다시 읽는다
      return;
    }
    if (n >= frames.length) return;   // 문서의 맨 끝: 읽던 문장을 그대로 읽는다
    goToSlide(n, direction > 0 ? 0 : Math.max(0, (frameSents[n] || []).length - 1));
  }

  // 글자를 넣는 칸이거나, 스페이스가 제 일을 하는 요소(단추 · 링크 · 접는 줄)인지
  function isTypingTarget(target) {
    return !!(target && target.closest && target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'));
  }

  function isPressableTarget(target) {
    return !!(target && target.closest && target.closest("button, a[href], summary, [role='button']"));
  }

  /**
   * 본문과 전체 화면에서 함께 쓰는 키.
   * @returns {boolean} 이 키를 처리했으면 true
   */
  function handlePlaybackKey(e) {
    if (e.code === "KeyC" && synth) {
      setOption("caption", !state.caption);
      return true;
    }
    if (e.key === " ") {
      toggleSpeech();
      return true;
    }
    if (e.key === "PageDown" || e.key === "PageUp") {
      stepSlide(e.key === "PageDown" ? 1 : -1);
      return true;
    }
    if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && reading) {
      stepSentence(e.key === "ArrowRight" ? 1 : -1);
      return true;
    }
    // + 는 Shift 없이 누르는 = 자리도 받는다 (숫자판의 + - 는 e.key 가 같다)
    if (e.key === "+" || e.key === "=" || e.key === "-" || e.key === "_") {
      stepRate(e.key === "+" || e.key === "=" ? 1 : -1);
      return true;
    }
    return false;
  }

  /**
   * 읽는 속도를 RATE_KEY_STEP 만큼 올리거나 내린다. 읽는 중이면 지금 문장을 새 속도로 처음부터 다시 읽는다.
   * @param {number} direction 1 이면 빠르게, -1 이면 느리게
   */
  function stepRate(direction) {
    const now = Math.round(state.rate * 100);
    const next = Math.min(RATE_MAX, Math.max(RATE_MIN, now + direction * RATE_KEY_STEP));
    if (next !== now) {
      state.rate = next / 100;
      paintSettings();
      saveSettings();
      if (reading) {
        if (reading.audioData && audioEl) audioEl.playbackRate = audioRate();
        else jumpTo(reading.at);
      }
    }
    showRateToast(next === now ? "읽는 속도 " + now + "% (" + (direction > 0 ? "최대" : "최소") + ")" : "읽는 속도 " + next + "%");
  }

  function showRateToast(message) {
    if (!root) return;
    if (!rateToast) {
      rateToast = document.createElement("div");
      rateToast.className = "sl-rate-toast";
      rateToast.setAttribute("role", "status");
    }
    // 전체 화면에서는 문서 상자 밖이 보이지 않으므로 문서 상자 안에 둔다
    if (rateToast.parentNode !== root) root.appendChild(rateToast);
    rateToast.textContent = message;
    rateToast.hidden = false;
    clearTimeout(rateToastTimer);
    rateToastTimer = setTimeout(function () { if (rateToast) rateToast.hidden = true; }, RATE_TOAST_MS);
  }

  // ---------------------------------------------------------------------------
  // 슬라이드 전체 화면: 문서 상자를 통째로 띄우고 고른 슬라이드 하나만 남긴다
  // ---------------------------------------------------------------------------
  function slideImageInfo(frame) {
    const holder = frame.hasAttribute("data-img") ? frame : frame.querySelector("[data-img]");
    if (!holder) return null;
    const src = holder.getAttribute("data-img");
    if (!src) return null;
    const titleEl = frame.querySelector(".slide-title");
    const caption = holder.getAttribute("data-img-caption") || (titleEl && titleEl.textContent.trim()) || "";
    return { frame: frame, src: src, caption: caption };
  }

  function buildFrameButtons() {
    frames.forEach(function (frame, index) {
      const make = function (className, name) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "icon-btn is-bare sl-btn " + className;
        b.innerHTML = icon(name);
        frame.appendChild(b);
        return b;
      };
      if (slideImageInfo(frame)) {
        const imgBtn = make("sl-img", "image");
        imgBtn.setAttribute("aria-label", "이미지 크게 보기");
        imgBtn.title = "이미지 크게 보기";
        imgBtn.addEventListener("click", function () { openSlideImage(frame, imgBtn); });
      }
      if (synth) {
        make("sl-tts", "volume").addEventListener("click", function () {
          if (reading && reading.frame === frame) stopTts();
          else startTts(index);
        });
        const gear = make("sl-gear", "gear");
        gear.setAttribute("aria-label", "읽기 설정");
        gear.setAttribute("aria-expanded", "false");
        gear.title = "읽기 설정";
        gear.addEventListener("click", function () { prepareSlideSettings(frame); });
        make("sl-cc", "captions").addEventListener("click", function () { setOption("caption", !state.caption); });
      }
      make("sl-full", "fullscreen").addEventListener("click", function () {
        if (fullOn) exitFull();
        else enterFull(frame);
      });
      const count = document.createElement("span");
      count.className = "sl-count";
      frame.appendChild(count);
    });
  }

  function paintFull() {
    if (!root) return;
    frames.forEach(function (frame) {
      const full = frame.querySelector(".sl-full");
      full.setAttribute("aria-label", fullOn ? "전체 화면 닫기" : "전체 화면");
      full.title = fullOn ? "전체 화면 닫기 (Esc)" : "전체 화면";
      full.innerHTML = icon(fullOn ? "x" : "fullscreen");
      const cc = frame.querySelector(".sl-cc");
      if (cc) {
        const label = state.caption ? "자막 끄기" : "자막 보기";
        cc.setAttribute("aria-pressed", String(state.caption));
        cc.setAttribute("aria-label", label);
        cc.title = label;
      }
    });
    all("section.has-active", root).forEach(function (s) { s.classList.remove("has-active"); });
    if (reading) scheduleCueRelayout();
    if (!fullFrame) return;
    fullFrame.closest("section").classList.add("has-active");
    fullFrame.querySelector(".sl-count").textContent = (frames.indexOf(fullFrame) + 1) + " / " + frames.length;
    paintCaption();   // 슬라이드를 넘기면 자막도 그 슬라이드의 것으로 바꾼다 (읽은 적이 없으면 지운다)
  }

  function enterFull(frame) {
    window.SiteModules.Header.closePanel();
    fullOn = true;
    fullFrame = frame;
    root.classList.add("is-full");
    paintFull();
    paintCaption();
    paintProg();
    // 브라우저의 전체 화면을 쓸 수 없으면(미리보기 프레임 등) 창 안을 가득 채우는 것으로 대신한다
    const overlay = function (reason) {
      console.warn("[Slides] 전체 화면을 열지 못해 창 안에서 크게 보여 줍니다:", reason || "requestFullscreen 을 쓸 수 없습니다");
      if (fullOn && root) root.classList.add("is-overlay");
    };
    if (typeof root.requestFullscreen !== "function") {
      overlay();
      return;
    }
    try {
      root.requestFullscreen().then(function () {
        // 전체 화면이 열리기 전에 이미 닫았으면(열자마자 Esc) 브라우저의 전체 화면만 남지 않게 도로 닫는다
        if (!fullOn && document.fullscreenElement === root) document.exitFullscreen().catch(function () {});
      }, overlay);
    } catch (err) {
      overlay(err);
    }
  }

  function closeFull(skipScroll) {
    if (!fullOn) return;
    const frame = fullFrame;
    closeViewer();
    closeSlideSettings();
    root.classList.remove("is-full", "is-overlay");
    fullOn = false;
    fullFrame = null;
    paintFull();
    paintCaption();
    paintProg();
    // 본문에서 마지막에 보던 슬라이드 자리로 돌아간다
    if (!skipScroll && frame) frame.scrollIntoView({ block: "start", behavior: "instant" });
  }

  function exitFull() {
    if (document.fullscreenElement === root) {
      // 닫는 일은 fullscreenchange에서 한다
      document.exitFullscreen().catch(function (err) {
        console.warn("[Slides] 전체 화면을 닫지 못해 화면만 되돌립니다:", err);
        closeFull();
      });
    } else {
      closeFull();
    }
  }

  // 전체 화면에서 다음 / 이전 슬라이드로 (읽는 중이면 그 슬라이드의 처음부터 이어 읽는다)
  function stepFull(direction) {
    goToSlide(frames.indexOf(fullFrame) + direction, 0);
  }

  function onFullscreenChange() {
    if (!document.fullscreenElement && fullOn && !root.classList.contains("is-overlay")) closeFull();
  }

  // ---------------------------------------------------------------------------
  // 그림 크게 보기: data-view가 붙은 그림을 누르면, 그 그림이 놓인 슬라이드 안에서 크게 보여 준다.
  // 넘기는 범위는 같은 슬라이드의 그림이다. 슬라이드 밖의 그림은 같은 문서의 슬라이드 밖 그림끼리 창 전체에서 본다.
  // ---------------------------------------------------------------------------
  const svgCache = {};   // 크게 보기에서 텍스트를 선택·클릭할 수 있도록 불러온 SVG 원문 캐시
  let viewToken = 0;

  // 문서 안의 다른 인라인 SVG 와 defs/clipPath/marker id 가 부딪히지 않게 접두어를 붙인다
  function namespaceSvgMarkup(rawSvg) {
    const cleaned = rawSvg
      .replace(/^\s*<\?xml[^>]*\?>\s*/i, "")
      .replace(/<script[\s\S]*?<\/script>/gi, "");
    const ids = {};
    cleaned.replace(/\bid="([^"]+)"/g, function (_, id) { ids[id] = true; return _; });
    if (!Object.keys(ids).length) return cleaned;
    return cleaned
      .replace(/\bid="([^"]+)"/g, function (m, id) { return ids[id] ? 'id="slv-' + id + '"' : m; })
      .replace(/url\(#([^)\s"']+)\)/g, function (m, id) { return ids[id] ? "url(#slv-" + id + ")" : m; })
      .replace(/\b(xlink:href|href)="#([^"]+)"/g, function (m, attr, id) { return ids[id] ? attr + '="#slv-' + id + '"' : m; });
  }

  function renderViewerStage(stage, src, alt, inlineFrame) {
    stage.replaceChildren();
    stage.dataset.src = src;
    const isSvg = /\.svg(?:[?#]|$)/i.test(src);
    if (!isSvg) {
      const img = document.createElement("img");
      img.src = src;
      img.alt = alt || "";
      stage.appendChild(img);
      return;
    }
    const mountMarkup = function (markup) {
      const parsed = new DOMParser().parseFromString(namespaceSvgMarkup(markup), "image/svg+xml");
      const svgEl = parsed.querySelector("svg");
      if (!svgEl || parsed.querySelector("parsererror")) return false;
      svgEl.removeAttribute("class");
      svgEl.setAttribute("preserveAspectRatio", "xMidYMid meet");
      if (alt) svgEl.setAttribute("aria-label", alt);
      stage.replaceChildren(document.importNode(svgEl, true));
      return true;
    };
    // 슬라이드 안에 이미 인라인 SVG 가 들어 있으면 네트워크 요청 없이 즉시 복제해 그린다
    const inlineSvg = inlineFrame && inlineFrame.querySelector(".slide svg.c-rich-svg");
    if (inlineSvg && mountMarkup(inlineSvg.outerHTML)) return;
    if (svgCache[src] && mountMarkup(svgCache[src])) return;

    // 불러오는 동안에는 먼저 img 로 보여 주고, 원문을 받는 즉시 텍스트 선택이 되는 인라인 SVG 로 바꾼다
    const fallbackImg = document.createElement("img");
    fallbackImg.src = src;
    fallbackImg.alt = alt || "";
    stage.appendChild(fallbackImg);
    const myToken = ++viewToken;
    fetch(src)
      .then(function (r) { return r.ok ? r.text() : Promise.reject(new Error(r.status)); })
      .then(function (txt) {
        svgCache[src] = txt;
        if (viewer && myToken === viewToken && stage.isConnected) mountMarkup(txt);
      })
      .catch(function () {});
  }

  function paintViewer() {
    const item = viewList[viewAt];
    const stage = viewer.querySelector(".sl-viewer-stage");
    let src, caption, inlineFrame = null;
    if (item && item.src) {
      src = item.src;
      caption = item.caption || "";
      inlineFrame = item.frame || null;
    } else {
      const thumb = item.querySelector("img");
      src = item.getAttribute("href");
      caption = item.dataset.caption || (thumb && thumb.alt) || "";
    }
    renderViewerStage(stage, src, caption, inlineFrame);
    viewer.querySelector(".sl-viewer-cap").textContent = caption;
    viewer.querySelector(".sl-viewer-count").textContent = viewList.length > 1 ? (viewAt + 1) + " / " + viewList.length : "";
    viewer.querySelector(".is-prev").disabled = viewAt === 0;
    viewer.querySelector(".is-next").disabled = viewAt === viewList.length - 1;
  }

  function stepViewer(direction) {
    const next = viewAt + direction;
    if (next < 0 || next >= viewList.length) return;   // 끝에서 처음으로 돌아가지 않는다
    viewAt = next;
    paintViewer();
  }

  function closeViewer() {
    if (!viewer) return;
    const v = viewer;
    viewer = null;
    viewToken++;
    all(".slide-frame.is-viewing", root).forEach(function (f) { f.classList.remove("is-viewing"); });
    if (v.open) v.close();   // 창 전체(모달)로 연 것은 브라우저가 눌렀던 썸네일로 초점을 돌려준다
    v.remove();
    // 슬라이드 안(모달이 아님)에서 연 것은 초점이 갈 곳을 잃을 수 있어, 그때만 썸네일로 돌려준다
    const lost = !document.activeElement || document.activeElement === document.body;
    if (lost && viewFrom && viewFrom.isConnected) viewFrom.focus({ preventScroll: true });
  }

  function attachViewerSwipe(el) {
    let startX = null, startY = null, onText = false;
    let wheelLock = 0;
    el.addEventListener("pointerdown", function (e) {
      if (e.button && e.button !== 0) return;
      if (e.target.closest("button, a")) return;
      onText = e.pointerType === "mouse" && !!e.target.closest("text, tspan");
      if (onText) { startX = null; return; }   // 마우스로 글자 위를 긁을 때는 텍스트 선택만 동작한다
      startX = e.clientX;
      startY = e.clientY;
    });
    el.addEventListener("pointerup", function (e) {
      if (startX === null) return;
      const dx = e.clientX - startX, dy = e.clientY - startY;
      startX = null;
      if (e.pointerType === "mouse") {
        const sel = window.getSelection && window.getSelection();
        if (sel && String(sel).length > 0) return;
      }
      const minDx = e.pointerType === "mouse" ? 50 : 36;
      if (Math.abs(dx) >= minDx && Math.abs(dx) > Math.abs(dy) * 1.3) {
        stepViewer(dx < 0 ? 1 : -1);
      }
    });
    el.addEventListener("pointercancel", function () { startX = null; });
    // 트랙패드 가로 두 손가락 스와이프 지원
    el.addEventListener("wheel", function (e) {
      if (Math.abs(e.deltaX) > 40 && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.5) {
        const now = Date.now();
        if (now - wheelLock < 350) return;
        wheelLock = now;
        e.preventDefault();
        stepViewer(e.deltaX > 0 ? 1 : -1);
      }
    }, { passive: false });
  }

  // 그림 보기는 <dialog> 다. 슬라이드 안에서는 그 슬라이드만 덮도록 모달이 아닌 창(show)으로,
  // 창 전체에서는 모달(showModal)로 연다. 모달은 뒤쪽 화면을 막고, 위층(top layer)에 뜨며, 닫으면 초점을 돌려준다.
  function mountViewer(host, inSlide) {
    const v = document.createElement("dialog");
    viewer = v;
    v.className = "sl-viewer" + (inSlide ? "" : " is-window");
    v.setAttribute("aria-label", "그림 크게 보기");
    // 모바일의 뒤로 가기 몸짓처럼 브라우저가 닫은 경우에도 정리한다
    v.addEventListener("close", function () { if (viewer === v) closeViewer(); });
    viewer.innerHTML =
      '<div class="sl-viewer-stage"></div>' +
      '<div class="sl-viewer-foot"><span class="sl-viewer-cap"></span><span class="sl-viewer-count"></span></div>' +
      '<button class="sl-viewer-nav is-prev" type="button" aria-label="이전 그림" title="이전 그림"><span class="sl-viewer-chip">' + icon("chevron-left") + "</span></button>" +
      '<button class="sl-viewer-nav is-next" type="button" aria-label="다음 그림" title="다음 그림"><span class="sl-viewer-chip">' + icon("chevron-right") + "</span></button>" +
      '<button class="icon-btn sl-viewer-close" type="button" aria-label="닫기" title="닫기 (Esc)" autofocus>' + icon("x") + "</button>";
    viewer.querySelector(".is-prev").addEventListener("click", function () { stepViewer(-1); });
    viewer.querySelector(".is-next").addEventListener("click", function () { stepViewer(1); });
    viewer.querySelector(".sl-viewer-close").addEventListener("click", closeViewer);
    attachViewerSwipe(viewer);
    // 빠르게 두 번 누르는 것이 사이트의 「본문 두 번 눌러 패널 열기」로 넘어가지 않게 한다
    viewer.addEventListener("dblclick", function (e) { e.stopPropagation(); });
    host.appendChild(viewer);
    if (inSlide) host.closest(".slide-frame").classList.add("is-viewing");
    paintViewer();
    if (inSlide) viewer.show();
    else viewer.showModal();
  }

  function openSlideImage(frame, trigger) {
    closeViewer();
    viewList = frames.map(slideImageInfo).filter(Boolean);
    viewAt = 0;
    for (let i = 0; i < viewList.length; i++) {
      if (viewList[i].frame === frame) { viewAt = i; break; }
    }
    viewFrom = trigger;
    mountViewer(fullOn ? root : document.body, false);
  }

  function openViewer(link) {
    closeViewer();
    const slide = link.closest(".slide");
    // 16:9를 푼 좁은 슬라이드는 세로로 길어지므로 창 전체를 덮는다
    const inSlide = !!slide && (fullOn || slide.getBoundingClientRect().width > NARROW_SLIDE_PX);
    viewList = slide ? all("[data-view]", slide)
      : all("[data-view]", root).filter(function (x) { return !x.closest(".slide"); });
    viewAt = viewList.indexOf(link);
    viewFrom = link;
    mountViewer(inSlide ? slide : (fullOn ? root : document.body), inSlide);
  }

  function onRootClick(e) {
    const link = e.target.closest("a[data-view]");
    if (!link || e.ctrlKey || e.metaKey || e.shiftKey) return;   // 새 탭으로 열려는 클릭은 그대로 둔다
    e.preventDefault();
    openViewer(link);
  }

  // ---------------------------------------------------------------------------
  // 단축키. 창(window)의 capture 단계에서 먼저 받아, 그림 보기와 전체 화면 동안에는 사이트의 단축키로 넘기지 않는다.
  // ---------------------------------------------------------------------------
  function onKeyDown(e) {
    if (!root) return;
    if (viewer) {
      // 그림을 크게 보는 동안에는 그림 넘기기와 닫기만 받는다
      e.stopImmediatePropagation();
      if (e.key === "Escape") { e.preventDefault(); closeViewer(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); stepViewer(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); stepViewer(-1); }
      return;
    }
    if (fullOn) {
      // 전체 화면에서는 슬라이드의 키만 받는다 (사이트의 단축키는 받지 않는다). 설정 창 안에서 누른 키는 그 컨트롤이 쓴다.
      e.stopImmediatePropagation();
      if (e.key === "Escape" && slidePop) { e.preventDefault(); closeSlideSettings(); return; }
      if (e.key !== "Escape" && e.target.closest && e.target.closest(".sl-settings-pop")) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === "Escape") { exitFull(); return; }
      // 슬라이드의 단추에 초점이 남아 있어도 스페이스가 그 단추를 누르지 않게 한다
      if (handlePlaybackKey(e)) { e.preventDefault(); return; }
      // 읽지 않는 동안의 방향키는 슬라이드를 넘긴다
      if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); stepFull(1); }
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); stepFull(-1); }
      return;
    }
    // 본문: Esc 로 읽기만 멈춘다 (헤더 패널과 서랍을 닫는 것은 사이트가 한다)
    if (e.key === "Escape") {
      if (synth) stopTts();
      return;
    }
    if (e.ctrlKey || e.altKey || e.metaKey || isTypingTarget(e.target)) return;
    // 단추 · 링크 · 접는 줄 위의 스페이스는 그 요소를 누르는 키로 남긴다
    if (e.key === " " && isPressableTarget(e.target)) return;
    if (handlePlaybackKey(e)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }

  // ---------------------------------------------------------------------------
  // 글쓴이 필터 (항목 카드가 있는 문서): 전체 / 내 경험과 생각 / Claude의 의견
  // ---------------------------------------------------------------------------
  function buildFilterPanel() {
    const box = document.createElement("div");
    box.className = "sl-settings";
    box.id = "sl-filter";
    box.innerHTML =
      '<div class="sl-row"><span class="sl-label">글쓴이</span><div class="sl-line" id="sl-author">' +
        pill("data-author", "all", "전체") + pill("data-author", "me", "내 경험과 생각") + pill("data-author", "claude", "Claude의 의견") +
      "</div></div>";
    box.addEventListener("click", function (e) {
      const b = e.target.closest("[data-author]");
      if (!b) return;
      author = b.dataset.author;
      applyAuthorFilter(box);
    });
    applyAuthorFilter(box);
    return box;
  }

  function applyAuthorFilter(box) {
    all("[data-author]", box).forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.author === author)); });
    all(".note", root).forEach(function (note) {
      const isMine = !note.classList.contains("claude");
      note.hidden = !(author === "all" || (author === "me") === isMine);
    });
    window.SiteModules.Header.setFilterActive(author !== "all");
  }

  // ---------------------------------------------------------------------------
  // 시작과 정리
  // ---------------------------------------------------------------------------
  function init() {
    destroy();
    const found = document.querySelector(ROOT_SELECTOR);
    if (!found) return;   // 다른 문서로 이미 넘어갔거나, 이 형식을 쓰지 않는 문서
    const Header = window.SiteModules.Header;
    const Navigation = window.SiteModules.Navigation;
    if (!Header || !Navigation || !window.SiteModules.Icons) {
      // 문서 파일을 직접 연 경우: 곧 사이트 뼈대(/#경로)로 옮겨 가므로 여기서는 아무 것도 하지 않는다
      console.info("[Slides] 사이트 뼈대가 없어 슬라이드 기능을 붙이지 않습니다.");
      return;
    }

    root = found;
    author = "all";
    frames = all(".slide-frame", root);
    const hasSlides = frames.length > 0;
    synth = hasSlides ? (window.speechSynthesis || null) : null;
    if (hasSlides && !synth) {
      console.info("[Slides] 이 브라우저는 읽어 주기를 지원하지 않아 스피커 단추와 읽기 설정, 이어 재생 단추를 넣지 않습니다.");
    }
    loadSettings();

    const pathKey = (window.SiteModules.state && window.SiteModules.state.currentPath) || window.location.hash;
    const store = window.SiteModules.SlidesMemory;
    memory = store[pathKey] || (store[pathKey] = { resume: [], autoAt: 0, ctx: null, heard: [] });
    if (!memory.heard) memory.heard = [];

    if (hasSlides) {
      Object.keys(EXTRA_ICONS).forEach(function (name) { window.SiteModules.Icons.register(name, EXTRA_ICONS[name]); });
      if (synth) loadSayWords();   // 재생 단추를 누르기 전에 받아 둔다
      all(".script > p:not(.meta)", root).forEach(splitSentences);
      frameSents = frames.map(function (frame) {
        const section = frame.closest("section");
        return section ? all(".script > p:not(.meta) .sent", section) : [];
      });
      offsets = [];
      totalSents = 0;
      frameSents.forEach(function (list) {
        offsets.push(totalSents);
        totalSents += list.length;
      });
      if (synth && window.CSS && CSS.highlights && window.Highlight) {
        wordMark = new Highlight();
        CSS.highlights.set(HIGHLIGHT_NAME, wordMark);
      }
      buildFrameButtons();

      if (synth) {
        playbar = document.createElement("div");
        playbar.className = "sl-playbar";
        playbar.hidden = true;
        playbar.title = "누른 자리부터 읽기";
        playbar.innerHTML = "<i></i>";
        playbar.addEventListener("click", onPlaybarClick);
        settingsEl = buildSettingsPanel();
        // 톱니 단추가 설정 창을 여닫는 단추가 되게 잇는다 (창은 설정 줄이 생긴 뒤에 만든다)
        if (buildSlidePop()) all(".sl-gear", root).forEach(function (g) { g.popoverTargetElement = popEl; });
        fillVoices();
        if (typeof synth.addEventListener === "function") listen(synth, "voiceschanged", fillVoices);
        listen(window, "pointerup", function () { rateDrag = false; });
      }
      listen(root, "click", onRootClick);
      // 슬라이드와 전체 화면 안에서 두 번 누르는 것이 사이트의 「본문 두 번 눌러 패널 열기」로 넘어가지 않게 한다
      listen(root, "dblclick", function (e) {
        // 본문 스크립트의 문장을 두 번 누르면 그 문장부터 읽는다 (사이트의 두 번 눌러 패널 열기로도 넘기지 않는다)
        const sent = synth && !fullOn && e.target.closest(".script .sent");
        if (sent && !e.target.closest("a[href], button, summary")) {
          e.stopPropagation();
          playFromSentence(sent);
          return;
        }
        if (fullOn || e.target.closest(".slide-frame")) e.stopPropagation();
      });
      listen(window, "keydown", onKeyDown, true);
      listen(document, "fullscreenchange", onFullscreenChange);
      // 창 크기가 바뀌면 자막 글자 크기(vw)와 줄 수, 짚기 오버레이 자리를 다시 맞춘다
      listen(window, "resize", function () {
        if (captionEl) paintCaption();
        if (reading) scheduleCueRelayout();
      });
    }

    const filterEl = root.querySelector(".note.claude") ? buildFilterPanel() : null;
    if (settingsEl || filterEl) {
      const panels = {};
      if (settingsEl) panels.settings = settingsEl;
      if (filterEl) panels.filter = filterEl;
      Header.setPanels(panels);
    }
    if (synth) {
      Header.setActions([{ id: PLAY_ACTION_ID, icon: "play", label: "슬라이드 이어 재생", pressed: false, onClick: togglePlay }]);
    }

    if (synth) paintSettings();
    if (hasSlides) {
      paintFull();
      paintTts();
    }

    Navigation.onLeave(destroy);
    // 창을 닫거나 다른 사이트로 갈 때: 소리가 남지 않게 읽기를 멈춘다
    listen(window, "pagehide", function () {
      if (synth) {
        stopTts();
        synth.cancel();
      } else {
        stopTts();
      }
      stopAudio();
      audioEl = null;
    });
  }

  /** 이 문서에 붙인 것을 모두 거둔다: 음성, 타이머, 전체 화면과 덮개, 진행 막대, 리스너, :root 에 적은 값. 여러 번 불러도 된다. */
  function destroy() {
    if (!root) return;
    try {
      if (synth) {
        stopTts();
        synth.cancel();
      } else {
        stopTts();
      }
      stopAudio();
      audioEl = null;
      if (document.fullscreenElement === root) {
        document.exitFullscreen().catch(function (err) { console.warn("[Slides] 전체 화면을 닫지 못했습니다:", err); });
      }
      closeFull(true);
      closeViewer();
      closeSlideSettings();
      removeCaption();
    } catch (err) {
      console.error("[Slides] 화면 정리 중 오류:", err);
    }
    if (playbar) playbar.remove();
    clearTimeout(rateToastTimer);
    if (rateToast) rateToast.remove();
    rateToast = null;
    sayRule = null;
    sayRuleKey = "";
    if (cueRelayoutRaf) {
      cancelAnimationFrame(cueRelayoutRaf);
      cueRelayoutRaf = 0;
    }
    // 본문에 붙인 단추와 필터 상태를 되돌린다 (본문이 그대로 남은 채 다시 붙는 경우에 겹치지 않게)
    all(".sl-btn, .sl-count, .sl-box-ring, .sl-check-line, .sl-circle", root).forEach(function (el) { el.remove(); });
    cueRings.clear();
    cueLines.clear();
    cuePlan = null;
    circlePending = [];
    all(".note[hidden]", root).forEach(function (note) { note.hidden = false; });
    disposers.forEach(function (dispose) { dispose(); });
    disposers = [];
    if (wordMark && window.CSS && CSS.highlights) CSS.highlights.delete(HIGHLIGHT_NAME);
    ["--sl-cue", "--sl-cap-bg", "--sl-cap-fg", "--sl-cap-blur"].forEach(function (name) {
      document.documentElement.style.removeProperty(name);
    });
    root = null;
    frames = [];
    frameSents = [];
    offsets = [];
    totalSents = 0;
    synth = null;
    memory = null;
    wordMark = null;
    reading = null;
    autoplay = null;
    fullOn = false;
    fullFrame = null;
    settingsEl = null;
    if (popEl) popEl.remove();
    popEl = null;
    slidePop = null;
    playbar = null;
    viewer = null;
    viewList = [];
    viewFrom = null;
  }

  return {
    init: init,
    destroy: destroy,
    isActive: isActive,
    captionParts: captionParts,  // 자막을 끊는 규칙. 시험에서 문장을 직접 넣어 확인한다
    captionMarks: captionMarks   // 자막의 줄을 직접 바꾸는 자리(<wbr data-cap>)
  };
})();

window.SiteModules.Slides.init();
