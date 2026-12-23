---
title: "QuizQuiz 계열 · BYOS 문제집과 공유"
status: "설계문서"
category: "QuizQuiz 계열"
---
> 판: 다음 판(미정) · 홈페이지에는 이 문서의 견본이 없습니다.
> 다루는 것: BYOS와 Firebase 서버의 병렬 구조, 문제집 불변 UUID 추적과 지속 업데이트, 클라우드 미연동 사용자의 링크 공유·수신, 서버 기본 정보 컬렉션, 전 계열 공용 JSON 매핑

# BYOS 문제집과 공유

QuizQuiz 계열(CharQuiz · NameQuiz · CountryQuiz · VocaQuiz)은 앱이 기본으로 제공하는 공식 범위와 별개로, **사용자가 직접 만든 문제집(`quiz-deck`)을 [SH BYOS 표준](#/sh-standard/byos/rules/overview.md)에 따라 저장·학습·공유**합니다. 기존 Firebase 서버(`quizquiz-quiz`)를 없애지 않고 **서버와 BYOS를 병렬**로 운용합니다.

## 서버와 BYOS의 병렬 역할 분담

| 계층 | 담당 범위 | 저장 위치 | 비고 |
| :--- | :--- | :--- | :--- |
| **공식 내장 범위** | 앱 기본 문제집(히라가나·산리오·나라·어휘 등), 리더보드, 힌트·따봉, 푸시 알림 | Firebase Firestore (`users/{uid}/progress/...`, `{앱}_*_rankings`, `{앱}_hints`) + `localStorage` | 기존 구조 유지. 필요 시 `quiz-progress.json`으로 BYOS 백업 가능 |
| **커스텀 문제집 본문** | 사용자가 만들거나 공유받은 문제집(`*.quiz.json`), 삽화·음성 자산(`assets/`) | **BYOS** (로컬 `IndexedDB` ↔ Google Drive · OneDrive · GitHub) | LLM 직접 편집, 오프라인 우선, 파일 내보내기/가져오기 |
| **커스텀 문제집 진도** | 커스텀 문제집의 반응속도(RT) 기반 간격 반복 진도(`*.progress.json`, `visibility: "private"`) | **BYOS** (로컬 `IndexedDB` ↔ Google Drive · OneDrive · GitHub) | 서버 공식 순위에는 올리지 않음 |
| **서버 기본 정보 (색인·추적)** | 공유·등록된 문제집의 불변 UUID 기준 기본 정보(제목, 작성자, 앱, 문항 수, 판 번호 `rev`, 공유 참조 `shareRef` 등) | Firebase Firestore `quiz_decks/{uuid}`, `users/{uid}/byos_decks/{uuid}` | 기기 간 자동 발견, 짧은 링크 `#s/q/{uuid}`, 업데이트 추적 |

## 불변 UUID 추적과 지속 업데이트

커스텀 문제집은 처음 로컬에서 만들어질 때부터 **불변의 UUID(`meta.uuid`, UUID v4)**를 부여받습니다.

1. **생성 시 발급**: `ShByos.createEnvelope({ kind: "quiz-deck", ... })`는 `meta.uuid`를 자동 생성합니다. 제목이나 파일명(`id`)이 바뀌어도 `meta.uuid`는 바꾸지 않습니다.
2. **서버 등록 후 추적(Trace)**: 로컬·BYOS에서만 쓰던 문제집을 나중에 서버에 공유·등록하면 Firestore 문서 ID로 `meta.uuid`를 그대로 사용합니다(`quiz_decks/{uuid}`). 진도 파일(`quiz-progress`)도 `data.deckUuid`로 연결하므로 문제집이 로컬 → 클라우드 → 서버로 이동해도 학습 진도가 끊어지지 않습니다.
3. **파생(Fork) 계보**: 남의 문제집을 복사해 독립 수정할 때는 새 `meta.uuid`를 발급하되 `meta.originUuid`에 원본 UUID를 기록합니다.
4. **지속 업데이트**: 서버에 올라간 뒤에도 작성자가 문제집을 수정할 때마다 `meta.rev`를 `+1` 올리고, 서버 `quiz_decks/{uuid}`의 `rev`, `updatedAt`, `title`, `itemCount`(클라우드 미연동 스냅샷 방식이면 `payload` 포함)를 갱신합니다.
5. **구독자 반영**: 해당 문제집을 링크로 받아 둔 사용자는 `meta.importedFrom.rev`와 원격 `rev`를 비교해 `linked` / `update-available` / `broken` 상태를 표시하고 「업데이트 반영」으로 최신 문항을 받아옵니다([「공유와 권한」](#/sh-standard/byos/rules/sharing.md)). 기존 문항의 `item.id`가 유지되므로 업데이트 후에도 학습 진도가 보존됩니다.

## 클라우드 미연동 사용자의 링크 수신 · 공유

Google Drive · OneDrive · GitHub를 연결하지 않은 사용자(비로그인, Meta, 카카오, 네이버 등)도 **링크를 받아 학습하고, 내가 만든 문제집을 링크로 공유**할 수 있습니다.

### 받는 쪽 (Viewer — 모든 사용자)
- `#s/q/{uuid}`, `#s/gd/{fileId}`, `#s/od/{shareToken}`, `#s/gh/{gistId}`, `#s/url/{httpsUrl}`, `#s/z/{deflate}` 6가지 링크를 모두 해석합니다.
- 클라우드 미연동 사용자도 링크를 열면 **기기 `IndexedDB`(`sh-byos-v1`)에 자동 저장**하고 `meta.importedFrom`에 업링크 주소·`uuid`·`rev`를 기록해 이후 업데이트를 계속 받을 수 있습니다.

### 보내는 쪽 (Creator)

| 작성자 환경 | 권장 공유 방식 | 발급 링크 | 사후 수정 반영 |
| :--- | :--- | :--- | :---: |
| **Google Drive · OneDrive · GitHub 연동** | 클라우드 파일 공개(`anyoneWithLink` / Secret Gist) + 서버 기본 정보 `quiz_decks/{uuid}`에 `shareRef` 등록 | `#s/q/{uuid}` (또는 `#s/gd/{fileId}` · `#s/od/{shareToken}` · `#s/gh/{gistId}`) | **O (실시간)** |
| **클라우드 미연동 (로그인)** | 서버 기본 정보 `quiz_decks/{uuid}`에 압축 스냅샷(`shareType: "server"`, `payload`) 함께 게시 | `#s/q/{uuid}` | **O (작성자 재게시 시)** |
| **비로그인 / 오프라인** | URL 자체 압축 스냅샷 또는 파일 복사(`.quiz.json`) | `#s/z/{deflate}` 또는 파일 | X (스냅샷) |

- 서버에 직접 `payload`를 싣는 `shareType: "server"` 방식은 Base64 바이너리를 금지하며 문서 크기를 제한(예: 200KB 이하)해 Firestore 비용을 보호합니다. 이미지·오디오 자산이 큰 문제집은 클라우드 연동(`gd`/`od`/`url`)을 안내합니다.

## 서버 기본 정보 스키마 (Firestore)

### 1. `quiz_decks/{uuid}` (공개·공유 문제집 기본 정보)

| 필드 | 형식 | 설명 |
| :--- | :--- | :--- |
| `uuid` | string (UUID v4) | 문서 ID와 동일. 문제집 불변 식별자 |
| `deckId` | string | 문제집 슬러그(`doc.id`) |
| `app` | string | 대상 앱 (`charquiz`, `namequiz`, `countryquiz`, `vocaquiz`, `generic`) |
| `title` | string | 문제집 제목 (1~200자) |
| `description` | string | 짧은 설명 (최대 1000자) |
| `ownerUid` | string | 작성자 Firebase UID |
| `ownerName` | string | 작성자 표시 이름 (최대 30자) |
| `visibility` | `"public"` \| `"unlisted"` | `public`: 앱 내 탐색 목록 노출, `unlisted`: 링크를 아는 사람만 조회 |
| `shareType` | `"gd"` \| `"od"` \| `"url"` \| `"server"` | 본문 조회 경로 |
| `shareRef` | string | `gd:{fileId}`, `od:{token}`, `url:{https}` (`shareType != "server"`일 때) |
| `payload` | string (선택) | `shareType == "server"`일 때 `ShByos.encodeShareHash(doc)` 결과 (200KB 제한) |
| `itemCount` | number | 총 문항 수 |
| `domainCount` | number | 범위(도메인) 수 |
| `tags` | string[] | 검색·분류 태그 (최대 10개) |
| `rev` | number | 최신 판 번호 (`meta.rev`, 수정할 때마다 증가) |
| `originUuid` | string \| null | 파생(Fork) 원본 UUID |
| `importCount` | number | 가져간 사용자 수 (선택) |
| `createdAt` | number | 최초 등록 시각 (ms) |
| `updatedAt` | number | 마지막 갱신 시각 (ms) |

- **보안 규칙 원칙 (`QuizQuiz/firestore.rules`)**:
  - 읽기: `visibility in ['public', 'unlisted']` 또는 `ownerUid == request.auth.uid`이면 허용 (`unlisted`는 단건 `get`만, `public`은 `list` 허용).
  - 생성·수정: 로그인한 본인(`ownerUid == request.auth.uid`), `uuid == deckId(문서 ID)`, `rev` 정수 ≥ 1.
  - 삭제: 작성자 본인 또는 관리자(`isAdmin()`).

### 2. `users/{uid}/byos_decks/{uuid}` (내 서재 · 기기 간 목록 동기화)

로그인한 사용자가 만들거나 링크로 가져온 문제집 목록을 기기 간에 동기화하기 위한 경량 색인입니다.

| 필드 | 형식 | 설명 |
| :--- | :--- | :--- |
| `uuid` | string | 문제집 불변 UUID (문서 ID) |
| `app` | string | 대상 앱 |
| `title` | string | 문제집 제목 |
| `role` | `"owner"` \| `"subscriber"` | 내가 만든 문제집 / 링크로 받은 문제집 |
| `ref` | string | 업링크 참조 (`q:{uuid}`, `gd:{fileId}`, `od:{token}`, `url:...`) |
| `rev` | number | 마지막 확인한 판 번호 |
| `updatedAt` | number | 마지막 동기화 시각 (ms) |

## QuizQuiz 전 계열 공용 JSON 매핑

모든 QuizQuiz 앱은 동일한 [quiz-deck.v1.schema.json](#/sh-standard/byos/schemas/quiz-deck.v1.schema.json)과 [quiz-progress.v1.schema.json](#/sh-standard/byos/schemas/quiz-progress.v1.schema.json)을 사용합니다. 필수 필드(`id`, `prompt`, `answer`)만 있어도 Auto-Hydration으로 동작하며, 계열별 특성은 아래 선택 필드로 표현합니다.

| 앱 | `data.defaults` | `data.domains[]` | `data.items[]` 주요 확장 필드 |
| :--- | :--- | :--- | :--- |
| **CharQuiz** | `promptKind: "audio"`, `answerKind: "text"`, `ttsLang`, `earlyRecallMs: 1200` | 언어 묶음(`group`), 진도표 격자(`grid.columns`, `grid.rows`) | `dedupeKey`(동음 차단), `reading`, `speech.tts` · `speech.lang` · `speech.audioAsset`, `hint` |
| **NameQuiz** | `promptKind: "image"`, `answerKind: "text"`, `earlyRecallMs: 1500` | 작품·시즌 단위 도메인 | `media.imageAsset` / `media.imageUrl`, `dedupeKey`(한글 이름), `fields`(`enName`, `birthday`, `origin`, `bloodType`, `debutYear`, `season`) |
| **CountryQuiz** | `promptKind: "image"`, `answerKind: "text"` | 대륙(`color`, `shortLabel`) | `media.imageAsset`(국기), `fields`(`capital`, `area`, `government`, `leader`, `language`, `iso2`) + `data.quizTypes[]` |
| **VocaQuiz** | `promptKind: "text"`, `answerKind: "text"` | 언어·급수(N5~N1, 영단어 1~4) | `reading`(히라가나/발음기호), `speech`, `fields`(`pos`, `example`) + `data.quizTypes[]`(표기↔뜻) |

- **진도 호환**: `quiz-progress.v1.schema.json`의 `data.records[itemId]`는 `engine.js`의 영속 필드(`domain`, `stage`, `recentLatencies`, `latenciesIdx`, `outCnt`, `resetOutCnt`, `totalSolved`, `lastSessionTime`, `sessionStreak`, `updatedAt`)를 그대로 보관합니다.
- **병렬 병합 규칙**: 기기 `IndexedDB`와 클라우드 `*.progress.json` 사이에 같은 `itemId`가 충돌하면 기존 `db-handler.js`와 동일하게 **`lastSessionTime`(없으면 `updatedAt`)이 더 늦은 쪽**을 남깁니다.
