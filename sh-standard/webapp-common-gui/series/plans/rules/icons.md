---
title: "Plans 계열 · 더한 아이콘"
status: "설계문서"
category: "Plans 계열"
---
> 판: v0.3.0 · 그림 파일은 [`icons.svg`](/sh-standard/webapp-common-gui/series/plans/icons.svg)입니다.
> 다루는 것: WebApp Common GUI 공통 아이콘에 더한 아이콘과 쓰는 곳

# 더한 아이콘

WebApp Common GUI의 [「공통 아이콘」](#/sh-standard/webapp-common-gui/rules/icons.md)을 그대로 쓰고, Plans 계열에서만 필요한 아래 4개를 더합니다. 모두 Lucide에서 가져온 선형 아이콘이고, 쓰는 법(`<svg class="ico"><use href="icons.svg#i-…"/></svg>`)과 스타일도 같습니다. 앱은 두 파일의 `symbol`을 자기 `icons.svg` 하나에 함께 넣습니다.

*(이전에 이곳에 있던 `i-edit` · `i-lock` · `i-unlock` · `i-pause` · `i-bed` · `i-plane` · `i-train` · `i-bus` 8종은 WebApp Common GUI 공통 [`icons.svg`](/sh-standard/webapp-common-gui/icons.svg)로 승격되어 중복을 정리했습니다.)*

| ID | 그림 | 쓰는 곳 |
| :--- | :--- | :--- |
| `i-plus` | 더하기 | 패널 머리의 새 항목 |
| `i-install` | 내려받기 | 레일 맨 아래의 앱 설치 |
| `i-meal` | 수저 | 끼니가 있는 항목 줄 |
| `i-image` | 그림 | 예약 화면 캡처 · 영수증 사진 |

- `i-plus` · `i-install`은 이 계열의 틀에서 늘 쓰므로 모든 앱이 넣습니다. 나머지는 그 줄 종류가 있는 앱만 넣습니다.
- 역할(편집 · 새 항목 · 지도 고정 · 앱 설치 · 지도 붙이기)과 아이콘의 짝은 공유 파일 [`series/plans/plans-icon-roles.json`](/sh-standard/webapp-common-gui/series/plans/plans-icon-roles.json)에 있습니다. Common의 역할(로그인 = 사람, 설정 = 톱니 …)은 바꾸지 않고 그대로 씁니다([「공통 아이콘」](#/sh-standard/webapp-common-gui/rules/icons.md) 「역할 아이콘」).
- WebApp 공통 아이콘 표에 올릴 후보이기도 합니다. WebApp에 올라가면 이 표에서 빼고 판 이력에 적습니다.
