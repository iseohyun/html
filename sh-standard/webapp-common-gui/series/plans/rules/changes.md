---
title: "Plans 계열 · 판 이력"
status: "설계문서"
category: "Plans 계열"
---
> 판: v0.4.0 · 홈페이지에는 이 문서의 견본이 없습니다.
> 다루는 것: 판마다 바뀐 항목, 판을 올리는 규칙

# 판 이력

Plans 계열이 바뀔 때마다 바뀐 항목을 한 줄씩 적고 항목 ID를 붙입니다. 받아 가는 방법과 앱 쪽 기록은 Common GUI의 [「판 이력」](#/sh-standard/webapp-common-gui/rules/changes.md)과 같습니다. 앱은 자기가 어느 판까지 확인했는지 기록해 두고, 그보다 새 판의 항목만 하나씩 골라 받습니다.

이 계열은 Common GUI의 덧판이므로, 이 계열을 따르는 앱은 **두 판 이력을 모두** 확인합니다(Common 먼저). 배치 · 틀 · 흐름이 부딪히면 이 계열을 따르고, 그 밖의 것은 Common을 따릅니다([「계열」](#/sh-standard/webapp-common-gui/rules/series.md)).

## 지금 판

| 항목 | 값 |
| :--- | :--- |
| 판 | v0.4.0 |
| 날짜 | 2026-12-24 |
| 바탕 판 | Common GUI v0.8.0 |

## 바뀐 항목

새 판이 위에 옵니다. 「앱에 할 일」은 이 항목을 받기로 했을 때 앱에서 하는 일입니다.

| 항목 ID | 판 | 날짜 | 종류 | 무엇이 | 앱에 할 일 | 규칙 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `map-play-single-segment-step` | v0.4.0 | 2026-12-24 | 바꿈 | **지도 재생(`▶`) 1회 클릭당 1구간(거점 1개) 진행 후 자동 정지**. *(Common에서 Plans 계열로 이관)* 플레이 버튼 1회 클릭 시 다음 1개 거점(또는 현재 세부 구간)까지만 진행 후 자동 정지하며 날짜 전환 시 타임라인 해당 일자로 스크롤 | 재생 목표 끝점을 `+1` 거점(집중 모드 `simFrac1`)으로 제한하고 도달 시 자동 정지 및 날짜 변경 스크롤을 적용한다 | [「지도」](#/sh-standard/webapp-common-gui/rules/map.md) |
| `map-route-badge-day-scroll-and-stay-zoom-exclude` | v0.4.0 | 2026-12-24 | 바꿈 | **경로 배지 `showMoves` 연동 · `<`/`>` 날짜 전환 시 타임라인 스크롤 · 당일 확대 시 숙소 출/도착 제외**. *(이관)* | 경로 배지를 `showMoves`로 제어하고, 날짜 전환 시 `data-date` 스크롤, 당일 자동 확대에서 숙소 출·도착 경로를 제외한다 | [「지도」](#/sh-standard/webapp-common-gui/rules/map.md), [「일정 타임라인」](#/sh-standard/webapp-common-gui/rules/timeline.md) |
| `map-entry-select-day-all-toggle-pulse` | v0.4.0 | 2026-12-24 | 추가 | **상세 경로 중 일정 선택 시 전체 복귀 · 반복 선택 시 `해당 일 ↔ 전체 일정` 카메라 토글 + 2회 펄스 강조**. *(이관)* | 동일 위치 반복 선택 시 `day ↔ all` 프레임 토글 및 2회 확장 펄스 애니메이션을 적용한다 | [「지도」](#/sh-standard/webapp-common-gui/rules/map.md) |
| `transit-stay-boundary-standard` | v0.4.0 | 2026-12-24 | 바꿈 | **중간 숙소 목적지·거점 포함 및 당일 최초 이동 숙소 출발**. *(이관)* 밤 사이 숙소가 있으면 마지막 일정→숙소→다음날 첫 일정으로 연결하고 지도 거점·`◀`/`▶`·재생에 숙소를 포함한다 | `mapEntries`에 중간 숙소를 거점으로 삽입하고 교통 추천·상세에서 `board`/`alight` 좌표를 최우선 사용한다 | [「일정 타임라인」](#/sh-standard/webapp-common-gui/rules/timeline.md) |
| `header-trail-toggle-moves` | v0.4.0 | 2026-12-24 | 추가 | **플랜 헤더 발자취(`i-trail`) 이동 수단 표시 토글**. *(이관)* 편집 아이콘 왼쪽에 `i-trail`을 배치해 타임라인 이동 수단·지도 경로 배지 출력을 제어한다 | 헤더에 `i-trail` 버튼을 두고 `showMoves` 설정과 동기화한다 | [「일정 타임라인」](#/sh-standard/webapp-common-gui/rules/timeline.md) |
| `transit-sheet-6modes-and-walk-osrm` | v0.4.0 | 2026-12-24 | 바꿈 | **교통편 선택 6종 세로 `BottomSheet` · 자차+도보 OSRM 라우팅**. *(이관 · 이전 말풍선 `timeline-transport-popover` 대체 통합)* `도보·자차·대중교통·KTX·비행기·선박` 세로 1열 서랍 + 자차/도보 OSRM 폴리라인 BYOS 캐싱 | 교통편 선택을 `BottomSheet` 6종 세로 배치로 통일하고 자차·도보 OSRM 라우팅을 `info.roadPts`에 캐싱한다 | [「일정 타임라인」](#/sh-standard/webapp-common-gui/rules/timeline.md) |
| `car-osrm-route-and-byos-cache` | v0.4.0 | 2026-12-24 | 추가 | **자차·택시 OSRM 라우팅 · BYOS `roadPts` 캐싱 · 섬/우회 차단(해상 분리) · 정적 큰길 A* 폴백**. *(이관)* 스냅 >1.5km 또는 우회 >3배 시 폐기, 선박 구간 곡선 점선 해로 + `i-ship` | `roadPts` → OSRM(스냅/우회 가드) → 정적 큰길 A* 3단계 경로 조회 및 해상 분리를 적용한다 | [「지도」](#/sh-standard/webapp-common-gui/rules/map.md) |
| `map-title-move-more-and-existing-transit-edit` | v0.4.0 | 2026-12-24 | 바꿈 | **타이틀바·핀 현재 스케줄 제목 통일 · 이동 줄 선택 시 `…`(`i-more`) · 기입력 방향 `↑/↓ 교통편` 숨김**. *(이관)* | 타이틀바·핀에 일정 제목 출력, 이동 줄 선택 시 `i-more` 노출, 상세 서랍에서 기입력 방향 교통편 버튼을 숨긴다 | [「일정 타임라인」](#/sh-standard/webapp-common-gui/rules/timeline.md) |
| `timeline-bottomsheet-unified-edit-and-transit` | v0.4.0 | 2026-12-24 | 바꿈 | **타임라인 `…` 메뉴 · `i` 하단 서랍(`BottomSheet`) 2단 보기/편집 일원화 · Plan B 시나리오 · UniPalette 7×3 분류색**. *(이관 · 이전 `timeline-more-menu-details-and-plan-b` · `timeline-edit-bar-transit-skip-and-categories` 최종 통합)* 하향 인라인 편집 바 폐기, `…` 메뉴(`i-pin`·`i-info`·`B`·`i-phone`), `i` 서랍 1차/2단 펼침 + `i-pin` 왼쪽 `↑/↓ 교통편` + 통합 편집 폼(전화·운영·휴무·다중 URL/포스터·메모) + Plan B 3점 지도 비교 | 타임라인 하향 편집 바를 제거하고 `EntryDetailSheet` 2단 보기/편집 · `ScenarioSheet`(Plan B) · 7×3 분류색을 적용한다 | [「일정 타임라인」](#/sh-standard/webapp-common-gui/rules/timeline.md) |
| `timeline-area-label-full-short-duration` | v0.4.0 | 2026-12-24 | 바꿈 | **타임라인 세로 대표 지역명 최소 2단계(시·군·구) 필수 · 동일 지역 이동 시 3단계 자동 승격 · 최장 체류 대표 선정**. *(이관)* | `areaGroups`에서 최소 2단계 정규화, 동일 인접 구간 3단계 승격, 숙박·이동 제외 최장 체류 장소 선정을 적용한다 | [「일정 타임라인」](#/sh-standard/webapp-common-gui/rules/timeline.md) |
| `stay-form-preset-fav-choseong-and-settings-sync` | v0.4.0 | 2026-12-23 | 추가 | **숙박 입력 `상호명(별명)` · 초성 추천 검색 · 즐겨찾기(★) 우선 노출 · 앱 설정/프리셋 BYOS 양방향 동기화**. *(이관)* | 숙박 폼에 초성 검색·즐겨찾기 드롭다운을 추가하고 `iseohyun-data/settings/{appId}.settings.json`에 LWW 동기화한다 | [「일정 타임라인」](#/sh-standard/webapp-common-gui/rules/timeline.md), [「BYOS 저장소와 폴더」](#/sh-standard/byos/rules/storage.md) |
| `move-hhmm-crossday-and-urban-road-snap` | v0.4.0 | 2026-12-22 | 바꿈 | **이동 소요 시간 `HH:MM`(`01:26`) 통일 · 일차 간 이동 도착 일차 표시 · 도심 도로 스냅 · 직통 시내버스 우선 추천**. *(이관)* | 이동 시간 포맷터를 `HH:MM`으로 통일하고, 전날→다음날 아침 이동을 도착 일차 머리줄 아래에 표시한다 | [「일정 타임라인」](#/sh-standard/webapp-common-gui/rules/timeline.md) |
| `map-transit-framing-stop-dots-official-colors-play-stop` | v0.4.0 | 2026-12-22 | 바꿈 | **이동 집중 모드 · 버스 탑승구간 확대/정거장 통과점 · 지하철 대외 공식색/곡선 선로 정합/환승 스탑 · 걷기/위성 직접 재생**. *(이관 · 이전 `map-move-sim-and-transfer-precision` · `map-move-focus-and-live-transit` 통합)* | 버스·지하철 탑승~하차 기준 확대, 정거장 통과점, 지하철 전체 공식색·곡선 정합·환승 스탑, 걷기 궤적 및 위성 직접 재생을 적용한다 | [「지도」](#/sh-standard/webapp-common-gui/rules/map.md) |
| `move-sheet-step-list-ui` | v0.4.0 | 2026-12-22 | 바꿈 | **이동 상세 서랍 헤더(`{start}-{end} hh:mm` + 우측 `i-map`/`i-x`) · 구간별 이동 목록 · 연계 대중교통↔택시 전환**. *(이관 · 이전 `map-transit-access-leg-colors-and-sheet-header` 통합)* | 이동 상세 서랍을 구간별 이동 목록 + 우측 외부 지도 앱 아이콘 + 하단 접이식 연계/시간표/차편 구조로 맞춘다 | [「일정 타임라인」](#/sh-standard/webapp-common-gui/rules/timeline.md) |
| `schedule-timeline-standard` | v0.4.0 | 2026-12-22 | 추가 | **일정 타임라인 2줄 트리 · 일정 헤더 편집/공유 · 숨기기/제목 재입력 삭제 · 지도 사이드바 `일정 목록(N)` 전용**. *(이관 · 이전 `schedule-edit-delete-and-clean-ui` · `map-sidebar-and-schedule-header` 통합)* | 타임라인 2줄 트리·갈래 전환·편집 모드 숨기기/제목 재입력 삭제 및 지도 사이드바 `일정 목록(N)`(`<ul>` 전용)을 적용한다 | [「일정 타임라인」](#/sh-standard/webapp-common-gui/rules/timeline.md), [「지도」](#/sh-standard/webapp-common-gui/rules/map.md) |
| `plans-icons-dedup` | v0.4.0 | 2026-12-24 | 바꿈 | **Common 승격 완료 아이콘 8종 중복 제거 (`series/plans/icons.svg` `v0.1.3`)**. `i-edit`·`i-lock`·`i-unlock`·`i-pause`·`i-bed`·`i-plane`·`i-train`·`i-bus`를 Common `icons.svg`로 일원화하고 Plans 고유 4종(`i-plus`·`i-install`·`i-meal`·`i-image`)만 유지 | 최신 Common `icons.svg`와 `series/plans/icons.svg`(`v0.1.3`)를 함께 사용한다 | [「더한 아이콘」](#/sh-standard/webapp-common-gui/series/plans/rules/icons.md) |
| `byos-share-sheet` | v0.4.0 | 2026-12-22 | 바꿈 | 공유 서랍을 BYOS 기준으로 확장(`ShareSheet.tsx`): 원본 사용자 · 업링크 새로고침/끊기 · `링크`/`파일복사` 전환 · 100% 폭 `공유`/`취소`. 바탕: Common `share-sheet-owner-and-mode` | 공유 서랍을 `rules/sheets.md`와 Common `share-sheet-owner-and-mode` 구조로 맞추고, 설정 페이지에 BYOS 저장소 · BYOS JSON 입출력 줄을 둔다 | [「서랍」](#/sh-standard/webapp-common-gui/series/plans/rules/sheets.md) 「공유 서랍」 |
| `series-plans` | v0.3.0 | 2026-12-21 | 바꿈 | 이름을 **Plans 계열**로, 원본 폴더를 `sh-standard/webapp-common-gui/series/plans/`로(Common GUI의 계열). 판은 이어 센다. 견본 앱을 두지 않고, 어느 앱에서 고친 것이든 표준에 먼저 올린다. 앱 쪽 기록은 Common과 합쳐 `.agents/rules/common-gui.md` 하나로. 바탕: Common `series` | Common `series`를 받으면서 함께 한다: `.agents/rules/mobile-common-gui.md`(또는 `plans-common-gui.md`)의 판 · 항목 결정을 `common-gui.md`의 「계열: Plans 계열」 · 「계열 판」 · 「계열 항목」으로 옮기고 옛 파일을 지운다. 에이전트 안내 · 코드 주석의 이름과 문서 주소를 바꾼다 | [「개요」](#/sh-standard/webapp-common-gui/series/plans/rules/overview.md) |
| `frame-axis` | v0.3.0 | 2026-12-21 | 바꿈 | 화면 틀 경계를 창 폭 960px 하나에서 Common의 세 칸 축으로: 전체(1280px 이상)는 오른쪽 레일 + 본문을 미는 패널, 반쪽(601 ~ 1279px)은 레일이 늘 보이고 패널은 처음에 닫혀 있다가 본문 위에 덮어 열림, 모바일(600px 이하)은 오른쪽 서랍. 헤더 메뉴 아이콘은 모바일에서만. 테마 아이콘 이름을 숨기는 「좁은 화면」도 모바일만. home 배치(본문 상자 900px)는 그대로. 바탕: Common `screen-axis` | Common `screen-axis`를 먼저 받는다. 960px 미디어 쿼리를 600 · 1280px 두 경계로 나누고, 반쪽에서는 패널을 본문 위에 덮어 열고(바깥 · Esc · 줄 고르기로 닫음) 서랍은 모바일에서만 쓴다 | [「화면 틀」](#/sh-standard/webapp-common-gui/series/plans/rules/frame.md) 「칸마다」 |
| `rail-gear` | v0.3.0 | 2026-12-21 | 바꿈 | 레일 아래 「설정」(설정 페이지)을 조절기 `i-sliders`에서 톱니 `i-gear`로(헤더의 현재 화면 설정과 같은 톱니), 로그인 전 계정을 `i-login`에서 사람 `i-user`로. 이 계열의 더한 역할(편집 · 새 항목 · 지도 고정 · 앱 설치 · 지도 붙이기)은 `series/plans/plans-icon-roles.json`에. 바탕: Common `icon-roles` | Common `icon-roles`를 받으면서 레일의 설정 · 계정 아이콘을 바꾸고 `series/plans/plans-icon-roles.json`을 받는다 | [「화면 틀」](#/sh-standard/webapp-common-gui/series/plans/rules/frame.md) 「레일」, [「더한 아이콘」](#/sh-standard/webapp-common-gui/series/plans/rules/icons.md) |
| `mobile-rename` | v0.2.0 | 2026-12-21 | 바꿈 | 이름을 Plans Common GUI에서 **Mobile Common GUI**로, 원본 폴더를 `sh-standard/plans-common-gui/`에서 `sh-standard/mobile-common-gui/`로(v0.3.0에서 다시 Plans 계열로). 대상을 일정 · 여행 앱에서 모바일 앱 전체로 넓히고, 규칙을 「모바일 공통」(모든 앱)과 「일정 표시」(타임라인 · 지도의 기간 줄 · home 배치, 일정을 보여 주는 앱만) 두 층으로 나눔. 규칙 내용은 그대로. 옛 주소에는 옮겼다는 안내만 남김 | 앱 기록 `.agents/rules/plans-common-gui.md`를 `mobile-common-gui.md`로 옮기고 제목 · 원본 경로를 새 이름으로. 에이전트 안내(AGENTS.md 등) · 코드 주석의 이름과 문서 주소를 바꾼다. 일정을 보여 주지 않는 앱은 「일정 표시」 층 항목을 「해당 없음」으로 | [「개요」](#/sh-standard/webapp-common-gui/series/plans/rules/overview.md) |
| `home-stack` | v0.1.4 | 2026-12-19 | 바꿈 | home 배치 기준을 창 폭 960px에서 본문 상자 폭 900px(`@container`, 레일 · 패널을 뺀 본문)로. 900px 미만이면 지도 → 목록 → 히스토리로 쌓고 지도는 550px. 쌓였을 때만 헤더 맨 앞(앱 고유 아이콘 · 연필보다 앞)에 「지도 붙이기」(지도 아이콘 `i-map`, 켜면 채운 모양, 처음은 꺼짐, 이 기기에 기억): 켜면 지도가 헤더 아래에 붙고 창 높이의 45%(280 ~ 420px)로 줄며, 목록만 남은 높이의 상자 안에서 넘김. 바꿀 때 토스트. WebApp 「지도 고정」을 이 이름으로 부름(이 계열의 「지도 고정」은 리모컨의 자물쇠). 화면 틀의 960px(레일 · 패널 → 서랍)은 창 폭 그대로. 바탕: WebApp `container-breakpoints` · `map-pin` | WebApp의 두 항목을 먼저 받는다. home의 두 칸 기준을 본문 상자의 `@container`(900px)로 옮기고, 헤더는 본문 상자에 건 `ResizeObserver`로 같은 값을 읽어 쌓였는지 안다. 쌓였을 때만 헤더 맨 앞에 지도 붙이기 단추를 걸고(다른 화면으로 가면 치움), 단추 이름과 토스트 글은 「지도 붙이기」로 쓴다 | [「화면 틀」](#/sh-standard/webapp-common-gui/series/plans/rules/frame.md) 「헤더」 「home」 「지도 붙이기」 |
| `theme-icons` | v0.1.3 | 2026-12-19 | 바꿈 | 테마 디스크를 WebApp 테마 아이콘(공유 파일 `theme-icon.css`: 밝은 테마는 흰 테두리, 어두운 테마는 어두운 테두리에 테마색 알맹이)으로. 크기는 이 계열대로 지름 40px · 여섯 개씩 두 줄, 넓은 화면은 아이콘 아래에 이름, 좁은 화면(960px 이하)은 아이콘만. 바꾼 테마는 판에 글을 남기지 않고 헤더의 토스트로만 알림(「테마: 퍼플」). 현재 화면 설정 판의 사용자 테마 안내 한 줄도 토스트로(「테마: 사용자 · 세 색은 설정 페이지에서 고칩니다」). 공유 서랍의 「주소 복사」 결과도 같은 토스트. 바탕: WebApp `theme-icon` · `toast` | WebApp의 두 항목을 먼저 받는다. 테마 디스크를 `theme-choice` 단추 안의 `theme-icon` · `theme-name`으로 바꾸고 `--theme-icon-size`를 40px로 둔다. 판의 사용자 테마 안내 줄을 지우고 토스트로 띄운다. 주소 복사 알림도 헤더의 토스트로 옮긴다 | [「설정」](#/sh-standard/webapp-common-gui/series/plans/rules/settings.md) 「현재 화면 설정」 「그리는 규칙」, [「서랍」](#/sh-standard/webapp-common-gui/series/plans/rules/sheets.md) 「공유 서랍」 |
| `map-lock` | v0.1.2 | 2026-12-19 | 바꿈 | 지도 리모컨의 손바닥을 지도 고정(자물쇠 `i-lock` · `i-unlock`, 고정이면 눌린 모양)으로. 터치 기기는 고정, 마우스면 풀린 채 시작. 고정된 지도를 옆으로 밀거나 끌면 지도 안 알림 「지도 움직이기를 켤까요?」 + 「켜기」, 확대 · 축소 손짓은 저절로 풀고 열린 자물쇠와 함께 알림. 확대 · 축소 단추(+ · −)는 PC에서도 없앰. 전체 보기는 지도가 옮겨졌을 때만 | 손바닥 단추를 자물쇠로 바꾸고 기기별 처음 상태 · 묻는 알림 · 저절로 풀기를 넣는다. +/− 단추(지도 라이브러리의 기본 확대 단추 포함)를 떼고, 전체 보기는 처음 보기에서 벗어났을 때만 보인다. `icons.svg`에서 `i-hand` · `i-minus`를 빼고 `i-lock` · `i-unlock`을 넣는다 | [「지도」](#/sh-standard/webapp-common-gui/series/plans/rules/map.md) 「리모컨과 지도 고정」 |
| `sea-setting` | v0.1.1 | 2026-12-19 | 추가 | 설정 페이지의 「지도 바다」(테마 바로 아래): 하늘(기본) · 파랑 · 청록 · 회색 · 직접(밝은 · 어두운 테마 두 색). 동그라미 32px, 아래에 미리 보기 그림. 기억은 `sea` · `customSea` | 행정경계 지도가 있는 앱만. WebApp `map-sea` · `sea-pick`을 받고 설정 페이지에 칸을 더한다 | [「설정」](#/sh-standard/webapp-common-gui/series/plans/rules/settings.md) 「공통 항목」 「그리는 규칙」 |
| `theme-discs-2` | v0.1.1 | 2026-12-18 | 바꿈 | 테마 디스크 열두 개를 여섯 개씩 두 줄로(첫 줄 시스템 · 밝게 · 어둡게 · 스톤 · 네이비 · 고대비, 둘째 줄 브라운 · 골드 · 퍼플 · 아이보리 · 핑크 · 사용자). 고대비 · 색 테마 · 사용자는 바탕에 강조색 점을 찍은 디스크. 사용자 테마의 세 색은 설정 페이지의 테마 바로 아래에서 고치고, 현재 화면 설정 판에는 그 안내 한 줄. 바탕: WebApp `theme-set-2` · `custom-theme` | WebApp의 두 항목을 먼저 받고, 디스크 판을 6칸 격자로 바꾸고 디스크 일곱 개를 더한다. 설정에 `customTheme`을 더하고 설정 페이지에 세 색 편집을 둔다 | [「설정」](#/sh-standard/webapp-common-gui/series/plans/rules/settings.md) 「현재 화면 설정」 「공통 항목」 「그리는 규칙」 |
| `no-header-tabs` | v0.1.0 | 2026-12-14 | 추가 | 헤더 탭을 두지 않음. home은 지도 · 목록 · 히스토리 한 화면(960px 아래 세로로 쌓음), 항목 화면은 타임라인 → 지도 | 헤더 탭을 없애고 화면을 레일 · 패널 · 주소로 오가게 한다. 예전 탭 주소는 새 주소로 보낸다 | [「화면 틀」](#/sh-standard/webapp-common-gui/series/plans/rules/frame.md) 「home」 |
| `right-sidebar` | v0.1.0 | 2026-12-14 | 추가 | 레일 + 패널을 오른쪽에, 헤더 메뉴 아이콘은 오른쪽 끝. 패널 머리에 + | 사이드바 · 서랍을 오른쪽으로 옮긴다 | [「화면 틀」](#/sh-standard/webapp-common-gui/series/plans/rules/frame.md) 「오른쪽 사이드바」 |
| `header-order` | v0.1.0 | 2026-12-14 | 추가 | 헤더 오른쪽 차례 고정: (앱 고유) → 연필 → 공유 → 톱니 → 메뉴. 왼쪽 제목은 항목 이름 | 헤더 아이콘 차례를 맞추고, 본문에서 항목 이름을 뺀다 | [「화면 틀」](#/sh-standard/webapp-common-gui/series/plans/rules/frame.md) 「헤더」 |
| `entry-route` | v0.1.0 | 2026-12-14 | 추가 | 주소 없이 들어오면 오늘 진행 중 → 가장 가까운 항목 → home(처음 한 번만). 목록 한 줄(이름 · YY/MM, 최근 먼저) | 첫 화면 고르기와 목록 줄을 맞춘다 | [「화면 틀」](#/sh-standard/webapp-common-gui/series/plans/rules/frame.md) 「주소」 |
| `read-edit-mode` | v0.1.0 | 2026-12-14 | 추가 | 읽기(기본) · 편집(헤더 연필) 모드, 고른 줄의 연필 메뉴, 줄 아래 상자, 지우기 한 번 더 묻기 | 두 모드를 두고, 고치는 단추를 편집 모드로 옮긴다 | [「읽기 · 편집 모드」](#/sh-standard/webapp-common-gui/series/plans/rules/modes.md) |
| `two-settings` | v0.1.0 | 2026-12-14 | 추가 | 현재 화면 설정 판(헤더 톱니, blur · ease 0.25s, 헤더는 흐리게 하지 않음)과 설정 페이지(레일). 공통 항목: 테마 · 지도 앱 · 글자 크기 · 글꼴 · 강조색. 이 기기에만 기억 | 설정 창을 둘로 나누고 공통 항목 · 그리는 규칙을 맞춘다 | [「설정」](#/sh-standard/webapp-common-gui/series/plans/rules/settings.md) |
| `bottom-sheet` | v0.1.0 | 2026-12-14 | 추가 | 아래에서 올라오는 서랍: peek(주요 칸까지) · 끌어 올려 자세히 · 내려 닫기, 머리의 연필 | 줄의 자세한 내용을 서랍으로 보인다 | [「서랍」](#/sh-standard/webapp-common-gui/series/plans/rules/sheets.md) 「아래 서랍」 |
| `share-sheet` | v0.1.0 | 2026-12-14 | 추가 | 공유 서랍: 주소 · 주소 복사 · 다른 앱으로 공유 · 공유 범위 안내 | 헤더 공유 아이콘을 공유 서랍으로 바꾼다 | [「서랍」](#/sh-standard/webapp-common-gui/series/plans/rules/sheets.md) 「공유 서랍」 |
| `map-remote` | v0.1.0 | 2026-12-14 | 추가 | 지도 리모컨(오른쪽 위 세로)과 손바닥 잠금. 지도는 처음에 멈춰 있음. 폰(960px 아래)에는 +/− 단추를 기본으로 두지 않음 | 지도 조작을 리모컨으로 모으고 손바닥이 켜졌을 때만 끌기 · 확대를 받는다 | [「지도」](#/sh-standard/webapp-common-gui/series/plans/rules/map.md) 「리모컨과 손바닥 잠금」 |
| `region-map` | v0.1.0 | 2026-12-14 | 추가 | 행정경계 SVG 지도: 들른 곳 옅게, 번호 · 이동선 · 장소 이름, 겹침 피하기, 동선 전체 맞추기 | 행정경계 보기가 있는 앱만 | [「지도」](#/sh-standard/webapp-common-gui/series/plans/rules/map.md) 「행정경계 지도」 |
| `period-stepper` | v0.1.0 | 2026-12-14 | 추가 | 지도 위 기간 줄, ◀ ▶ 차례 고르기, 세모 기둥 글, 타임라인 · 지도 함께 강조 | 지도 위 줄을 넣고 고르기를 타임라인과 잇는다 | [「지도」](#/sh-standard/webapp-common-gui/series/plans/rules/map.md) 「기간 줄과 ◀ ▶ 차례」 |
| `map-app-open` | v0.1.0 | 2026-12-14 | 추가 | 핀 · 주소를 누르면 설정한 지도 앱(네이버 · 카카오 · 구글)으로 연다 | `mapApp` 여는 함수와 설정 항목을 둔다 | [「지도」](#/sh-standard/webapp-common-gui/series/plans/rules/map.md) 「지도 앱으로 열기」 |
| `timeline-rows` | v0.1.0 | 2026-12-14 | 추가 | 날짜 줄(가장자리까지 그라디언트) · 항목 줄 · 두 시각 줄 · 사이 메모 줄의 모양, 갈래 둘과 ¼원 두 개로 건너가기, 구간 이름 세로 쓰기, 숙박 줄 옆 짧은 지역명, 지금 줄 강조, 지난 줄 흐리게, 서랍 칸 차례 | 타임라인 줄의 모양과 강조를 맞춘다 | [「타임라인」](#/sh-standard/webapp-common-gui/series/plans/rules/timeline.md) |
| `install-offline` | v0.1.0 | 2026-12-14 | 추가 | 레일 맨 아래 앱 설치 단추, 기기 사본(IndexedDB), 로그아웃 · 계정 바뀜 때 사본 지우기 | 설치 단추와 사본 지우기를 넣는다 | [「설치와 기기 사본」](#/sh-standard/webapp-common-gui/series/plans/rules/install.md) |
| `plans-icons` | v0.1.0 | 2026-12-14 | 추가 | 더한 아이콘 12개(틀에서 늘 쓰는 5개 + 줄 종류 7개) | `icons.svg`에 symbol을 더한다 | [「더한 아이콘」](#/sh-standard/webapp-common-gui/series/plans/rules/icons.md) |

## 앱 쪽 기록

Common GUI와 합쳐 각 앱의 `.agents/rules/common-gui.md` 하나에 둡니다. 형식은 Common GUI [「판 이력」](#/sh-standard/webapp-common-gui/rules/changes.md) 「앱 쪽 기록」이고, 이 계열은 「계열: Plans 계열」 · 「계열 판」 줄과 「계열 항목」 표에 적습니다. 결정은 「적용 / 적용 안 함 / 보류 / 해당 없음」 넷 중 하나입니다.

일정을 보여 주지 않는 앱은 「일정 표시」 층의 항목(`timeline-rows` · `period-stepper` · `home-stack`처럼 타임라인 · 기간 줄 · home 배치에 딸린 것)을 「해당 없음」으로 둡니다.

## 판을 올리는 규칙

Common GUI의 [「판을 올리는 규칙」](#/sh-standard/webapp-common-gui/rules/changes.md)과 같습니다.

| 항목 | 규칙 |
| :--- | :--- |
| 언제 | 규칙의 동작이 바뀔 때. 앱이 무언가를 고쳐야 받을 수 있는 변경이면 판을 올린다 |
| 누가 | 규칙을 고친 AI가 다음 판 번호를 제안하고 사용자가 승인한다. 승인 전에는 판 칸에 「다음 판(미정)」 |
| 번호 | 끝자리를 하나 올린다. 화면 틀이 크게 바뀌면 가운데 자리를 올린다 |
| 묶음 | 같은 날의 변경은 한 판에 묶는다 |
| 바탕 판 | 「지금 판」 표의 「바탕 판」에 그때의 Common GUI 판을 적고, Common 「판 이력」의 계열 표도 고친다 |
| 표준 먼저 | 어느 앱에서 화면을 고쳤든 이 문서와 견본(「화면」 견본)을 먼저 고치고, 다른 앱은 동기화로 받는다. 견본 앱은 두지 않는다 |
| 권한 | 배치 · 틀 · 흐름만 정한다. 아이콘의 뜻 · 색 · 토큰 · 낱말은 Common을 고쳐야 한다([「계열」](#/sh-standard/webapp-common-gui/rules/series.md)) |