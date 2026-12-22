---
title: "SH BYOS 표준 · LLM 편집 규칙"
status: "설계문서"
category: "SH BYOS 표준"
---
> 판: v0.1.0 · LLM(Gemini · Claude · GPT · 에이전트)이 사용자의 클라우드 JSON 파일을 직접 읽고 안전하게 수정하기 위한 표준입니다.
> 다루는 것: 자기 서술적 봉투, 파생 필드 Auto-Hydration, 안정적 ID, 바이너리 금지, 충돌 감지, LLM 작업 프롬프트 규약

# LLM 편집 규칙

BYOS JSON 파일은 **앱 UI뿐만 아니라 LLM이 직접 읽고 고치는 1급 인터페이스**입니다. LLM이 파일 구조를 추측하거나 필수 계산값을 잘못 지어내지 않도록 아래 6가지 규칙을 표준으로 정합니다.

## 1. 자기 서술적 봉투 (Self-Describing Envelope)

모든 BYOS JSON 파일은 최상단에 `$schema`, `spec`, `kind`, `id`, `meta`를 둡니다.

- LLM은 파일 첫 10줄만으로 **문서 종류(`kind`), 버전(`spec`), 참고할 공식 JSON Schema URL(`$schema`)**을 즉시 파악할 수 있습니다.
- 새 필드를 임의로 추가해야 할 때는 표준 필드와 섞이지 않게 `extensions` 객체(예: `"extensions": { "myTool": { ... } }`) 안에 둡니다.

## 2. 파생 필드 생략 허용 (Auto-Hydration)

사람이나 LLM이 직접 계산하기 어렵거나 틀리기 쉬운 파생 필드는 **모두 선택(optional)**으로 둡니다.

| 계열 | LLM이 직접 쓰는 핵심 필드 | 앱이 열 때 자동 보강(Auto-Hydration)하는 필드 |
| :--- | :--- | :--- |
| **Plans (`plan`)** | `date`, `time`, `name`, `place`, `lat`, `lng`, `memo`, `stays` | `scope`(`domestic`/`overseas`), `regionCode`, `sigunguCode`, `country`, 도로 경로(A*), `nights` |
| **QuizQuiz (`quiz-deck`)** | `prompt`, `answer`, `choices`, `hint`, `explanation`, `tags` | 문제 수(`count`), 검색 토큰, 난이도/정답률 통계(`quiz-progress`로 분리) |

- 즉, LLM이 *"2일차 18시에 통영 중앙시장 횟집 추가해 줘"* 요청을 수행할 때, `id`, `date`, `time`, `name`, `memo`(+ 알고 있으면 `lat`, `lng`)만 추가해 저장해도 앱은 오류 없이 열리고 부족한 행정코드·경로를 스스로 채웁니다.

## 3. 의미 있고 안정적인 ID

- 항목 `id`는 무작위 UUID 대신 **짧고 읽기 쉬운 안정 ID**를 권장합니다.
  - Plans 일정: `e-01`, `e-20261221-01` / 숙박: `stay-geoje`
  - QuizQuiz 문제: `q-001`, `q-kanji-001`
- LLM은 **기존 항목을 수정할 때 `id`를 절대 바꾸지 않습니다.** (`stayId`, 오답 기록 `wrongIds`, 실제 동선 연결 `forEntry`가 이 `id`를 참조하기 때문입니다.)

## 4. 바이너리 금지 (토큰 보호)

- JSON 파일 내부에 `data:image/...;base64,...` 같은 Base64 문자열을 직접 넣지 않습니다.
- 이미지·영수증·오디오는 `assets/` 폴더에 두고 JSON에는 `*Asset` 경로 문자열만 적습니다.
- LLM은 기존 항목에 붙어 있는 `*Asset` 경로를 사용자가 명시적으로 삭제하라고 하지 않는 한 그대로 보존합니다.

## 5. 변경 메타 갱신 (`rev` · `updatedAt` · `updatedBy`)

LLM이 파일을 수정해 저장할 때는 반드시 아래 세 필드를 함께 갱신합니다.

- `meta.rev`: 기존 정수에서 `+1` 증가 (예: `4` → `5`)
- `meta.updatedAt`: ISO 8601 타임스탬프 (예: `"2026-12-22T02:15:00+09:00"`)
- `meta.updatedBy`: `"llm"` (또는 `"llm:gemini"`, `"llm:claude"`처럼 `llm:` 접두)

앱은 파일을 열었을 때 `meta.updatedBy`가 `llm`이고 `meta.rev`가 마지막으로 알고 있던 값보다 크면, 「외부(LLM)에서 변경된 내용을 불러왔습니다」 토스트로 알리고 파생 필드(Auto-Hydration) 및 공유 사본(`shared/*.share.json`)을 최신화합니다.

## 6. 민감 정보(`private`) 보호 원칙

- `stays[].private`처럼 `private` 블록에 담긴 예약번호 · PIN · 전화번호 · 이메일은 사용자가 명시적으로 수정을 지시하지 않은 한 **원본 값을 변경·요약·마스킹하지 않고 그대로 보존**합니다.
- LLM에게 일정 조정을 부탁할 때 개인정보를 아예 노출하고 싶지 않다면, `shared/*.share.json`만 넘겨 수정안을 받은 뒤 앱에서 병합하는 방식도 지원합니다.

## LLM 검증 체크리스트 (저장 전 자가 점검)

1. 유효한 UTF-8 JSON 문법인가? (후행 쉼표, 주석 금지)
2. `$schema`, `spec: "sh-byos/1.0"`, `kind`, `id`, `meta.title`, `meta.rev`가 유지되었는가?
3. 기존 항목의 `id`, `stayId`, `*Asset`, `private` 필드가 의도치 않게 삭제되거나 변경되지 않았는가?
4. 날짜는 `YYYY-MM-DD`, 시각은 24시간제 `HH:MM` 형식인가?
5. `meta.rev`를 `+1` 올리고 `meta.updatedAt`, `meta.updatedBy`를 갱신했는가?
