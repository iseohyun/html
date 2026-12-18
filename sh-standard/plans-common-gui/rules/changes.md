---
title: "Plans Common GUI · 판 이력"
status: "설계문서"
category: "Plans Common GUI"
---
> 판: v0.1.3 · 홈페이지에는 이 문서의 견본이 없습니다.
> 다루는 것: 판마다 바뀐 항목, 앱 쪽 기록, 판을 올리는 규칙

# 판 이력

Plans Common GUI가 바뀔 때마다 바뀐 항목을 한 줄씩 적고 항목 ID를 붙입니다. 받아 가는 방법은 WebApp Common GUI의 [「판 이력」](#/sh-standard/webapp-common-gui/rules/changes.md)과 같습니다. 앱은 자기가 어느 판까지 확인했는지 기록해 두고, 그보다 새 판의 항목만 하나씩 골라 받습니다.

이 묶음은 WebApp Common GUI의 덧판이므로, 이 묶음을 따르는 앱은 **두 판 이력을 모두** 확인합니다. 두 묶음의 규칙이 부딪히는 항목은 이 묶음을 따릅니다.

## 지금 판

| 항목 | 값 |
| :--- | :--- |
| 판 | v0.1.3 |
| 날짜 | 2026-12-19 |
| 바탕 판 | WebApp Common GUI v0.6.5 |

## 바뀐 항목

새 판이 위에 옵니다. 「앱에 할 일」은 이 항목을 받기로 했을 때 앱에서 하는 일입니다.

| 항목 ID | 판 | 날짜 | 종류 | 무엇이 | 앱에 할 일 | 규칙 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `theme-icons` | v0.1.3 | 2026-12-19 | 바꿈 | 테마 디스크를 WebApp 테마 아이콘(공유 파일 `theme-icon.css`: 밝은 테마는 흰 테두리, 어두운 테마는 어두운 테두리에 테마색 알맹이)으로. 크기는 이 묶음대로 지름 40px · 여섯 개씩 두 줄, 넓은 화면은 아이콘 아래에 이름, 좁은 화면(960px 이하)은 아이콘만. 바꾼 테마는 판에 글을 남기지 않고 헤더의 토스트로만 알림(「테마: 퍼플」). 현재 화면 설정 판의 사용자 테마 안내 한 줄도 토스트로(「테마: 사용자 · 세 색은 설정 페이지에서 고칩니다」). 공유 서랍의 「주소 복사」 결과도 같은 토스트. 바탕: WebApp `theme-icon` · `toast` | WebApp의 두 항목을 먼저 받는다. 테마 디스크를 `theme-choice` 단추 안의 `theme-icon` · `theme-name`으로 바꾸고 `--theme-icon-size`를 40px로 둔다. 판의 사용자 테마 안내 줄을 지우고 토스트로 띄운다. 주소 복사 알림도 헤더의 토스트로 옮긴다 | [「설정」](#/sh-standard/plans-common-gui/rules/settings.md) 「현재 화면 설정」 「그리는 규칙」, [「서랍」](#/sh-standard/plans-common-gui/rules/sheets.md) 「공유 서랍」 |
| `map-lock` | v0.1.2 | 2026-12-19 | 바꿈 | 지도 리모컨의 손바닥을 지도 고정(자물쇠 `i-lock` · `i-unlock`, 고정이면 눌린 모양)으로. 터치 기기는 고정, 마우스면 풀린 채 시작. 고정된 지도를 옆으로 밀거나 끌면 지도 안 알림 「지도 움직이기를 켤까요?」 + 「켜기」, 확대 · 축소 손짓은 저절로 풀고 열린 자물쇠와 함께 알림. 확대 · 축소 단추(+ · −)는 PC에서도 없앰. 전체 보기는 지도가 옮겨졌을 때만 | 손바닥 단추를 자물쇠로 바꾸고 기기별 처음 상태 · 묻는 알림 · 저절로 풀기를 넣는다. +/− 단추(지도 라이브러리의 기본 확대 단추 포함)를 떼고, 전체 보기는 처음 보기에서 벗어났을 때만 보인다. `icons.svg`에서 `i-hand` · `i-minus`를 빼고 `i-lock` · `i-unlock`을 넣는다 | [「지도」](#/sh-standard/plans-common-gui/rules/map.md) 「리모컨과 지도 고정」 |
| `sea-setting` | v0.1.1 | 2026-12-19 | 추가 | 설정 페이지의 「지도 바다」(테마 바로 아래): 하늘(기본) · 파랑 · 청록 · 회색 · 직접(밝은 · 어두운 테마 두 색). 동그라미 32px, 아래에 미리 보기 그림. 기억은 `sea` · `customSea` | 행정경계 지도가 있는 앱만. WebApp `map-sea` · `sea-pick`을 받고 설정 페이지에 칸을 더한다 | [「설정」](#/sh-standard/plans-common-gui/rules/settings.md) 「공통 항목」 「그리는 규칙」 |
| `theme-discs-2` | v0.1.1 | 2026-12-18 | 바꿈 | 테마 디스크 열두 개를 여섯 개씩 두 줄로(첫 줄 시스템 · 밝게 · 어둡게 · 스톤 · 네이비 · 고대비, 둘째 줄 브라운 · 골드 · 퍼플 · 아이보리 · 핑크 · 사용자). 고대비 · 색 테마 · 사용자는 바탕에 강조색 점을 찍은 디스크. 사용자 테마의 세 색은 설정 페이지의 테마 바로 아래에서 고치고, 현재 화면 설정 판에는 그 안내 한 줄. 바탕: WebApp `theme-set-2` · `custom-theme` | WebApp의 두 항목을 먼저 받고, 디스크 판을 6칸 격자로 바꾸고 디스크 일곱 개를 더한다. 설정에 `customTheme`을 더하고 설정 페이지에 세 색 편집을 둔다 | [「설정」](#/sh-standard/plans-common-gui/rules/settings.md) 「현재 화면 설정」 「공통 항목」 「그리는 규칙」 |
| `no-header-tabs` | v0.1.0 | 2026-12-14 | 추가 | 헤더 탭을 두지 않음. home은 지도 · 목록 · 히스토리 한 화면(960px 아래 세로로 쌓음), 항목 화면은 타임라인 → 지도 | 헤더 탭을 없애고 화면을 레일 · 패널 · 주소로 오가게 한다. 예전 탭 주소는 새 주소로 보낸다 | [「화면 틀」](#/sh-standard/plans-common-gui/rules/frame.md) 「home」 |
| `right-sidebar` | v0.1.0 | 2026-12-14 | 추가 | 레일 + 패널을 오른쪽에, 헤더 메뉴 아이콘은 오른쪽 끝. 패널 머리에 + | 사이드바 · 서랍을 오른쪽으로 옮긴다 | [「화면 틀」](#/sh-standard/plans-common-gui/rules/frame.md) 「오른쪽 사이드바」 |
| `header-order` | v0.1.0 | 2026-12-14 | 추가 | 헤더 오른쪽 차례 고정: (앱 고유) → 연필 → 공유 → 톱니 → 메뉴. 왼쪽 제목은 항목 이름 | 헤더 아이콘 차례를 맞추고, 본문에서 항목 이름을 뺀다 | [「화면 틀」](#/sh-standard/plans-common-gui/rules/frame.md) 「헤더」 |
| `entry-route` | v0.1.0 | 2026-12-14 | 추가 | 주소 없이 들어오면 오늘 진행 중 → 가장 가까운 항목 → home(처음 한 번만). 목록 한 줄(이름 · YY/MM, 최근 먼저) | 첫 화면 고르기와 목록 줄을 맞춘다 | [「화면 틀」](#/sh-standard/plans-common-gui/rules/frame.md) 「주소」 |
| `read-edit-mode` | v0.1.0 | 2026-12-14 | 추가 | 읽기(기본) · 편집(헤더 연필) 모드, 고른 줄의 연필 메뉴, 줄 아래 상자, 지우기 한 번 더 묻기 | 두 모드를 두고, 고치는 단추를 편집 모드로 옮긴다 | [「읽기 · 편집 모드」](#/sh-standard/plans-common-gui/rules/modes.md) |
| `two-settings` | v0.1.0 | 2026-12-14 | 추가 | 현재 화면 설정 판(헤더 톱니, blur · ease 0.25s, 헤더는 흐리게 하지 않음)과 설정 페이지(레일). 공통 항목: 테마 · 지도 앱 · 글자 크기 · 글꼴 · 강조색. 이 기기에만 기억 | 설정 창을 둘로 나누고 공통 항목 · 그리는 규칙을 맞춘다 | [「설정」](#/sh-standard/plans-common-gui/rules/settings.md) |
| `bottom-sheet` | v0.1.0 | 2026-12-14 | 추가 | 아래에서 올라오는 서랍: peek(주요 칸까지) · 끌어 올려 자세히 · 내려 닫기, 머리의 연필 | 줄의 자세한 내용을 서랍으로 보인다 | [「서랍」](#/sh-standard/plans-common-gui/rules/sheets.md) 「아래 서랍」 |
| `share-sheet` | v0.1.0 | 2026-12-14 | 추가 | 공유 서랍: 주소 · 주소 복사 · 다른 앱으로 공유 · 공유 범위 안내 | 헤더 공유 아이콘을 공유 서랍으로 바꾼다 | [「서랍」](#/sh-standard/plans-common-gui/rules/sheets.md) 「공유 서랍」 |
| `map-remote` | v0.1.0 | 2026-12-14 | 추가 | 지도 리모컨(오른쪽 위 세로)과 손바닥 잠금. 지도는 처음에 멈춰 있음. 폰(960px 아래)에는 +/− 단추를 기본으로 두지 않음 | 지도 조작을 리모컨으로 모으고 손바닥이 켜졌을 때만 끌기 · 확대를 받는다 | [「지도」](#/sh-standard/plans-common-gui/rules/map.md) 「리모컨과 손바닥 잠금」 |
| `region-map` | v0.1.0 | 2026-12-14 | 추가 | 행정경계 SVG 지도: 들른 곳 옅게, 번호 · 이동선 · 장소 이름, 겹침 피하기, 동선 전체 맞추기 | 행정경계 보기가 있는 앱만 | [「지도」](#/sh-standard/plans-common-gui/rules/map.md) 「행정경계 지도」 |
| `period-stepper` | v0.1.0 | 2026-12-14 | 추가 | 지도 위 기간 줄, ◀ ▶ 차례 고르기, 세모 기둥 글, 타임라인 · 지도 함께 강조 | 지도 위 줄을 넣고 고르기를 타임라인과 잇는다 | [「지도」](#/sh-standard/plans-common-gui/rules/map.md) 「기간 줄과 ◀ ▶ 차례」 |
| `map-app-open` | v0.1.0 | 2026-12-14 | 추가 | 핀 · 주소를 누르면 설정한 지도 앱(네이버 · 카카오 · 구글)으로 연다 | `mapApp` 여는 함수와 설정 항목을 둔다 | [「지도」](#/sh-standard/plans-common-gui/rules/map.md) 「지도 앱으로 열기」 |
| `timeline-rows` | v0.1.0 | 2026-12-14 | 추가 | 날짜 줄(가장자리까지 그라디언트) · 항목 줄 · 두 시각 줄 · 사이 메모 줄의 모양, 갈래 둘과 ¼원 두 개로 건너가기, 구간 이름 세로 쓰기, 숙박 줄 옆 짧은 지역명, 지금 줄 강조, 지난 줄 흐리게, 서랍 칸 차례 | 타임라인 줄의 모양과 강조를 맞춘다 | [「타임라인」](#/sh-standard/plans-common-gui/rules/timeline.md) |
| `install-offline` | v0.1.0 | 2026-12-14 | 추가 | 레일 맨 아래 앱 설치 단추, 기기 사본(IndexedDB), 로그아웃 · 계정 바뀜 때 사본 지우기 | 설치 단추와 사본 지우기를 넣는다 | [「설치와 기기 사본」](#/sh-standard/plans-common-gui/rules/install.md) |
| `plans-icons` | v0.1.0 | 2026-12-14 | 추가 | 더한 아이콘 12개(틀에서 늘 쓰는 5개 + 줄 종류 7개) | `icons.svg`에 symbol을 더한다 | [「더한 아이콘」](#/sh-standard/plans-common-gui/rules/icons.md) |

## 앱 쪽 기록

각 앱의 `.agents/rules/plans-common-gui.md`에 둡니다. 형식은 WebApp Common GUI의 기록(`.agents/rules/common-gui.md`)과 같고, 두 기록은 따로 둡니다.

```markdown
# Plans Common GUI 동기화 기록

- 기준 판(처음 따른 판): v0.1.0 (2026-12-14)
- 확인한 판: v0.1.0 (2026-12-14)
- 원본: 홈페이지 저장소의 `sh-standard/plans-common-gui/` (rules/*.md, icons.svg)

## 이 앱이 Plans Common GUI와 다르게 한 것

| 항목 | 이 앱 | 까닭 |
| :--- | :--- | :--- |

## 항목별 결정

| 항목 ID | 판 | 결정 | 날짜 | 메모 |
| :--- | :--- | :--- | :--- | :--- |
| no-header-tabs | v0.1.0 | 적용 | 2026-12-14 | |
```

결정은 「적용 / 적용 안 함 / 보류 / 해당 없음」 넷 중 하나입니다.

## 판을 올리는 규칙

WebApp Common GUI의 [「판을 올리는 규칙」](#/sh-standard/webapp-common-gui/rules/changes.md)과 같습니다.

| 항목 | 규칙 |
| :--- | :--- |
| 언제 | 규칙의 동작이 바뀔 때. 앱이 무언가를 고쳐야 받을 수 있는 변경이면 판을 올린다 |
| 누가 | 규칙을 고친 AI가 다음 판 번호를 제안하고 사용자가 승인한다. 승인 전에는 판 칸에 「다음 판(미정)」 |
| 번호 | 끝자리를 하나 올린다. 화면 틀이 크게 바뀌면 가운데 자리를 올린다 |
| 묶음 | 같은 날의 변경은 한 판에 묶는다 |
| 바탕 판 | 「지금 판」 표의 「바탕 판」에 그때의 WebApp Common GUI 판을 적는다 |
| 견본 앱 먼저 | 규칙을 바꿀 때는 plans.iseohyun.com을 먼저 고치고, 그 동작을 문서로 옮긴다 |
