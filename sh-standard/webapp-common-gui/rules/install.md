---
title: "WebApp Common GUI · 설치"
status: "설계문서"
category: "WebApp Common GUI"
---
> 판: v0.5.7 · 홈페이지에는 이 문서의 견본이 없습니다.
> 다루는 것: 웹앱의 홈 화면 설치(PWA)에 관한 화면·표시 규칙. 매니페스트 작성·아이콘 제작·서비스 워커·배포 확인은 [서비스 개시 가이드 6장](#/sh-standard/service-launch/ch6.md)을 따릅니다.

# 설치

모든 웹앱은 브라우저의 「설치」로 홈 화면에 올려 독립 창(`standalone`)으로 열 수 있게 합니다.

## 화면·표시 규칙

| 항목 | 규칙 |
| :--- | :--- |
| 기본 포함 | 매니페스트(`manifest.webmanifest`)와 아이콘 3종은 모든 웹앱에 기본으로 넣습니다. 오프라인 실행은 선택으로 남깁니다. |
| 앱 안의 설치 단추 | 두지 않습니다. 브라우저 메뉴의 「설치」에 맡깁니다. |
| 이름 | `name`은 문서의 `<title>`과 맞추고, `short_name`은 아이콘 아래에서 잘리지 않게 12자 안쪽으로 잡습니다. |
| 색 | `background_color`는 앱 본문 배경색, `theme_color`는 앱의 대표색으로 둡니다. 테마를 바꿔도 `theme_color`는 따라 바꾸지 않습니다. |
| 화면 방향 | 고정하지 않습니다. 세로로만 쓰는 앱일 때만 `portrait`를 씁니다. |
| 새 판 알림 | 설치한 앱은 새로 고침 단추가 없고 닫았다 열어도 이전 화면을 이어 씁니다. [「화면」 규칙](#/sh-standard/webapp-common-gui/rules/screen.md)의 「새 판 알림」 띠를 반드시 함께 둡니다. |
| 범위 밖 이동 | 앱 안의 모든 화면은 매니페스트 `scope` 안의 주소에 두어 독립 창 위쪽에 주소 띠가 나타나지 않게 합니다. |

## 인프라·배포 규칙 (연결)

- **매니페스트 작성 · 아이콘 3종(`favicon.svg` 원본) · 한 도메인 다중 앱(`scope: ./`) · iPhone · 빌드/배포 확인**: [서비스 개시 가이드 6장 (앱 · PWA)](#/sh-standard/service-launch/ch6.md)
- **오프라인 지원과 서비스 워커 캐시**: [「구조」 규칙](#/sh-standard/webapp-common-gui/rules/architecture.md) 「폴더와 빌드」 및 [서비스 개시 가이드 6장](#/sh-standard/service-launch/ch6.md)
- **iPhone 푸시 알림 연동**: 홈 화면 설치가 먼저 필요합니다. [「푸시 알림」 규칙](#/sh-standard/webapp-common-gui/rules/push.md)

> 참조: CharQuiz와 NameQuiz는 매니페스트가 없어 휴대폰에서 「설치」가 막혀 있었고, 매니페스트와 아이콘을 넣어 풀었습니다. 두 앱은 같은 도메인의 서로 다른 하위 폴더에 있습니다.
