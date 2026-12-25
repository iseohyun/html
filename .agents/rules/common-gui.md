# Common GUI 동기화 기록

> 원본: `sh-standard/webapp-common-gui/rules/changes.md` (이 저장소가 표준 원본 호스트)
> 이 파일은 `common-gui-sync` · `check-app.mjs`가 호스트 사이트(`iseohyun.com`) 자신의 적합성 기준을 확인할 때 읽는다.

- 기준 판(처음 만들 때 따른 판): v0.5.0 (2026-11-20)
- 확인한 판: v0.8.0 (2026-12-24)
- 화면 틀: 씀
- 계열: 없음 (표준 호스트 저장소)
- 원본: 이 저장소 `sh-standard/webapp-common-gui/` (직접 참조, 별도 복사본을 두지 않음)

## 이 앱(표준 호스트)이 표준과 다르게 한 것

| 항목 | 이 앱 | 까닭 |
| :--- | :--- | :--- |
| 공유 파일 위치 | `theme-icon.css` · `map.css` · `cg-update.js` 등을 `sh-standard/webapp-common-gui/` 원본 경로에서 직접 불러옴 | 표준 원본을 소유한 호스트 저장소이므로 중복 사본을 만들지 않음 |
| 뼈대 CSS · 선택자 | `tokens.css` · `shell.css` 대신 호스트 통합 스타일 `style.css`(레거시 문서 본문 + SPA 뼈대)를 유지. `#mobile-menu-btn` · `.drawer-resizer` · `#sidebar-panel` 등 호스트 선택자 사용 | 수백 개 기존 문서 본문 스타일과 공존하기 위한 호스트 구조. 역할 토큰 값(`--map-sea-theme` · `--map-edge` · `--map-alert` 포함)과 동작 규격은 표준 `v0.8.0`과 동기화 유지 |
| 아이콘 스프라이트 | `modules/core/icons.js`가 문서 본문·뼈대용 인라인 SVG 스프라이트를 생성. `#i-tack`(고정) · `#i-pin`(지도 위치) ID는 표준 `icons.svg`와 100% 일치시킴(`map-pin` 별칭 하위 호환) | 호스트는 정적 SVG sprite 로드 없이 즉시 뼈대를 그려야 함 |
| 다국어(i18n) | 한국어 단일 기술 문서 사이트로 운영 | 번역 대상 앱이 아닌 개인 기술 문서·표준 허브 |

## Common 항목

| 항목 ID | 판 | 결정 | 날짜 | 메모 |
| :--- | :--- | :--- | :--- | :--- |
| shared-files | v0.8.0 | 보류 | 2026-12-24 | `theme-icon.css` · `map.css` · `cg-update.js`는 원본 직접 로드; `tokens.css` · `shell.css` · `sheet.css`는 호스트 `style.css`와 점진 통합 보류 |
| cg-shell | v0.8.0 | 적용 안 함 | 2026-12-24 | 호스트 자체 SPA 모듈(`navigation.js` · `settings.js` · `header.js`)이 동등 동작 수행 |
| theme-icon | v0.8.0 | 적용 | 2026-12-24 | `index.html`에서 `/sh-standard/webapp-common-gui/theme-icon.css` 직접 로드 |
| theme-set-2 | v0.8.0 | 적용 | 2026-12-24 | 12종 테마(`style.css` + `settings.js`) 및 전체 스킨 `--map-sea-theme` · `--map-edge` · `--map-alert` 토큰 동기화 완료 |
| icon-roles | v0.8.0 | 적용 | 2026-12-24 | `icons.js`: `#i-user` 로그인 · `#i-gear` 설정 · `#i-tack` 서랍 고정 · `#i-pin` 지도 위치로 표준 통일 |
| rail-icon-only | v0.8.0 | 적용 | 2026-12-24 | 레일 아이콘 전용(`title` · `aria-label` · `data-tooltip`) |
| screen-axis | v0.8.0 | 적용 | 2026-12-24 | 세 칸 축(600/601 · 1279/1280px) 준수 |
| settings-drawer-fit-and-footer-link | v0.8.0 | 적용 | 2026-12-24 | `style.css`(`100dvh`) + `header.js`(「상세 설정으로 →」 단독 하단 행) |
| menu-mobile-only-and-search-pos | v0.8.0 | 적용 안 함 | 2026-12-24 | 동작은 동일하나 호스트 `style.css`의 `#mobile-menu-btn` 선택자 사용(`.cg-menu-btn` 미사용) |
| drawer-resize-swipe | v0.8.0 | 적용 안 함 | 2026-12-24 | 동작은 동일하나 호스트 `style.css`의 `.drawer-resizer` 선택자 사용(`.cg-resizer` 미사용) |
| drawer-per-rail-width-and-pin | v0.8.0 | 적용 | 2026-12-24 | `navigation.js` · `style.css`: 레일 아이콘별 서랍 폭(`iseohyun_panel_widths_v1`) + 닫기 왼쪽 고정 버튼(`#panel-pin-btn`, `#i-tack`, 기본 고정해제 덮개) + 레일별 기억(`iseohyun_panel_pins_v1`) |
| map-display-standard | v0.8.0 | 적용 | 2026-12-24 | `index.html`에서 `/sh-standard/webapp-common-gui/map.css` 직접 로드 + `map-demo.js` 표준 리모컨·타이틀바·로딩 오버레이 구현 |
| map-loading-overlay | v0.8.0 | 적용 | 2026-12-24 | `map-demo.js` `#map-demo-loading` 반투명 검은색 로딩 오버레이 + `initialLayer` 부팅 동기화 |
| map-zindex-isolation | v0.8.0 | 적용 | 2026-12-24 | `map.css` `isolation: isolate` 및 내부 z-index `< 60` 준수 |
| map-remote-no-border | v0.8.0 | 적용 | 2026-12-24 | `map-demo.js` `.cg-map-ctl` 사용 |
| map-world-detail-and-seam | v0.8.0 | 적용 | 2026-12-24 | `map-demo.js` `world('detail')` + `.cg-map-seam` |
| map-neighbor-admin-dynamic | v0.8.0 | 적용 | 2026-12-24 | `map-demo.js` `.cg-map-foreign-area` · `.cg-map-foreign-edge` |
| address-input-search-standard | v0.8.0 | 적용 | 2026-12-24 | `t1.kakaocdn.net` 준수 (`t1.daumcdn.net` 미사용) |
| auto-manual-version-sync | v0.8.0 | 적용 | 2026-12-24 | `script.js`에서 `/sh-standard/webapp-common-gui/cg-update.js` 직접 로드 + `modules/features/update-check.js` 연동 |
| byos-data-standard | v0.8.0 | 적용 | 2026-12-24 | `sh-standard/byos/client/byos.js` 직접 로드 + Google Drive / OneDrive / GitHub Gist 어댑터 완비 |
| system-bars | v0.8.0 | 적용 | 2026-12-24 | `index.html` `viewport-fit=cover` + `theme-color` 메타 태그 적용 |
| i18n-and-filter-list-enhancements | v0.8.0 | 해당 없음 | 2026-12-24 | 한국어 단일 기술 문서 호스트 |
| bottom-sheet-and-dialog | v0.8.0 | 보류 | 2026-12-24 | `map-demo.js` 자체 바텀시트·다이얼로그를 추후 `cg-sheet.js`로 통합 예정 |
| non-shell-bare-profiles-and-tokens-json | v0.8.0 | 해당 없음 | 2026-12-24 | Android Compose 등 네이티브 앱 토큰 동기화 대상 아님 |
| year-holiday-bottom-bar-default | 다음 판(미정) | 적용 | 2026-12-25 | `site-history.js` · `settings.js` · `style.css`: 잔디 `오늘표시`(기본 켜짐) + 휴일 기본 아래변(`inset 0 -2px 0 0 var(--day-sun)`) + `휴일 글자`(기본 켜짐, `3·1절`=`31`, 대체공휴일 본래 첫 글자) + 정사각형 선택(`holidayStyle`) 상단/전체 설정 동기화 |
| glass-overlay-autohide-header-and-motion | 다음 판(미정) | 적용 | 2026-12-25 | `style.css` · `header.js` · `navigation.js` · `index.html`: `--surface` 유리 헤더 vs `--sunken` 레일, 둥근 사다리꼴 탭, 스크롤 헤더 자동 숨김(기본), `58~62%` 유리 오버레이, 미고정 서랍↔드롭다운 순차 전환, 고스트 버튼·톱니 45° 회전·탄성 모션 적용 |
