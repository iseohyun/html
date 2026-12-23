---
title: "SH BYOS 표준 · 판 이력"
status: "설계문서"
category: "SH BYOS 표준"
---
> 판: v0.1.0 · SH BYOS 표준의 판별 변경 이력입니다.
> 다루는 것: 지금 판, 바뀐 항목, 앱 적용 기준

# 판 이력

## 지금 판

| 항목 | 값 |
| :--- | :--- |
| 판 | v0.1.0 |
| 날짜 | 2026-12-22 |
| 대응 스펙 | `sh-byos/1.0` |

## 바뀐 항목

| 항목 ID | 판 | 날짜 | 종류 | 무엇이 | 앱에 할 일 | 규칙 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `byos-app-settings-sync` | 다음 판(미정) | 2026-12-23 | 추가 | **앱별 사이트 설정 · 개인 프리셋(즐겨찾기 숙소 등) BYOS 클라우드 동기화 표준 (`iseohyun-data/settings/{appId}.settings.json`)**. 각 앱의 사용자 설정과 즐겨찾기 숙소 같은 개인 프리셋을 `sh-byos/1.0` `kind: "settings"` 봉투로 저장하며, `meta.rev` · `meta.updatedAt`뿐 아니라 항목별 수정 시각(`settingsUpdatedAt` · `favoriteStaysUpdatedAt`)을 함께 기록해 다중 기기 간 최신 시각 기준으로 스마트 병합·동기화한다 | 앱 설정 및 즐겨찾기 프리셋 변경 시 항목별 `updatedAt`과 `dirty`를 기록해 `iseohyun-data/settings/{appId}.settings.json`으로 양방향 동기화하고, 원격 최신본 수신 시 앱 UI에 즉시 반영한다 | [「저장소와 폴더」](#/sh-standard/byos/rules/storage.md) 「앱별 사이트 설정 · 개인 프리셋 동기화」 |
| `byos-plan-details-and-alternatives` | 다음 판(미정) | 2026-12-23 | 추가 | `plan.v1.schema.json`의 `entries[]`에 식당·장소 확장 상세 JSON **`details`**(`menuName` · `menuDesc` · `visitDate` · `meal` · `recommended` · `shopName` · `address` · `hours` · `closedDays` · `phone` 및 자유 확장 키)와 대안 시나리오 후보지 배열 **`alternatives`**(Plan B, C, D…)를 추가 | Plans 계열 앱은 `entries[].details`와 `entries[].alternatives`를 유실 없이 직렬화/역직렬화하고, 상세 서랍 및 시나리오 검토 UI에 연결한다 | `schemas/plan.v1.schema.json`, [「일정 타임라인」](#/sh-standard/webapp-common-gui/rules/timeline.md) |
| `byos-event-sync-and-list-refresh` | 다음 판(미정) | 2026-12-23 | 추가 | **이벤트 기반 저장 동기화 · 토큰 만료 안내 · 목록 새로고침(`i-refresh`) 1클릭 재인증/동기화 표준**. 주기적 백그라운드 폴링 없이 ① 로그인 직후 · ② 저장 시 · ③ 목록 헤더 새로고침 아이콘 클릭 시에만 동기화한다. OAuth 토큰은 `localStorage`에 `uid`·만료 시각과 함께 저장해 같은 출처 탭 간 공유하고, 저장 시 토큰이 만료·미연결이면 로컬 `IndexedDB`(`dirty: true`) 보존 후 `need-auth` 상태·토스트·배지(`--alert`/`--accent`)로 안내하며, 목록 새로고침 아이콘 1클릭으로 재인증과 양방향 동기화를 한 번에 실행한다. 로컬에 없는 문서 URL 진입 시 동기화 대기 및 「Drive에서 새로고침」 복구 버튼을 제공한다 | 클라우드 OAuth 토큰을 `uid` 포함 `localStorage`로 관리하고, 저장 시 토큰 만료 감지·토스트 안내와 사이드바 목록 헤더 `i-refresh` 버튼(상태 배지 · 1클릭 재인증+동기화) 및 누락 문서 URL 복구 안내를 구현한다 | [「저장소와 폴더」](#/sh-standard/byos/rules/storage.md) 「이벤트 기반 동기화 · 토큰 만료 안내 · 목록 새로고침」 |
| `byos-providers-google-ms-gh` | 다음 판(미정) | 2026-12-22 | 추가 | **BYOS 공식 클라우드 저장소 3대 제공자(Google Drive · Microsoft OneDrive · GitHub Gist/Repo) 확정 및 `#s/gh/` 실시간 공유 규격 추가**. 1) 공식 클라우드 제공자를 **Google (`drive.file`) · Microsoft (`Files.ReadWrite.AppFolder`) · GitHub (`gist` · `repo`)** 3종으로 확정(Meta · 카카오 · 네이버 등 자체 파일 스토리지가 없는 제공자는 신원 확인 + 로컬 `IndexedDB`). 2) `#s/gh/{gistId}` 및 `#s/gh/{owner}/{repo}/{branch}/{path}` 실시간 공유 링크와 `envelope.v1` `shares[].provider: "github"` 추가. 3) `client/byos.js`에 `gh` 로더와 `createGitHubGistAdapter` 구현 | BYOS 앱은 `client/byos.js` 최신본을 받아 `#s/gd/` · `#s/od/` · `#s/gh/` · `#s/url/` · `#s/z/` 링크를 모두 해석하고, 로그인 · BYOS 연결 시 Google · Microsoft · GitHub 3대 제공자를 지원한다 | [「개요」](#/sh-standard/byos/rules/overview.md), [「저장소와 폴더」](#/sh-standard/byos/rules/storage.md), [「공유와 권한」](#/sh-standard/byos/rules/sharing.md), [「로그인」](#/sh-standard/webapp-common-gui/rules/login.md) |
| `byos-quiz-ext-uuid` | 다음 판(미정) | 2026-12-22 | 추가 | `envelope.v1`에 불변 추적용 `meta.uuid` · `meta.originUuid` 추가, `quiz-deck.v1`에 QuizQuiz 전 계열 공용 확장(`defaults`, `domains`+`grid`, `quizTypes`, `dedupeKey`, `reading`, `speech`, `media`, `fields`) 반영, `quiz-progress.v1`에 RT 기반 간격 반복 필드(`stage`, `recentLatencies`, `outCnt` 등) 및 `deckUuid` 반영, 서버 기본 정보 경유 공유 참조 `#s/q/{uuid}` 추가 | QuizQuiz 계열 앱은 커스텀 문제집 생성 시 불변 `meta.uuid`를 부여하고, 확장 스키마와 `#s/q/{uuid}` · `#s/gd/` · `#s/od/` · `#s/url/` · `#s/z/` 공유 링크를 지원한다 | [「공유와 권한」](#/sh-standard/byos/rules/sharing.md), `schemas/quiz-deck.v1.schema.json`, `schemas/quiz-progress.v1.schema.json` |
| `byos-link-sync` | 다음 판(미정) | 2026-12-22 | 추가 | 공유 방식 안내(단순 파일/압축 링크는 추후 변경 미반영 vs 클라우드 링크는 변경 반영) 및 **링크 연동 문서 업데이트 감지 · 상태 아이콘 표준**. 실시간 링크(`#s/gd/` · `#s/od/` · `#s/url/`)에서 받아 사용하는 문서는 `meta.importedFrom.rev`와 원본 `rev`를 비교해 연동(`i-link`) · 업데이트 있음 · 링크 끊김(`i-unlink`) 상태를 사용자에게 피드백(비로그인 로컬 `IndexedDB` 포함) | 공유 UI에 파일 vs 링크 업데이트 안내를 표시하고, `importedFrom.ref`가 있는 문서의 최신 `rev` 확인 및 `i-link`/`i-unlink` 아이콘·업데이트 반영 UI를 제공한다 | [「공유와 권한」](#/sh-standard/byos/rules/sharing.md) |
| `byos-core-v1` | v0.1.0 | 2026-12-22 | 추가 | SH BYOS 데이터 표준 초판 제정. 개인 클라우드(Google Drive `drive.file` · OneDrive `AppFolder`)와 로컬(`IndexedDB`) 공통 폴더 규격(`iseohyun-data/`), 공통 봉투(`envelope.v1`), 공유 링크 4종(`#s/gd/` · `#s/od/` · `#s/url/` · `#s/z/`), `private`(2-파일 사본) vs `public`(원본 공유) 모드, LLM 편집 규칙(Auto-Hydration · `assets/` 분리 · `rev` 충돌 감지) | BYOS를 채택하는 앱은 `client/byos.js`와 해당 계열 스키마(`plan.v1`, `quiz-deck.v1`, `quiz-progress.v1`)를 받아 저장 · 공유 · JSON 입출력을 맞춘다 | [「개요」](#/sh-standard/byos/rules/overview.md), [「저장소와 폴더」](#/sh-standard/byos/rules/storage.md), [「공유와 권한」](#/sh-standard/byos/rules/sharing.md), [「LLM 편집 규칙」](#/sh-standard/byos/rules/llm-editing.md) |
| `byos-plan-v1` | v0.1.0 | 2026-12-22 | 추가 | Plans 계열 `plan.v1.schema.json` 제정. `plans`의 `Plan` · `PlanEntry` · `Stay` · `Transport` · `ActualTrack`을 수용하되 숙박 민감 필드를 `public`/`private`로 분리하고 바이너리를 `*Asset` 경로로 외부화 | Plans 계열 앱과 지도 예시는 `plan.v1` JSON 내보내기 · 가져오기 및 공유 링크 열기를 지원한다 | `schemas/plan.v1.schema.json` |
| `byos-quiz-v1` | v0.1.0 | 2026-12-22 | 추가 | QuizQuiz 계열 `quiz-deck.v1.schema.json`(공유 문제집) 및 `quiz-progress.v1.schema.json`(비공개 개인 학습 기록) 제정 | QuizQuiz 계열 앱은 문제집과 개인 학습 기록을 분리 저장하고 `#s/gd/` · `#s/url/` · `#s/z/`로 문제집을 공유·복제한다 | `schemas/quiz-deck.v1.schema.json`, `schemas/quiz-progress.v1.schema.json` |
