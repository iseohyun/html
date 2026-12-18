---
description: 여러 에이전트(Claude · Gemini 등)가 C:\git\html main 폴더에서 동시에 작업할 때의 규칙 — 작업 위치, 공유 파일 고치는 법, 커밋 범위, 금지 명령, 시험(Playwright) 동시 실행.
---

# 동시 작업 규칙 (main 폴더 직접 작업)

이 저장소(iseohyun.com)는 여러 에이전트가 **같은 폴더 `C:\git\html`의 `main`에서 동시에** 작업한다.
사용자는 문서마다 작업 폴더를 옮겨 다니며 진행 상황을 판단하는 부담을 줄이려고 이 방식을 정했다(2026-12-10).

## 1. 작업 위치
- `C:\git\html`(main)에서 직접 작업한다. 사용자가 따로 요청하지 않는 한 **작업 폴더(git worktree)나 브랜치를 새로 만들지 않는다.**
- 작업을 시작할 때 `git status`로 **남의 커밋 안 된 변경**이 있는지 먼저 본다. 남의 변경은 고치지도, 되돌리지도, 커밋하지도 않는다.
- 다른 에이전트가 같은 문서를 고치고 있는 것 같으면 손대기 전에 사용자에게 묻는다.

## 2. 공유 파일
여러 작업이 같이 고치는 파일이다. 여기에는 남의 커밋 안 된 변경이 늘 섞여 있다고 생각한다.

| 파일 | 내용 |
| :--- | :--- |
| `hierarchy.json` | 사이트맵 |
| `changelog.json` | 새소식 (구글 캘린더에서 만듦 — 직접 고치지 않음, 아래 2-1) |
| `promo.json` | 프로젝트 탭 |
| `search-index.json` | 검색 색인 (`scripts/build-search-index.js`가 만듦) |
| `modules/script.js` · `index.html` | 빌드 표시 `window.SiteVersion` · `?v=` |
| `tests/*.spec.js` 중 공용 테스트 | 사이트맵 · 탐색 · 홈 등 |

공유 파일을 고칠 때:
- **자기 부분만 고친다.** 파일 전체를 새로 써서 덮어쓰지 않는다.
- 스크립트로 고칠 때는 **반드시 먼저 읽고, 고친 뒤에 쓴다.** 읽기 전에 쓰기 모드로 열면 파일이 비어 남의 변경이 사라진다(2026-12-10에 `hierarchy.json`에서 실제로 일어남 — 다른 에이전트의 커밋 안 된 수학·과학 개편이 지워짐).
- 크게 고치기 전에는 지금 파일을 저장소 **밖**의 임시 폴더에 복사해 둔다(커밋 안 된 남의 변경은 git에도 사본이 없다).
- JSON은 고친 뒤 `JSON.parse`로 깨지지 않았는지 확인하고, 원래 줄바꿈(CRLF)을 지킨다.
- 고친 뒤 `git diff <파일>`로 **자기 변경만** 들어갔는지 확인한다.

### 2-1. 새소식(changelog.json)은 구글 캘린더가 원본이다
- 홈 달력 · 새소식 목록의 원본은 사용자의 구글 캘린더다(2026-12-18부터).
  - 「개발」 캘린더: 개발 · 강의 소식 (환경 iseohyun.com · App · Video)
  - 「이벤트」 캘린더: 비개발 일정 (환경 Event, 홈에서는 로그인한 사람에게만 보임)
- 일정의 공개 범위가 「공개」인 것만 사이트에 나간다. 「비공개」 · 「기본값」 일정은 나가지 않는다.
- 새소식을 더하거나 고칠 때는 `changelog.json`이 아니라 **캘린더 일정**을 만들거나 고친다.
  - 제목 = 프로젝트 이름, 종일 일정(여러 날이면 마지막 날까지), 공개 범위 「공개」, 알림 없음
  - 설명은 `scripts/calendar-changelog.js` 머리 주석의 형식을 따른다
    (`분류:` · `환경:` · `경로:` · `요약:` · `이미지: 경로 | 대체 글` …, `---` 아래는 본문). 그림은 저장소에 두고 주소만 적는다.
  - 캘린더에 접근할 수 없는 에이전트는 넣을 내용을 위 형식으로 정리해 사용자에게 넘긴다.
- 그 뒤 `npm.cmd run sync:changelog`로 `changelog.json`을 다시 만든다.
  - sync는 파일 전체를 다시 쓴다. **`changelog.json`에 남의 커밋 안 된 변경이 있으면 돌리지 않고** `npm.cmd run check:changelog`로 차이만 본 뒤 사용자에게 알린다.
  - 캘린더 비공개 주소는 이 PC의 `scripts/calendar-feeds.local.json`에만 있다(git에 올리지 않음, 비밀번호와 같으므로 출력 · 커밋 · 공유하지 않는다).

## 3. 커밋
- 커밋은 사용자가 요청하거나 승인할 때만, 푸시는 명시적으로 요청할 때만 한다(`git_and_release.md`).
- **자기 파일만** `git add <경로>`로 올린다. `git add -A` · `git add .` · `git commit -a`는 쓰지 않는다.
- 공유 파일은 **자기 부분만** `git add -p`로 올린다.
- 커밋 전에 `git diff --cached --stat`으로 남의 파일이나 남의 부분이 섞이지 않았는지 본다.
- 빌드 표시는 커밋 직전에 지금 값을 읽어서 올린다(같은 날이면 `vN`의 N만 하나 올림).
- 검색 색인: `hierarchy.json`이나 문서에 남의 미완성 변경이 있으면 `npm.cmd run build:search`의 결과에 그 변경까지 섞인다. 그럴 때는 `search-index.json`을 이번 커밋에서 빼고 사용자에게 알린다(그 작업이 커밋될 때 다시 만든다).

## 4. 쓰지 않는 명령
남의 커밋 안 된 변경을 지우거나 숨기거나, main을 파일과 어긋나게 옮기는 명령이다.
- `git reset --hard`, `git checkout -- .` · `git restore .`, `git clean`, `git stash`(남의 변경까지 숨긴다)
- `git update-ref`나 작업 폴더에서의 빨리 감기로 main만 옮기기(main 폴더의 파일은 그대로 남아 어긋난다)
- `git rebase` · `git commit --amend`로 이미 있는 커밋 바꾸기, 강제 푸시

## 5. 미리보기
- 앱 미리보기: `html-site`(8137), `html-main-8100`(8100, 이 폴더의 현재 내용).
- 사용자는 랩탑에서 푸시 없이 메인 PC의 화면을 본다: Tailscale `http://100.121.199.67:8100/` 또는 공유기 안 `http://192.168.123.8:8100/`.
- 로그인(Google · 카카오 · 네이버)은 `iseohyun.com`과 `localhost:8137`에서만 된다.

## 6. 시험(Playwright)을 동시에 돌릴 때
여러 방이 같은 때 전체 시험을 돌려도 된다. 방마다 설정 파일을 따로 만들지 않고 저장소 설정 그대로 돌린다.
(예전에는 모든 실행이 8080 서버를 같이 써서, 먼저 끝난 방이 서버를 끄면 남은 방이 `ERR_CONNECTION_REFUSED`로 무더기 실패했다 — 2026-12-19, 223개 중 205개.)

- `npx.cmd playwright test`(또는 `npm.cmd test`)만 하면 실행마다 빈 포트(20000~39999)를 골라 **자기 시험 서버**를 띄우고, 끝나면 자기 서버만 끈다.
- 결과 폴더도 실행마다 `test-results/port-<포트>/`로 따로 쓴다. 시작할 때 지우는 것도 자기 폴더뿐이다.
  쌓인 폴더는 git에서 빠져 있고, 시험이 돌지 않을 때 지워도 된다.
- 포트를 정하려면 `PW_PORT`를 준다: PowerShell `$env:PW_PORT=8156; npx.cmd playwright test`, bash `PW_PORT=8156 npx playwright test`.
  - 이미 쓰는 포트면 같이 쓰지 않고 시작하자마자 멈춘다(`… is already used`). 다른 포트로 다시 돌린다.
- 실패한 것만 다시 돌리려면 앞 실행의 결과 파일을 짚어 준다:
  `npx.cmd playwright test --last-failed --last-failed-file test-results/port-<포트>/.last-run.json`.
  `--last-failed`만 주면 새 실행의 빈 결과 폴더를 읽어 **전체를 다시 돌린다.**
- 이미 떠 있는 서버로 시험하려면 `PW_REUSE_SERVER=1`을 함께 준다(예: 8100 미리보기 → `PW_PORT=8100`).
  다른 방의 시험 서버에는 쓰지 않는다 — 그 방의 실행이 끝나면 서버가 꺼진다.
- PowerShell에서 `$env:`로 준 값은 그 창을 닫을 때까지 남는다. 다 쓰면 `Remove-Item Env:PW_PORT, Env:PW_REUSE_SERVER`로 지운다.
