---
title: "QuizQuiz 계열 · 판 이력"
status: "설계문서"
category: "QuizQuiz 계열"
---
> 판: v0.4.0 · 홈페이지에는 이 문서의 견본이 없습니다.
> 다루는 것: 판마다 바뀐 항목, 판을 올리는 규칙

# 판 이력

QuizQuiz 계열이 바뀔 때마다 바뀐 항목을 한 줄씩 적고 항목 ID를 붙입니다. 받아 가는 방법과 앱 쪽 기록은 Common GUI의 [「판 이력」](#/sh-standard/webapp-common-gui/rules/changes.md)과 같습니다. 앱은 자기가 어느 판까지 확인했는지 기록해 두고, 그보다 새 판의 항목만 하나씩 골라 받습니다.

이 계열은 Common GUI의 덧판이므로, 이 계열을 따르는 앱은 **두 판 이력을 모두** 확인합니다(Common 먼저). 배치 · 틀 · 흐름이 부딪히면 이 계열을 따르고, 그 밖의 것은 Common을 따릅니다([「계열」](#/sh-standard/webapp-common-gui/rules/series.md)).

## 지금 판

| 항목 | 값 |
| :--- | :--- |
| 판 | v0.4.0 |
| 날짜 | 2026-12-24 |
| 바탕 판 | Common GUI v0.8.0 |

## 바뀐 항목

새 판이 위에 옵니다.

| 항목 ID | 판 | 날짜 | 종류 | 무엇이 | 앱에 할 일 | 규칙 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `quiz-auto-manual-update` | v0.4.0 | 2026-12-24 | 추가 | **최신 버전 자동 맞춤(항상 적용) 및 도움말 버전 클릭 수동 맞춤**. 대기 화면에서 새 `CACHE_BUST` 감지 시 자동 새로고침(퀴즈 진행 중이면 종료 후 반영, 1회 무한 리로드 가드), 도움말 하단 `.app-version-box` 클릭 시 수동 확인·즉시 맞추기. 바탕: Common `auto-manual-version-sync` (`cg-update.js`) | `update-checker.js`(또는 Common `cg-update.js`)로 유휴 자동 적용·대기 반영·수동 확인을 넣고, `main.js`의 세션 종료 복귀와 도움말 버전 영역 클릭에 연결한다 | [「설정·순위·학습현황」](#/sh-standard/webapp-common-gui/series/quizquiz/rules/screens.md) 「도움말」 |
| `quiz-byos-parallel` | v0.4.0 | 2026-12-24 | 추가 | BYOS 커스텀 문제집·공유 표준 신설(`byos-core.js`에 `#s/gh/` · `expectedEtag` · Drive/OneDrive/GitHub 어댑터 동기화 완료). 커스텀 문제집과 진도는 BYOS(`IndexedDB`·Drive·OneDrive·GitHub)에서 진행하고, 불변 `meta.uuid`로 서버 기본 정보(`quiz_decks/{uuid}`)와 연결해 서버 등록 후에도 지속 업데이트·추적. 바탕: Common `byos-data-standard` | 커스텀 문제집 관리·공유 UI와 최신 `byos-core.js`/`ShByos` 연동을 추가하고, `QuizQuiz` 저장소 `firestore.rules`에 `quiz_decks`·`byos_decks` 규칙을 더한다 | [「BYOS 문제집과 공유」](#/sh-standard/webapp-common-gui/series/quizquiz/rules/byos.md), [「Firebase 준비」](#/sh-standard/webapp-common-gui/series/quizquiz/rules/firebase.md) |
| `series-quizquiz` | v0.3.0 | 2026-12-21 | 바꿈 | 이름을 QuizApp Common GUI에서 **QuizQuiz 계열**로, 원본 폴더를 `sh-standard/quizapp-common-gui/`에서 `sh-standard/webapp-common-gui/series/quizquiz/`로(Common GUI의 계열). 판은 이어 센다. 앱 쪽 기록은 Common과 합쳐 `.agents/rules/common-gui.md` 하나로. 도움말 맨 아래 판 줄의 이름을 「QuizQuiz 계열」로(값은 그대로 `window.QUIZAPP_GUI_VERSION`). 바탕: Common `series` | Common `series`를 받으면서 함께 한다: `.agents/rules/quizapp-common-gui.md`의 판 · 항목 결정을 `common-gui.md`의 「계열: QuizQuiz 계열」 · 「계열 판」 · 「계열 항목」으로 옮기고 옛 파일을 지운다. 도움말의 「QuizApp Common GUI」 글을 「QuizQuiz 계열」로 바꾸고 `window.QUIZAPP_GUI_VERSION`을 `v0.3.0`으로. 에이전트 안내 · 코드 주석의 이름과 문서 주소를 바꾼다 | [「개요」](#/sh-standard/webapp-common-gui/series/quizquiz/rules/overview.md), [「설정·순위·학습현황」](#/sh-standard/webapp-common-gui/series/quizquiz/rules/screens.md) 「도움말」 |
| `season-stage` | v0.2.0 | 2026-11-19 | 추가 | 요약 카드 뒤의 계절·날씨 무대. 날씨는 IP 위치로 짐작(위치 권한 없음, 1시간 저장), 설정 「날씨 반영」으로 끔 | 무대를 넣고 설정에 스위치를 단다 | [「처음 화면」](#/sh-standard/webapp-common-gui/series/quizquiz/rules/home.md) 「계절·날씨 무대」 |
| `guest-ranking` | v0.2.0 | 2026-11-19 | 바꿈 | 게스트는 학습·기록은 하되 순위에 올리지 않음. 결과 창 아래 안내 줄, 결과 창이 없으면 「순위 안내」 창(학습 모드는 앱을 열 때마다 한 번). 규칙도 본인 `uid`만 순위를 만듦. CharQuiz·NameQuiz 공통 | 순위 등록 앞에 로그인 확인, 안내 줄이나 안내 창, `QuizQuiz` 규칙 고치기 | [「처음 화면」](#/sh-standard/webapp-common-gui/series/quizquiz/rules/home.md) 「게스트와 순위」 |
| `accent-color` | v0.2.0 | 2026-11-19 | 추가 | 설정 「시스템」의 테마색(강조색) 5가지. `--accent` 토큰과 `html[data-accent]`, 밝기 테마와 별개, 시스템 바는 흰색 그대로 | 컴포넌트 CSS의 강조색을 토큰으로 바꾸고, 설정에 견본을 달고, `index.html` 머리에서 기기 값을 먼저 적용한다 | [「설정·순위·학습현황」](#/sh-standard/webapp-common-gui/series/quizquiz/rules/screens.md) 「테마색」 |
| `combo-record` | v0.2.0 | 2026-11-19 | 바꿈 | 학습현황 맨 위 그래프를 「최대 콤보」(주·월·년, 역대 최대)로. 일주일 학습량 그래프를 대신함 | 판을 넘어 이어지는 콤보를 세고 날마다 최대와 역대 최대를 저장, 학습현황 그래프를 바꾼다 | [「설정·순위·학습현황」](#/sh-standard/webapp-common-gui/series/quizquiz/rules/screens.md) 「콤보 기록」 |
| `review-always` | v0.2.0 | 2026-11-19 | 바꿈 | 꺼 둔 같은 묶음 범위의 복습 항목도 학습에 함께 냄(새 항목은 켠 범위에서만), 넘치면 복습 먼저. 복습 배지도 묶음 전체 | 풀 만들기와 복습 배지 세기를 고친다 | [「문제 화면」](#/sh-standard/webapp-common-gui/series/quizquiz/rules/quiz.md) 「복습은 항상 포함」 |
| `notify-throttle` | v0.2.0 | 2026-11-19 | 추가 | 같은 기기(토큰)에는 1분에 복습 알림 하나 | `QuizQuiz`의 발송 함수만 고친다. 앱은 할 일 없음 | [「Firebase 준비」](#/sh-standard/webapp-common-gui/series/quizquiz/rules/firebase.md) |
| `combo` | v0.2.0 | 2026-11-19 | 추가 | 학습 모드 연속 정답 「N COMBO!」(2연속부터, 5·10·20·30…은 크게) | `combo-fx.js`와 CSS를 넣고 학습 답 처리에서 정답일 때 부른다 | [「문제 화면」](#/sh-standard/webapp-common-gui/series/quizquiz/rules/quiz.md) 「Combo」 |
| `install-sister` | v0.2.0 | 2026-11-19 | 추가 | 알림함 맨 위의 「홈 화면에 앱 설치」 줄, 설정 제목 왼쪽의 설치 단추, 도움말 맨 위의 「QuizQuiz 자매품」 링크(목록은 Firestore `quiz_apps`) | `install-prompt.js`, `sister-apps.js`를 넣고 `CURRENT_APP`을 적는다. 새 앱은 `quiz_apps`에 문서 하나를 더한다(앱 코드는 고치지 않음) | [「알림함」](#/sh-standard/webapp-common-gui/series/quizquiz/rules/inbox.md), [「도움말」](#/sh-standard/webapp-common-gui/series/quizquiz/rules/screens.md) |
| `help-version` | v0.2.0 | 2026-11-19 | 추가 | 도움말을 전체 화면으로, 맨 아래에 앱 판·빌드·QuizApp Common GUI 판 표시 | `index.html`에 `window.QUIZAPP_GUI_VERSION`을 두고 도움말에 세 줄을 단다 | [「설정·순위·학습현황」](#/sh-standard/webapp-common-gui/series/quizquiz/rules/screens.md) 「도움말」 |
| `system-bar-white` | v0.2.0 | 2026-11-19 | 추가 | 상태 바·아래 버튼 줄·시작 화면을 흰색으로 | 매니페스트 두 값과 `theme-color`를 `#ffffff`로 | [「개요」](#/sh-standard/webapp-common-gui/series/quizquiz/rules/overview.md) 「시스템 바 색」 |
| `quiz-base` | v0.1.0 | 2026-11-19 | 추가 | 첫 판. CharQuiz와 NameQuiz의 실제 동작을 바탕으로 처음 화면, 문제 화면, 학습 결과, 설정·순위·학습현황, 힌트, 알림함을 정리 | 새 퀴즈 앱은 이 판을 기준 판으로 삼는다 | [「개요」](#/sh-standard/webapp-common-gui/series/quizquiz/rules/overview.md) |
| `firebase-shared` | v0.1.0 | 2026-11-19 | 추가 | 퀴즈 앱 공용 Firebase 프로젝트 `quizquiz-quiz`. 앱마다 웹 앱(`appId`), 순위·힌트는 앱 이름 접두어 컬렉션, `users/{uid}` 공유, 배포는 `QuizQuiz` 저장소에서만 | 새 앱은 웹 앱을 등록하고 접두어 컬렉션의 규칙·인덱스를 `QuizQuiz`에 더한다 | [「Firebase 준비」](#/sh-standard/webapp-common-gui/series/quizquiz/rules/firebase.md) |
| `legacy-users` | v0.1.0 | 2026-11-19 | 추가 | 이전 프로젝트의 로그인 기록을 `legacy_users/{이메일}`에 모아 첫 로그인 때 이어 받음. 하위 컬렉션은 규칙이 허락하는 것만 옮김 | 프로젝트를 옮기는 앱만 | [「이전 프로젝트에서 옮기기」](#/sh-standard/webapp-common-gui/series/quizquiz/rules/migration.md) |

## 앱 쪽 기록

Common GUI와 합쳐 각 앱의 `.agents/rules/common-gui.md` 하나에 둡니다. 형식은 Common GUI [「판 이력」](#/sh-standard/webapp-common-gui/rules/changes.md) 「앱 쪽 기록」이고, 이 계열은 「계열: QuizQuiz 계열」 · 「계열 판」 줄과 「계열 항목」 표에 적습니다. 그 밖에 앱의 표시 한 줄을 더 둡니다.

```markdown
- 앱의 표시: `index.html`의 `window.QUIZAPP_GUI_VERSION = "v0.3.0"`(도움말 맨 아래에 「QuizQuiz 계열」로 보임)
```

## 판을 올리는 규칙

| 바뀐 것 | 올리는 자리 | 예 |
| :--- | :--- | :--- |
| 규칙의 동작을 바꾸거나 없앰 | 가운데 | v0.1.0 → v0.2.0 |
| 규칙을 더함 | 끝 | v0.1.0 → v0.1.1 |
| 글 다듬기, 자리 옮기기 | 올리지 않음 | — |

- 판은 사용자가 확인하고 정해 준 번호로만 올립니다.
- 판을 올리면 이 문서의 「지금 판」(바탕 판에 그때의 Common 판)과 바뀐 문서 맨 위의 판 표시, Common 「판 이력」의 계열 표를 같이 고칩니다.
- 앱이 새 판을 받아 가면 앱 쪽 기록의 「계열 판」과 `window.QUIZAPP_GUI_VERSION`을 같이 올립니다. 사용자는 도움말 맨 아래에서 앱이 어느 판을 따르는지 봅니다.
- 어느 앱에서 화면을 고쳤든 이 문서에 먼저 올리고, 다른 앱은 동기화로 받습니다. 계열은 배치 · 틀 · 흐름만 정하고, 아이콘의 뜻 · 색 · 토큰 · 낱말은 Common을 고쳐야 합니다([「계열」](#/sh-standard/webapp-common-gui/rules/series.md)).