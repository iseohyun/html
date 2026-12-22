---
title: "SH BYOS 표준 · 저장소와 폴더"
status: "설계문서"
category: "SH BYOS 표준"
---
> 판: v0.1.0 · Google Drive · OneDrive · 브라우저 IndexedDB를 하나의 인터페이스로 다루는 규칙입니다.
> 다루는 것: 공통 폴더 구조, `index.json` 색인, 로그인 제공자별 클라우드 연결, `StorageAdapter` 인터페이스, 자산 분리, 동시성 제어

# 저장소와 폴더

사용자가 어느 기기에서 열든, 어느 클라우드를 쓰든 앱이 같은 방식으로 파일을 찾고 읽을 수 있도록 **고정된 루트 폴더 구조**와 **단일 저장소 어댑터 인터페이스**를 정합니다.

## 공통 폴더 규격

클라우드(Google Drive `My Drive/` 아래, OneDrive `/Apps/` 아래)와 로컬 내보내기 압축본은 모두 아래 폴더 트리를 따릅니다.

```text
iseohyun-data/
├── index.json                       # 전체 목록 색인 (앱 첫 화면을 0.2초 안에 열기 위한 경량 메타)
├── plans/
│   ├── {planId}.plan.json           # Plans 계열 비공개 원본 (앱 · LLM 직접 수정)
│   └── assets/                      # 영수증 · 예약 화면 캡처 등 바이너리 이미지
│       └── {planId}-{assetId}.jpg
├── quiz/
│   ├── {deckId}.quiz.json           # QuizQuiz 계열 문제집 (공유 가능)
│   ├── {deckId}.progress.json       # 개인 오답 · 점수 · 복습 주기 (항상 비공개)
│   └── assets/                      # 문제 이미지 · 오디오 자산
│       └── {deckId}-{assetId}.png
└── shared/
    └── {shareId}.share.json         # private 원본에서 민감 필드를 걷어낸 공유 사본
```

### 파일 확장자 규칙
- 모든 도메인 파일은 `.<도메인>.json` 형태의 이중 확장자를 씁니다(`.plan.json`, `.quiz.json`, `.progress.json`, `.share.json`).
- 사람이 파일 탐색기나 Google Drive에서 봐도 종류를 즉시 알 수 있고, OS/웹 드래그앤드롭 가져오기 시 어떤 계열의 파일인지 판별하기 쉽습니다.

## 목록 색인 (`index.json`)

클라우드에 파일이 수십~수백 개 쌓여도 목록 화면에서 파일을 전부 내려받지 않도록 루트에 `index.json` 하나를 둡니다.

```json
{
  "spec": "sh-byos/1.0",
  "kind": "index",
  "updatedAt": "2026-12-22T02:00:00+09:00",
  "items": [
    {
      "kind": "plan",
      "id": "2026-geoje",
      "title": "부울경 3일 여행",
      "path": "plans/2026-geoje.plan.json",
      "fileId": "1AbCdEf...",
      "rev": 4,
      "updatedAt": "2026-12-22T01:40:00+09:00",
      "visibility": "private",
      "summary": { "from": "2026-12-21", "to": "2026-12-23", "count": 5 }
    }
  ]
}
```

- `index.json`은 **캐시(파생 색인)**입니다. 사용자가 Google Drive에 새 `.plan.json`이나 `.quiz.json`을 LLM으로 직접 만들어 넣었을 때는 `index.json`에 아직 없을 수 있으므로, 앱은 폴더 파일 목록(`files.list`)의 수정 시각과 견주어 빠진 파일을 자동 발견하고 `index.json`을 다시 채웁니다.

## 제공자별 클라우드 연결 규격

| 로그인 제공자 | 저장소 구현 | 권장 OAuth 스코프 | 루트 위치 | 비고 |
| :--- | :--- | :--- | :--- | :--- |
| **Google** | `GoogleDriveAdapter` | `https://www.googleapis.com/auth/drive.file` | `My Drive/iseohyun-data/` | 앱이 만든 파일과 사용자가 지정한 파일에만 접근. Google 민감 권한 심사 부담이 낮고 사용자가 직접 열람·공유·LLM 연동 가능 |
| **Microsoft** | `OneDriveAdapter` | `Files.ReadWrite.AppFolder` | `/Apps/iseohyun-data/` | 앱 전용 폴더에 저장. Microsoft Graph API v1.0 사용 |
| **카카오 · 네이버 · 비로그인** | `LocalIndexedDbAdapter` | 없음 | 브라우저 `IndexedDB` (`sh-byos-v1`) | 오프라인 우선 저장. JSON 내보내기/가져오기 및 `#s/z/` URL 공유 지원 |

- **오프라인 우선(Local-First) 원칙**: 클라우드에 연결되어 있어도 모든 앱은 기기 `IndexedDB`에 작업 사본을 유지합니다. 오프라인에서 수정한 내용은 `dirty` 표시를 두고 온라인 복귀 시 클라우드로 반영합니다.

## `StorageAdapter` 표준 인터페이스

앱 비즈니스 로직은 아래 6개 메서드만 호출하며, Google Drive나 OneDrive API를 직접 알지 않습니다.

```ts
export interface StorageAdapter {
  readonly provider: 'local' | 'gdrive' | 'onedrive';
  list(kind: string): Promise<IndexItem[]>;
  load<T>(pathOrId: string): Promise<{ doc: ByosEnvelope<T>; etag?: string }>;
  save<T>(path: string, doc: ByosEnvelope<T>, opts?: { expectedEtag?: string }): Promise<{ fileId: string; etag?: string }>;
  remove(pathOrId: string): Promise<void>;
  putAsset(assetPath: string, blob: Blob): Promise<{ assetPath: string; fileId?: string }>;
  getAssetUrl(assetPath: string): Promise<string>;
}
```

## 바이너리 자산 분리 (`assets/`)

- 영수증 사진, 예약 화면 캡처, 퀴즈 삽화 같은 **이미지·오디오 바이너리는 JSON 안에 Base64 Data URL로 넣지 않습니다.**
- 반드시 같은 계열 폴더 아래 `assets/` 파일로 저장하고, JSON에는 `receiptAsset`, `captureAsset`, `imageAsset`처럼 **`*Asset` 접미사 키에 상대 경로 문자열**만 기록합니다.
- 이유:
  1. JSON 파일 크기를 수 KB 수준으로 유지해 로딩·동기화가 빨라집니다.
  2. LLM이 JSON을 읽고 편집할 때 Base64 문자열이 수만 토큰을 소모하거나 문자열이 잘려 파일이 깨지는 문제를 원천 차단합니다.

## 낙관적 동시성 제어 (앱 ↔ LLM 동시 편집 보호)

웹 앱과 LLM(또는 다른 기기)이 번갈아 같은 JSON 파일을 고칠 때 서로의 변경을 덮어쓰지 않도록 아래 규칙을 지킵니다.

1. 모든 문서의 `meta.rev`는 수정할 때마다 `+1` 증가하는 양의 정수입니다.
2. 저장 시 클라우드의 `etag`(또는 `modifiedTime`)와 `meta.rev`를 확인합니다.
3. 내가 읽은 뒤 다른 곳(예: LLM 또는 다른 기기)에서 파일이 바뀌었다면 **무조건 덮어쓰지 않고** 사용자에게 「새 버전 다시 불러오기 / 내 변경으로 덮어쓰기 / 사본으로 저장」 중 하나를 고르게 합니다.
