---
title: "WebApp Common GUI · 설치"
status: "설계문서"
category: "WebApp Common GUI"
---
> 판: v0.6.2 · 홈페이지에는 이 문서의 견본이 없습니다.
> 다루는 것: 웹앱의 홈 화면 설치(PWA)에 관한 화면·표시 규칙. 매니페스트 작성·아이콘 제작·서비스 워커·배포 확인은 [서비스 개시 가이드 6장](#/sh-standard/service-launch/ch6.md)을 따릅니다.

# 설치

모든 웹앱은 브라우저의 「설치」로 홈 화면에 올려 독립 창(`standalone`)으로 열 수 있게 합니다.

## 화면·표시 규칙

| 항목 | 규칙 |
| :--- | :--- |
| 기본 포함 | 매니페스트(`manifest.webmanifest`)와 아이콘 3종은 모든 웹앱에 기본으로 넣습니다. 오프라인 실행은 선택으로 남깁니다. |
| 앱 안의 설치 단추 | 두지 않습니다. 브라우저 메뉴의 「설치」에 맡깁니다. |
| 이름 | `name`은 문서의 `<title>`과 맞추고, `short_name`은 아이콘 아래에서 잘리지 않게 12자 안쪽으로 잡습니다. |
| 색 | `background_color`는 앱 본문 배경색, `theme_color`는 헤더 바탕색(밝은 테마 값)으로 둡니다. 앱이 뜬 뒤의 색은 아래 「폰 시스템 막대」를 따릅니다. |
| 화면 방향 | 고정하지 않습니다. 세로로만 쓰는 앱일 때만 `portrait`를 씁니다. |
| 새 판 알림 | 설치한 앱은 새로 고침 단추가 없고 닫았다 열어도 이전 화면을 이어 씁니다. [「화면」 규칙](#/sh-standard/webapp-common-gui/rules/screen.md)의 「새 판 알림」 띠를 반드시 함께 둡니다. |
| 범위 밖 이동 | 앱 안의 모든 화면은 매니페스트 `scope` 안의 주소에 두어 독립 창 위쪽에 주소 띠가 나타나지 않게 합니다. |

## 폰 시스템 막대

폰 화면 맨 위(시계 · 배터리)와 맨 아래(홈 · 뒤로) 막대가 앱 본문과 끊겨 보이지 않게 합니다. **할 수 있으면 투명하게, 못 하면 본문과 이어지는 색으로** 둡니다.

| 자리 | 규칙 |
| :--- | :--- |
| 위 막대 · iPhone 홈 화면 앱 | 투명. `apple-mobile-web-app-capable`과 `apple-mobile-web-app-status-bar-style: black-translucent`를 넣어 헤더가 막대 밑까지 깔리게 한다. 헤더는 `env(safe-area-inset-top)`만큼 높이와 위 여백을 늘려 단추가 시계에 가리지 않게 한다 |
| 위 막대 · Android | 투명으로 할 수 없으므로 헤더 바탕과 같은 색. `theme-color`를 처음에는 `media`로 밝게 · 어둡게 두 값을 두고, 앱이 뜨면 지금 테마의 헤더 바탕색 하나로 바꾼다. 테마를 바꿀 때와, 테마가 「시스템」일 때 기기의 밝게 · 어둡게가 바뀔 때 다시 맞춘다 |
| 아래 막대 | 본문 바탕이 그 밑까지 이어지게. `viewport-fit=cover`를 넣고, 맨 아래 내용(본문 · 아래 서랍 · 오른쪽 서랍)에 `env(safe-area-inset-bottom)` 여백을 둔다. Android의 아래 막대 색은 웹 앱이 정할 수 없어 기기에 따라 바탕색(`background_color`)이나 시스템 색을 따른다 |
| 오른쪽 · 왼쪽 서랍 | 화면 끝까지 덮는 서랍은 위 · 아래 safe-area만큼 안쪽 여백을 두고, 바탕색으로 그 자리를 채운다 |
| 브라우저 탭 | 위 규칙은 탭에서 열어도 해가 없다(safe-area 값이 0이고, `theme-color`는 주소 띠 색이 된다) |

## 앱 아이콘

| 항목 | 규칙 |
| :--- | :--- |
| 원본 | `favicon.svg` 하나(모서리 둥근 사각형 바탕 + 흰 그림 하나). 브라우저 탭에도 이 SVG를 쓴다 |
| 뽑는 크기 | `icon-192.png` · `icon-512.png`(둥근 바탕), `icon-maskable-512.png`(바탕을 가장자리까지 채우고 그림은 가운데 지름 80% 원 안), `apple-touch-icon.png` 180px(가장자리까지 채움. iOS가 모서리를 깎는다) |
| 매니페스트 | 192 · 512는 `purpose` 없이, maskable은 `"purpose": "maskable"`로 따로 적는다 |

## 인프라·배포 규칙 (연결)

- **매니페스트 작성 · 아이콘 3종(`favicon.svg` 원본) · 한 도메인 다중 앱(`scope: ./`) · iPhone · 빌드/배포 확인**: [서비스 개시 가이드 6장 (앱 · PWA)](#/sh-standard/service-launch/ch6.md)
- **오프라인 지원과 서비스 워커 캐시**: [「구조」 규칙](#/sh-standard/webapp-common-gui/rules/architecture.md) 「폴더와 빌드」 및 [서비스 개시 가이드 6장](#/sh-standard/service-launch/ch6.md)
- **iPhone 푸시 알림 연동**: 홈 화면 설치가 먼저 필요합니다. [「푸시 알림」 규칙](#/sh-standard/webapp-common-gui/rules/push.md)

> 참조: CharQuiz와 NameQuiz는 매니페스트가 없어 휴대폰에서 「설치」가 막혀 있었고, 매니페스트와 아이콘을 넣어 풀었습니다. 두 앱은 같은 도메인의 서로 다른 하위 폴더에 있습니다.
