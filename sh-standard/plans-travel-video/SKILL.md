---
name: plans-travel-video
description: >-
  SH Standard (Plans Travel Video v1.0) 규격에 따라 로컬 여행 사진·영상과 plans.iseohyun.com 지도 이동 애니메이션을
  결합해 1080p 하이라이트 영상, CC 메타데이터, 유튜브 복사용 TXT, _edit_kit 재편집 키트를 일괄 제작한다.
  Trigger on "여행 영상 만들어줘", "plans 영상 제작", "plans-travel-video", "하이라이트 영상 만들어줘", "같은 방식으로 동영상".
---

# Plans Travel Video 제작 스킬 (SH Standard v1.0)

- **표준 명세 원본**: `C:\git\html\sh-standard\plans-travel-video\README.md`
- **배경음악 라이브러리**: `C:\Users\iseoh\Music\배경음악\`
- **전역 BGM 사용 이력**: `C:\Users\iseoh\Music\배경음악\usage_history.json`

## 필수 입력 확인

작업 시작 전 아래 2가지를 확인한다(누락 시 질문):
1. **소재 폴더 경로** (사진·영상 위치)
2. **Plans 지도 링크** (`https://plans.iseohyun.com/#plan/...`) — 없으면 먼저 촬영 시각(EXIF/`creation_time`)으로 일정표를 정리해 제공

## 실행 절차 (6단계)

### 1단계: 무프록시 로컬 스캔 (토큰 절약)
- 원본 영상(4K 포함)은 서버로 올리지 않고 로컬 `ffprobe`/`ffmpeg`/OpenCV로만 분석한다.
- 촬영 시각(`creation_time` UTC→KST, 사진 EXIF)으로 시간순 챕터를 분류하고, 저해상도 썸네일 시트(`videos_contact_sheet.jpg`, `photos_contact_sheet.jpg`)와 오디오 에너지(RMS)만 추출해 확인한다.
- 연사 사진은 챕터 내 시간 버킷별 Laplacian 선명도 최고 1장을 자동 선별한다.
- 회전이 의심되는 영상은 샘플 프레임으로 사전 확인해 정방향 교정(`transpose`)한다.

### 2단계: `plans.iseohyun.com` 지도 이동 애니메이션 캡처 (`ego-browser`)
- `ego-browser` 스킬 가이드를 로드한 뒤 전용 TaskSpace에서 Plans 링크를 연다.
- `[aria-label="지도 초기화"]` 클릭 → `[aria-label="지도 조작"]` 툴바를 `visibility: hidden`으로 숨김 → 챕터별 `[aria-label="다음 일정"]`(`>`) 클릭 직후 약 2.6초간 CDP `Page.captureScreenshot`(지도 컨테이너 `clip`)으로 프레임을 캡처한다.
- 캡처 완료 후 툴바를 복원하고 `task.finish({ keep: [] })`로 브라우저 세션을 종료한다.

### 3단계: 그래픽 & 애니메이션 레이어 제작
- **왼쪽 절반 지도 (`960×1080`, 5.5s @ 30fps, RGBA)**:
  - `0.00~0.80s`: 왼쪽 밖에서 **밀어내기(Slide-in Push, cubic ease-out)**
  - `0.80~4.70s`: 실제 경로 이동 애니메이션 재생 + 도착 유지 (우측 4px 강조 구분선)
  - `4.70~5.50s`: **오른쪽→왼쪽 닦아내기(Wipe-out, smoothstep)**
- **우상단 행선지 배지 (펼치기/접기 + 확대 폰트)**:
  - 폭 `360px`, 헤더 **22pt Bold**, 펼침 목록 각 행 **19pt** (행 높이 `44px`, 현재 행선지 강조 pill)
  - `0.00~0.80s` 아래로 펼치기 → `0.80~4.70s` 전체 행선지 유지 → `4.70~5.50s` 현재 행선지 1줄로 접기 → 이후 챕터 끝까지 1줄 유지
- **챕터 타이틀**: 왼쪽 지도와 겹치지 않게 **우하단(`x = 1005..1920`)** 배치
- **오프닝 / 엔딩**: 중앙 타이틀 카드 (`4.5s`) / 전체 코스 요약 크레딧 (`3.5s`)

### 4단계: 사진·영상 합성 및 본영상 중앙 이동 연동
- **사진 슬라이드 (떨림 금지)**: `ffmpeg zoompan` 금지 → **OpenCV `cv2.warpAffine` 부동소수점 서브픽셀 줌(`1.000 → 1.048`)**으로 1080p 30fps 생성. 세로 사진은 블러 배경 채움. **오디오는 순수 무음(`anullsrc`)** 처리(영상 오디오/웃음소리 반복 삽입 금지).
- **동영상 클립**: 4K 원본에서 직접 1080p 리사이즈(4배 이상 확대 금지), `loudnorm=I=-16:TP=-1.5:LRA=11` 적용.
- **본영상 중앙 이동 연동**:
  - 지도가 밀고 들어올 때 본영상 `x`를 `0 → +480px`로 이동(오른쪽 절반 중앙 정렬), 퇴장 시 `+480px → 0` 복귀 (`map_right >= x_vid`로 검은 틈 0).

### 5단계: 행선지별 비중복 · 낮/밤 · 전역 분산 BGM 믹싱 & 메타데이터
- `C:\Users\iseoh\Music\배경음악\usage_history.json`을 읽어 **누적 사용 횟수가 적은 곡을 우선**으로, **행선지(챕터)마다 중복 없이 서로 다른 곡**을 배정한다.
  - **낮 (`06:00~17:59`)**: `01_여행_밝고경쾌`, `05_활기찬_팝_리듬`, `03_시네마틱_풍경`
  - **밤 (`18:00~05:59`)**: `02_잔잔한_감성`, `04_카페_로파이_칠`
- 챕터 경계마다 `2.5s` BGM 크로스페이드, 기본 볼륨 `0.36`, 대화 자동 덕킹 `sidechaincompress=threshold=0.06:ratio=2.0:attack=150:release=500`.
- 영상 스트림은 `-c:v copy`로 무손실 유지하고, MP4 메타데이터(`title`, `copyright`, `comment`, `description`)에 사용된 모든 곡의 CC 정보를 삽입한다.
- 완료 후 `usage_history.json`의 사용 횟수를 `+1` 갱신한다.

### 6단계: `Final/` 산출물 패키징 및 시각 검수
- 산출물 저장 경로: `<프로젝트 폴더>\Final\`
  - **덮어쓰기 절대 금지**: 기존 결과물이 이미 있으면 `_v2`, `_v3` (또는 `_v2_영화클립` 등 설명 접미사)로 **누적 저장**해 사용자가 여러 음악·편집 버전을 비교 후 직접 선택할 수 있게 한다.
  - `<프로젝트명>_하이라이트_1080p_vN.mp4`
  - `<프로젝트명>_하이라이트_1080p_vN_유튜브_CC정보.txt` (**참고한 `plans.iseohyun.com` URL 필수 포함** + 챕터 타임스탬프 + BGM CC 크레딧)
  - `_edit_kit/`: `master_nobgm.mp4`, `change_bgm.py` (10초 BGM 교체용), `README.md`, `scripts/`
- 최종 MP4에서 주요 시점 6프레임(등장·유지·퇴장·배지 접힘·주요 영상 클립)을 추출해 시각 검수하고, `ffprobe`로 CC 메타데이터를 검증한 뒤 완료 보고한다.
