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
| `byos-quiz-ext-uuid` | 다음 판(미정) | 2026-12-22 | 추가 | `envelope.v1`에 불변 추적용 `meta.uuid` · `meta.originUuid` 추가, `quiz-deck.v1`에 QuizQuiz 전 계열 공용 확장(`defaults`, `domains`+`grid`, `quizTypes`, `dedupeKey`, `reading`, `speech`, `media`, `fields`) 반영, `quiz-progress.v1`에 RT 기반 간격 반복 필드(`stage`, `recentLatencies`, `outCnt` 등) 및 `deckUuid` 반영, 서버 기본 정보 경유 공유 참조 `#s/q/{uuid}` 추가 | QuizQuiz 계열 앱은 커스텀 문제집 생성 시 불변 `meta.uuid`를 부여하고, 확장 스키마와 `#s/q/{uuid}` · `#s/gd/` · `#s/od/` · `#s/url/` · `#s/z/` 공유 링크를 지원한다 | [「공유와 권한」](#/sh-standard/byos/rules/sharing.md), `schemas/quiz-deck.v1.schema.json`, `schemas/quiz-progress.v1.schema.json` |
| `byos-link-sync` | 다음 판(미정) | 2026-12-22 | 추가 | 공유 방식 안내(단순 파일/압축 링크는 추후 변경 미반영 vs 클라우드 링크는 변경 반영) 및 **링크 연동 문서 업데이트 감지 · 상태 아이콘 표준**. 실시간 링크(`#s/gd/` · `#s/od/` · `#s/url/`)에서 받아 사용하는 문서는 `meta.importedFrom.rev`와 원본 `rev`를 비교해 연동(`i-link`) · 업데이트 있음 · 링크 끊김(`i-unlink`) 상태를 사용자에게 피드백(비로그인 로컬 `IndexedDB` 포함) | 공유 UI에 파일 vs 링크 업데이트 안내를 표시하고, `importedFrom.ref`가 있는 문서의 최신 `rev` 확인 및 `i-link`/`i-unlink` 아이콘·업데이트 반영 UI를 제공한다 | [「공유와 권한」](#/sh-standard/byos/rules/sharing.md) |
| `byos-core-v1` | v0.1.0 | 2026-12-22 | 추가 | SH BYOS 데이터 표준 초판 제정. 개인 클라우드(Google Drive `drive.file` · OneDrive `AppFolder`)와 로컬(`IndexedDB`) 공통 폴더 규격(`iseohyun-data/`), 공통 봉투(`envelope.v1`), 공유 링크 4종(`#s/gd/` · `#s/od/` · `#s/url/` · `#s/z/`), `private`(2-파일 사본) vs `public`(원본 공유) 모드, LLM 편집 규칙(Auto-Hydration · `assets/` 분리 · `rev` 충돌 감지) | BYOS를 채택하는 앱은 `client/byos.js`와 해당 계열 스키마(`plan.v1`, `quiz-deck.v1`, `quiz-progress.v1`)를 받아 저장 · 공유 · JSON 입출력을 맞춘다 | [「개요」](#/sh-standard/byos/rules/overview.md), [「저장소와 폴더」](#/sh-standard/byos/rules/storage.md), [「공유와 권한」](#/sh-standard/byos/rules/sharing.md), [「LLM 편집 규칙」](#/sh-standard/byos/rules/llm-editing.md) |
| `byos-plan-v1` | v0.1.0 | 2026-12-22 | 추가 | Plans 계열 `plan.v1.schema.json` 제정. `plans`의 `Plan` · `PlanEntry` · `Stay` · `Transport` · `ActualTrack`을 수용하되 숙박 민감 필드를 `public`/`private`로 분리하고 바이너리를 `*Asset` 경로로 외부화 | Plans 계열 앱과 지도 예시는 `plan.v1` JSON 내보내기 · 가져오기 및 공유 링크 열기를 지원한다 | `schemas/plan.v1.schema.json` |
| `byos-quiz-v1` | v0.1.0 | 2026-12-22 | 추가 | QuizQuiz 계열 `quiz-deck.v1.schema.json`(공유 문제집) 및 `quiz-progress.v1.schema.json`(비공개 개인 학습 기록) 제정 | QuizQuiz 계열 앱은 문제집과 개인 학습 기록을 분리 저장하고 `#s/gd/` · `#s/url/` · `#s/z/`로 문제집을 공유·복제한다 | `schemas/quiz-deck.v1.schema.json`, `schemas/quiz-progress.v1.schema.json` |
