---
title: "SH BYOS 표준 · 공유와 권한"
status: "설계문서"
category: "SH BYOS 표준"
---
> 판: v0.1.0 · 서버 DB 없이 개인 클라우드의 JSON 파일 링크만으로 실시간 읽기 공유를 제공하는 규칙입니다.
> 다루는 것: 공유 링크 4가지 규격, 원본/공유 사본 분리 정책, 민감 정보 필터, Google Drive CORS 조회, 내 저장소로 복사 흐름

# 공유와 권한

BYOS에서는 별도의 공유 DB 서버를 두지 않고, **링크 하나에 저장소 종류와 파일 위치를 담아 공유**합니다. 상대방이 링크를 열면 앱이 해당 JSON 파일을 직접 받아 화면에 그리며, 원할 때 **「내 저장소로 복사」** 한 번으로 본인 클라우드(Google Drive · OneDrive · 로컬)로 이식할 수 있습니다.

## 공유 링크 규격

모든 BYOS 지원 앱은 해시(`#s/...`) 또는 쿼리(`?s=...`)로 아래 4가지 공유 참조를 해석할 수 있어야 합니다.

| 접두 | 형식 | 저장소 · 전송 방식 | 실시간 반영 | 권장 용도 |
| :--- | :--- | :--- | :---: | :--- |
| `gd` | `#s/gd/{fileId}` | Google Drive API v3 (`alt=media`) | **O (실시간)** | Google 로그인 사용자의 일정 · 문제집 · 트랙 실시간 공유 |
| `od` | `#s/od/{shareToken}` | OneDrive Graph `/shares/` API | **O (실시간)** | Microsoft 로그인 사용자의 실시간 공유 |
| `gh` | `#s/gh/{gistId}` *(또는 `#s/gh/{owner}/{repo}/{branch}/{path}`)* | GitHub Gist API (`api.github.com/gists/{id}`) · Raw Repo (`raw.githubusercontent.com`) | **O (실시간)** | GitHub 로그인 사용자의 Secret Gist · 저장소 실시간 공유 (CORS 완전 허용 · API 키 불필요) |
| `url` | `#s/url/{encodeURIComponent(httpsUrl)}` | 임의의 공개 HTTPS JSON (GitHub Pages · 정적 서버) | **O (실시간)** | 공개 템플릿 · 공식 문제집 · `iseohyun.com` 지도 예시 |
| `z` | `#s/z/{deflateRawBase64Url}` | URL 자체에 JSON 압축 내장 (서버 · 클라우드 0) | X (스냅샷) | 비로그인 · 타 플랫폼 간 즉시 1회성 전달 · QR코드 |
| `q` | `#s/q/{uuid}` | QuizQuiz 서버 기본 정보(`quiz_decks/{uuid}`) 경유 BYOS/스냅샷 조회 | **O (실시간)** | 클라우드 미연동 작성자 포함, UUID 기반 문제집 추적 · 지속 업데이트 공유 |

- `url` 접두는 반드시 `https://`(로컬 개발 환경에서는 동일 출처 상대 경로 또는 `http://localhost`)만 허용하며 `javascript:` · `data:` · 사설망 주소는 차단합니다.

## 두 가지 공유 모드: `private` vs `public`

문서의 성격에 따라 `meta.visibility`를 두 가지로 구분합니다.

### 1. `visibility: "private"` (2-파일 공유 사본 — Plans 계열 · 개인 기록 기본)
- 숙소 PIN, 전화번호, 예약번호, 이메일, 영수증 같은 개인정보가 섞여 있는 문서는 **원본 파일에 절대 링크 공유 권한을 걸지 않습니다.**
- 사용자가 「공유 링크 만들기」를 누르면 앱이 `ShareScope` 기준으로 민감 필드를 제거한 **공유 사본(`shared/{shareId}.share.json`)**을 생성하고, 이 사본 파일에만 `anyoneWithLink (reader)` 또는 지정 이메일 `reader` 권한을 부여합니다.
- 원본이 수정되면(앱 UI 또는 LLM 편집 뒤 앱 실행 시) `sourceHash`가 달라진 것을 감지해 연결된 `shared/*.share.json`을 자동으로 다시 씁니다.
- 공유를 중단하거나 `expiresAt`이 지나면 사본 파일의 권한을 회수하거나 사본 파일을 삭제합니다.

### 2. `visibility: "public"` (원본 직접 링크 공유 — QuizQuiz 문제집 · 공개 데모)
- 개인정보가 전혀 없는 문제집(`quiz-deck`), 공개 여행 템플릿, 기술 시연 데이터는 원본 파일 자체에 `anyoneWithLink (reader)` 권한을 걸고 원본 `fileId`로 `#s/gd/{fileId}` 링크를 발급할 수 있습니다.
- 이 경우 LLM이나 출제자가 Drive의 원본 파일만 수정하면 **앱을 다시 열지 않아도 공유 링크에 즉시 반영**됩니다.

## 민감 정보 필터 규칙 (`private` → `share.json`)

공유 사본을 생성할 때는 **화이트리스트(허용 목록) + 절대 제외 목록**을 함께 적용해, 스키마에 새 필드가 추가되어도 개인정보가 우연히 새어 나가지 않게 합니다.

- **절대 제외 필드 (어떤 공유 옵션에서도 사본에 넣지 않음)**:
  - `private.pin`, `private.bookingUrl`, `private.email`, `private.captureAsset`, `receiptAsset`, `src`(외부 비밀 피드 출처), `meta.shares`
- **기본 제외 · 선택 허용 (`ShareScope`)**:
  - `memo`: 일정 메모 · 이동 요약(`memo`, `move`, `moveAfter`)
  - `seats`: 교통편 좌석 · 탑승자 · 좌석 등급 · 터미널
  - `booking`: 예약번호 · 예약자명 · 전화번호 · 가격 · 결제 · 취소 규정(단, 위 절대 제외 필드는 끝까지 제외)
  - `actual`: 실제 이동 기록(`actual`)
- `stays`나 `transport`의 `private` 객체는 `scope.booking === false`이면 통째로 생략합니다.

## Google Drive CORS 조회 규격

브라우저에서 타인의 Google Drive 공유 JSON을 CORS 오류 없이 읽기 위해 아래 엔드포인트를 표준으로 사용합니다.

```text
# 1) 링크 있는 누구나(anyoneWithLink) 공유된 파일 — 상대방 비로그인도 가능
GET https://www.googleapis.com/drive/v3/files/{fileId}?alt=media&key={APP_PUBLIC_API_KEY}

# 2) 지정 이메일(emails)로 공유된 파일 또는 로그인한 본인 — OAuth 토큰 단독 사용 (?key= 동시 전송 금지)
GET https://www.googleapis.com/drive/v3/files/{fileId}?alt=media
Authorization: Bearer {VIEWER_OAUTH_ACCESS_TOKEN}
```

- **`Bearer` 토큰과 `?key=` 분리 호출 필수 (`byos-gdrive-auth-key-separation`)**: `accessToken`이 있을 때는 반드시 `Authorization: Bearer`만으로 먼저 요청하고 `?key=`를 함께 붙이지 않습니다. 둘을 동시에 보내면 API 키 제한(`API_KEY_SERVICE_BLOCKED`)이 걸린 환경에서 유효한 본인 토큰까지 함께 `403`으로 차단됩니다. `accessToken`이 없거나 `401`/`403`/`404`(만료 또는 타인의 공개 파일) 응답일 때만 `?key={APP_PUBLIC_API_KEY}`로 공개 조회를 폴백 시도합니다.
- **GCP 프로젝트당 1회 필수 설정 (일반 사용자는 불필요)**: 비로그인 사용자가 `#s/gd/{fileId}` 공개 링크를 열 수 있으려면, 앱이 사용하는 `APP_PUBLIC_API_KEY`의 Google Cloud Console **API 제한사항(API restrictions)**에 **`Google Drive API`(`drive.googleapis.com`)**가 반드시 허용되어 있어야 합니다(HTTP 리퍼러에 앱 도메인 제한 권장). `iseohyun` 공용 Firebase 프로젝트를 쓰는 앱은 이미 1회 설정으로 모두 공유되며, **신규 GCP 프로젝트를 쓰는 앱**만 최초 1회 이 설정을 켜면 됩니다.
- **무상태(Stateless) CDN 캐시 중계 프록시 + 로컬 캐시 폴백 (`sh-standard/byos/proxy/`)**: 모바일 통신사 공유 IP나 빠른 새로고침에서 Google Drive 비로그인 `alt=media`가 CORS 헤더 없는 `403 HTML(Sorry)`을 반환해 `Failed to fetch`가 발생하는 문제를 방지하기 위해, `loadSharedJson`의 `gdriveProxyUrl` 옵션으로 Cloudflare Workers 기반 **무상태 중계 프록시(`GET /gd/{fileId}`)**를 우선 호출할 수 있습니다. 프록시는 DB/KV에 데이터를 일절 저장하지 않고 유효한 `sh-byos/1.0` JSON(≤ 2MB)만 60초 Edge 캐시 + 서버측 `uc?export=download` 폴백으로 중계합니다. 또한 브라우저 `localStorage`에 직전 성공 사본을 캐시해 일시적 빈도 제한·오프라인 시에도 화면이 깨지지 않도록 폴백합니다.
- **오류 시 재연결 안내**: `#s/gd/` 읽기 실패 시(지정 계정 공유·권한 부족 등) 오류 화면에 **「Google 계정으로 다시 열기」** 버튼을 제공해 인증 후 자동으로 재조회합니다.
- `drive.google.com/uc?export=download` URL은 CORS가 차단되므로 브라우저 `fetch()`에서 쓰지 않습니다.

## GitHub Gist · 저장소 CORS 조회 규격

GitHub Gist와 공개 저장소는 별도 API 키 없이 브라우저에서 CORS 직접 조회가 가능합니다.

```text
# 1) Secret / Public Gist — 상대방 비로그인 · API 키 불필요 (#s/gh/{gistId})
GET https://api.github.com/gists/{gistId}
Accept: application/vnd.github+json
# 응답 files 중 대상 .json 파일의 content 사용 (truncated=true이면 raw_url 재조회)

# 2) 공개 저장소 파일 (#s/gh/{owner}/{repo}/{branch}/{path})
GET https://raw.githubusercontent.com/{owner}/{repo}/{branch}/{path}
# 비공개 저장소일 경우 로그인 사용자의 GitHub OAuth 토큰으로 Contents API 조회
```

- Secret Gist는 검색 목록에 노출되지 않으면서 링크(Gist ID)를 아는 사람만 읽을 수 있고, 수정 시 즉시 최신 판이 반영됩니다.

## 받은 사람의 화면과 업링크 다운로드 · 관리 흐름

1. **링크(`#s/gd/` · `#s/od/` · `#s/gh/` · `#s/url/`)로 받은 경우**:
   - 받는 쪽에서도 링크로 접속된 JSON을 **자동으로 본인 저장소(로컬 `IndexedDB` 또는 연결된 클라우드)에 다운로드해 관리**합니다.
   - 일반 파일 복사와 다른 핵심은 **`meta.importedFrom.ref`(업링크 주소)**와 원본 작성자 **`meta.owner`(`{ name, email }`)**를 기억한다는 점입니다.
   - 접속 시 또는 공유 서랍 타이틀의 **새로고침 아이콘(`i-refresh-cw`)**을 눌렀을 때 업링크 주소에서 최신 JSON을 다시 받아 변경 내용을 반영합니다.
   - 공유 서랍 타이틀의 **링크 아이콘(`i-link` / `i-unlink`)**을 누르면 **링크 연결을 끊을지 확인**하고, 끊으면 업링크 참조를 제거해 완전한 독립 문서로 전환합니다(이미 받아 둔 내 사본 유지).
2. **파일 복사(`.plan.json`) · 압축 스냅샷(`#s/z/`)으로 받은 경우**:
   - 업링크 주소가 없는 독립적인 일정 사본으로 전달되며, 이후 원본을 수정해도 자동으로 반영되지 않습니다.

## 공유 서랍 UI 표준 (`공유방식`: `링크` · `파일복사`)

공유 UI는 **WebApp Common GUI 공유 서랍 표준([「화면」](#/sh-standard/webapp-common-gui/rules/screen.md) 「공유 서랍」)**을 따릅니다.

- **타이틀 줄**: 왼쪽에 원본 사용자 정보(`사용자:이름(메일주소...)`, 없으면 클릭 시 로그인을 유도하는 `사용자: 이름없음`), 오른쪽에 업링크 연동 문서일 때만 **새로고침(`i-refresh-cw`) · 링크(`i-link`/`i-unlink`)** 아이콘.
- **첫 번째 항목 `공유방식`**: `링크` · `파일복사` 선택에 따라 아래 설명이 바뀝니다.
  - `링크`: **`사후 편집이 서로에게 업데이트 됩니다.`** (기간 · 날짜 · 내용 · 받는 사람 노출)
  - `파일복사`: **`독립적인 일정으로 파일이 전달됩니다.`** (**기간(유효기간) · 받는 사람 미노출**, 날짜 · 내용만 노출)
- **가장 아래 행**: **`공유`**, **`취소`** 2개 버튼이 가로 폭 100%를 채웁니다.

## 링크 연동 문서의 업데이트 감지와 상태 아이콘

`meta.importedFrom.ref`(실시간 링크)를 가진 문서를 받아 사용할 때, 앱은 원본 링크의 최신 `meta.rev`와 내가 받은 `importedFrom.rev`를 비교해 업데이트 여부를 확인하고 아래 아이콘으로 상태를 알립니다.

| 상태 (`importedFrom.status`) | 조건 | 아이콘 | 사용자 피드백 |
| :--- | :--- | :--- | :--- |
| **연동 중 (`linked`)** | 원본 링크 접근 가능 · `remote.rev <= importedFrom.rev` | 연동 아이콘 (`i-link`, Lucide `link-2`) | 목록 · 문서 헤더에 연동 아이콘 표시 |
| **업데이트 있음 (`update-available`)** | 원본 링크 접근 가능 · `remote.rev > importedFrom.rev` | 연동 아이콘 강조 + 업데이트 배지 | 새 버전(`vN`) 알림과 **「업데이트 반영」** 버튼 제공 |
| **링크 끊김 (`broken`)** | 링크 만료 · 삭제 · 권한 회수(403/404 등) | 링크 끊김 아이콘 (`i-unlink`, Lucide `unlink-2`) | 원본 링크가 만료되었거나 사라졌음을 안내(이미 받아 둔 내 사본은 그대로 유지) |

- 오프라인이나 일시적 네트워크 오류는 `broken`으로 단정하지 않고 이전 상태를 유지합니다.
- 사용자가 「연결 해제」를 누르면 `meta.importedFrom.ref`를 비워 독립 문서로 전환할 수 있습니다.
