---
title: "SH BYOS 표준 · 개요"
status: "설계문서"
category: "SH BYOS 표준"
---
> 판: v0.1.0 · 모든 SH 계열 웹앱(Plans 계열 · QuizQuiz 계열 · iseohyun.com)이 공유하는 개인 저장소 기반 데이터 표준입니다.
> 다루는 것: BYOS 철학(데이터 주권 · Local-First · LLM-First), 공통 봉투와 계열 스키마의 2층 구조, 문서 지도, 판을 올리는 규칙

# BYOS 데이터 표준

**BYOS(Bring Your Own Storage)**는 앱 개발자의 중앙 서버 DB에 사용자 데이터를 가두지 않고, **사용자가 이미 가진 개인 클라우드(Google Drive · OneDrive · GitHub)와 기기(IndexedDB)에 표준 JSON 파일로 저장·공유·편집**하는 데이터 아키텍처 표준입니다.

- **데이터 주권 (Zero-Lock-In)**: 내 일정과 문제집은 내 Google Drive · OneDrive · GitHub(Gist/저장소)에 사람이 읽을 수 있는 JSON 파일로 남습니다. 앱 서비스가 종료되어도 데이터는 그대로 내 소유입니다.
- **링크 = 실시간 DB 공유**: 공유 링크(`#s/gd/{fileId}` · `#s/od/{shareToken}` · `#s/gh/{gistId}` 등)는 내 클라우드의 공유 JSON 파일을 직접 가리킵니다. 원본(또는 공유 사본)을 수정하면 이미 나눠 준 링크를 여는 상대방에게 즉시 최신 내용이 반영됩니다.
- **LLM 네이티브 인터페이스**: 모든 데이터는 자기 서술적 JSON Schema(`$schema`)를 따릅니다. 별도의 복잡한 API나 관리자 화면 없이, 사용자나 LLM(Gemini · Claude · GPT 등)이 JSON 파일을 직접 읽고 고치면 앱이 즉시 반영합니다.
- **서버 비용 0에 수렴**: 인증(OAuth)과 정적 호스팅만으로 동작하며, 앱 간 데이터 이식(`.plan.json`, `.quiz.json`, 공유 URL)이 자유롭습니다.

## 2층 구조: 공통 봉투 + 계열 스키마

[WebApp Common GUI의 계열 구조](#/sh-standard/webapp-common-gui/rules/series.md)와 똑같이, BYOS도 **공통 봉투(Envelope)**와 **계열별 도메인 스키마(`data`)** 2층으로 나눕니다.

| 층 | 담당 범위 | 위치 |
| :--- | :--- | :--- |
| **공통 봉투 (`sh-byos/1.0`)** | 최상위 메타(`$schema` · `spec` · `kind` · `id` · `meta`), 폴더 구조, `index.json`, 클라우드 어댑터, 공유 링크, 자산 분리(`assets/`), 동시성 제어 | `sh-standard/byos/rules/`, `schemas/envelope.v1.schema.json` |
| **Plans 계열 (`kind: "plan"`)** | 여행 · 출장 일정(`entries`), 숙박(`stays` — `public`/`private` 분리), 교통편(`transport`), 실제 동선(`actual`) | `schemas/plan.v1.schema.json` |
| **QuizQuiz 계열 (`kind: "quiz-deck"` · `"quiz-progress"`)** | 공유 가능한 문제집(`items` · 보기 · 정답 · 해설)과 비공개 개인 학습 기록(`stats` · 오답 · 복습 주기) | `schemas/quiz-deck.v1.schema.json`, `schemas/quiz-progress.v1.schema.json` |

새 앱이나 새 계열을 만들 때는 **BYOS 공통 엔진(`client/byos.js`)과 봉투 규격을 그대로 쓰고, `data` 스키마 1개만 추가**합니다.

## 문서 지도

| 문서 | 다루는 것 |
| :--- | :--- |
| [「개요」](#/sh-standard/byos/rules/overview.md) | BYOS 철학, 2층 구조, 문서 지도 (이 문서) |
| [「저장소와 폴더」](#/sh-standard/byos/rules/storage.md) | `iseohyun-data/` 폴더 규격, `index.json` 색인, `StorageAdapter` 인터페이스(Google Drive · OneDrive · GitHub · IndexedDB), `assets/` 자산 분리, 충돌 제어 |
| [「공유와 권한」](#/sh-standard/byos/rules/sharing.md) | 공유 링크 규격(`#s/gd/` · `#s/od/` · `#s/gh/` · `#s/url/` · `#s/z/` · `#s/q/`), `private`(2-파일 사본) vs `public`(원본 공유), CORS 읽기, 내 저장소 복제 |
| [「LLM 편집 규칙」](#/sh-standard/byos/rules/llm-editing.md) | LLM이 JSON을 깨뜨리지 않고 수정하기 위한 규칙(자기 서술 봉투 · Auto-Hydration · Base64 금지 · 안정 ID · 검증) |
| [「판 이력」](#/sh-standard/byos/rules/changes.md) | BYOS 표준 판별 변경 이력 |

## 스키마 · 견본 · 공통 모듈

| 파일 | 역할 |
| :--- | :--- |
| `schemas/envelope.v1.schema.json` | 모든 BYOS JSON 파일의 공통 최상위 봉투 스키마 |
| `schemas/plan.v1.schema.json` | Plans 계열 일정 파일(`*.plan.json`) 스키마 |
| `schemas/quiz-deck.v1.schema.json` | QuizQuiz 계열 문제집 파일(`*.quiz.json`) 스키마 |
| `schemas/quiz-progress.v1.schema.json` | QuizQuiz 계열 개인 학습 기록(`*.progress.json`) 스키마 |
| `examples/geoje-3day.plan.json` | 부울경 3일 여행 + 가상 숙소(`거제시청`) 견본 JSON |
| `examples/jlpt-n2.quiz.json` | QuizQuiz 문제집 견본 JSON |
| `client/byos.js` | 브라우저 공통 헬퍼(봉투 검증 · 공유 사본 필터 · `#s/z/` 압축 · `#s/gd/`·`#s/od/`·`#s/gh/`·`#s/url/` 로더 · 로컬/GitHub Gist 어댑터 · 파일 입출력) |

## WebApp Common GUI와의 연결

- **로그인 ([「로그인」](#/sh-standard/webapp-common-gui/rules/login.md))**: **Google**(Google Drive `drive.file`) · **Microsoft**(OneDrive `Files.ReadWrite.AppFolder`) · **GitHub**(Secret Gist `gist` / 개인 저장소 `repo`) 3대 BYOS 클라우드 연결을 공식 지원합니다. 클라우드 파일 스토리지 API가 없는 제공자(Meta · 카카오 · 네이버 · 비로그인)는 기기 `IndexedDB`를 기본 저장소로 사용합니다.
- **설정 ([「전체 설정」](#/sh-standard/webapp-common-gui/rules/settings.md))**: 연결된 저장소 종류, 동기화 시각, JSON 전체 내보내기/가져오기 항목을 둡니다.
- **공유 ([「화면」](#/sh-standard/webapp-common-gui/rules/screen.md))**: 공유를 지원하는 화면의 공유 패널에서 BYOS 공유 링크 생성·복사·만료 관리를 제공합니다.
