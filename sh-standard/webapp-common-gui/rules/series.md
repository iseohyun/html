---
title: "WebApp Common GUI · 계열"
status: "설계문서"
category: "WebApp Common GUI"
---
> 판: v0.7.0 · 홈페이지에는 이 문서의 견본이 없습니다.
> 다루는 것: Common GUI와 계열(series)의 층, 계열이 바꿀 수 있는 것과 없는 것, 계열 폴더의 모양, 지금 있는 계열, 규칙을 고치는 흐름

# 계열

표준은 **Common GUI 하나**와 그 위의 **계열(series) 덧판**으로 이루어집니다. 앱은 Common GUI를 따르고, 같은 갈래의 앱끼리 같이 쓰는 배치 · 틀 · 흐름이 있으면 계열 하나를 더 따릅니다.

| 층 | 무엇 | 어디 |
| :--- | :--- | :--- |
| Common GUI | 모든 웹앱이 같이 쓰는 화면 · 토큰 · 아이콘 · 동작 | `sh-standard/webapp-common-gui/rules/` |
| 계열 | 같은 갈래의 앱이 더 같이 쓰는 배치 · 틀 · 흐름 | `sh-standard/webapp-common-gui/series/<계열>/` |
| 앱 | 앱 쪽 기록일 뿐 표준의 층이 아님 | 각 앱의 `.agents/rules/common-gui.md` |

- Common GUI는 미리 나누지 않습니다. 「모바일」은 층이 아니라 화면 축이고([「화면」](#/sh-standard/webapp-common-gui/rules/screen.md) 「세 칸 축」), 모든 앱이 세 칸을 다 다룹니다.
- 견본 앱은 두지 않습니다. 기준은 표준 문서 · 표준 견본 페이지 · 공유 파일입니다.

## 계열이 바꿀 수 있는 것

| 바꿀 수 있음 | 바꿀 수 없음 |
| :--- | :--- |
| 배치(무엇을 어디에, 어떤 차례로) | 아이콘의 뜻(로그인 = 사람, 설정 = 톱니처럼 역할에 맞춘 아이콘) |
| 틀(헤더 탭을 둘지, 레일 · 패널의 기본 위치 — 사용자가 설정에서 바꿀 수 있음) | 색 · 토큰 · 테마 |
| 흐름(처음 들어올 때, 읽기 · 편집 모드, 서랍) | 낱말(같은 기능은 같은 이름) |
| 계열에만 있는 화면과 아이콘을 더하기 | Common의 규칙을 지우거나 뜻을 바꾸기 |

- 계열과 Common의 배치 · 틀 · 흐름이 부딪히면 계열이 이깁니다. 그 밖의 것이 부딪히면 Common이 이깁니다.
- 어느 쪽인지 애매하면 그때 사용자에게 물어 정하고, 정한 것을 이 표에 더합니다.

## 계열 폴더의 모양

계열마다 같은 모양입니다.

```text
webapp-common-gui/series/<계열>/
├─ rules/
│  ├─ overview.md     개요: 누가 따르나, Common과 다른 점, 문서 지도, 앱마다 바꾸는 곳
│  ├─ changes.md      판 이력: 지금 판 · 바탕 판(그때의 Common 판) · 바뀐 항목 · 판을 올리는 규칙
│  └─ …               계열 규칙 문서
└─ (견본 페이지 · 계열 전용 css · icons.svg)
```

- 계열 판은 Common 판과 따로 셉니다. 「지금 판」 표에 그때의 Common 판을 「바탕 판」으로 적습니다.
- 앱 쪽 기록은 Common과 합쳐 한 파일입니다([「판 이력」](#/sh-standard/webapp-common-gui/rules/changes.md) 「앱 쪽 기록」).

## 지금 있는 계열

| 계열 | 폴더 | 판 | 따르는 앱 |
| :--- | :--- | :--- | :--- |
| Plans 계열 | [`series/plans/`](#/sh-standard/webapp-common-gui/series/plans/rules/overview.md) | v0.3.0 | plans.iseohyun.com(`plans`), admin.yahotravel(`yahotravel-admin`) |
| QuizQuiz 계열 | [`series/quizquiz/`](#/sh-standard/webapp-common-gui/series/quizquiz/rules/overview.md) | v0.3.0 | CharQuiz · CountryQuiz · NameQuiz · VocaQuiz |

옛 이름: Plans 계열은 Plans Common GUI(v0.1.x) · Mobile Common GUI(v0.2.0), QuizQuiz 계열은 QuizApp Common GUI(v0.2.0)였습니다. 판 번호는 이어 셉니다.

## 규칙을 고치는 흐름

1. 어느 앱에서든 화면을 더 낫게 고쳤으면, 앱보다 **표준에 먼저** 올립니다. 모든 앱에 맞는 것이면 Common에, 그 갈래에만 맞는 것이면 계열에 둡니다.
2. 판 이력에 항목을 적고 다음 판 번호를 제안해 사용자 승인을 받습니다.
3. 각 앱은 동기화(`common-gui-sync`)로 Common과 계열의 새 항목을 함께 받습니다.
