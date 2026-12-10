# md-html

마크다운 파일을 **항상 같은 모양의 HTML 한 파일**로 바꾸는 전역 스킬입니다. 접근성 감사 리포트(`/a11y:audit`·`/a11y:audit-html`이 만드는 `*-a11y-report.md`)를 외부에 전달하려고 만들었고, 다른 md에도 문서 스타일로 쓸 수 있습니다.

## 쓰는 법

Claude Code에서

```
/md-html                                   # docs/a11y/의 가장 최근 리포트
/md-html docs/a11y/2026-12-08-a11y-report.md
/md-html docs/notes.md --out=D:/tmp/notes.html
```

터미널에서 직접(Node 20 이상, 설치할 것 없음)

```bash
node ~/.claude/skills/md-html/scripts/md-html.mjs <파일.md> [--out=경로] [--profile=auto|a11y|doc] [--strict] [--force]
```

| 옵션 | 뜻 |
|---|---|
| `--out=경로` | 출력 경로. 기본은 md 옆의 같은 이름 `.html` |
| `--profile=` | `auto`(기본 — 감사 리포트면 전용 꾸밈) · `a11y` · `doc`(문서 스타일만) |
| `--strict` | 경고가 하나라도 있으면 종료 코드 2(파일은 만든다) |
| `--force` | 이 도구가 만들지 않은 `.html`도 덮어쓴다 |

감사와 자동으로 이어지지 않습니다. 리포트를 전달할 때 따로 실행합니다.

## 만든 파일의 성질

- **한 파일** — CSS·JS가 안에 들어 있고 외부 요청이 없습니다(글꼴은 시스템 글꼴). 메일 첨부나 메신저로 그대로 보낼 수 있습니다. CSP 메타가 외부 자원을 막습니다.
- **결정적** — 같은 md는 늘 같은 바이트를 냅니다. 생성 시각·경로가 들어가지 않습니다.
- **내용을 바꾸지 않습니다** — 꾸밈은 감싸는 요소와 class만 더합니다. 꾸민 결과의 글자가 원문과 다르면 꾸밈을 버리고 문서 스타일로 내보내며 경고합니다.
- **md 안의 HTML은 글자로 나옵니다** — 표 칸의 `<br>`만 줄바꿈이 됩니다. 그림(`![]()`)은 싣지 않고 대체 글자와 경고를 남깁니다.
- **인쇄** — 브라우저 인쇄(Ctrl+P)에서 A4에 맞춰 나옵니다. 목차는 빠지고 접어 둔 목록은 펼쳐지며, 열이 많은 표(8.2 확인 항목)는 가로 방향 쪽에 실립니다. PDF가 필요하면 인쇄 창에서 "PDF로 저장"을 고릅니다.
- **접근성** — 건너뛰기 링크, 랜드마크, 표 머리 `scope`, 키보드로 스크롤할 수 있는 표·코드, 심각도는 색과 글자를 함께 씁니다.

## 구성

```
SKILL.md                      스킬 진입점 — 스크립트를 실행하고 경로·경고만 보고
scripts/md-html.mjs           CLI — 인자, 입출력, 덮어쓰기 보호, 종료 코드
scripts/lib/parse.mjs         markdown-it 설정, <br> 규칙, 작업 목록, 제목 id, 표 감싸기
scripts/lib/profile-a11y.mjs  리포트 감지 + 절별 꾸밈
scripts/lib/text.mjs          글자 투영(실행 때의 자기 검사와 테스트가 같이 쓴다)
scripts/lib/document.mjs      HTML 골격, 목차, 자산 인라인, CSP 해시
scripts/lib/convert.mjs       위를 잇는 한 함수 convert(source, { profile })
assets/base.css               문서 스타일 + 인쇄 — 색·폭은 맨 위 :root 변수
assets/a11y.css               리포트 꾸밈 — 심각도 색은 맨 위 :root 변수
assets/app.js                 목차 현재 위치, 접기, 좁은 화면의 목차 버튼
vendor/markdown-it/           파서 배포 파일 하나(15.0.3) + LICENSE
test/                         node --test, 픽스처, axe 검사 도구
```

## 고칠 때

**모양** — `assets/*.css`만 고칩니다. 마크업은 스크립트가 만들므로 class를 새로 쓰려면 `profile-a11y.mjs`가 먼저 달아야 합니다. `url()`·`@import`·웹폰트는 CSP가 막고 테스트가 잡습니다.

**리포트 형식이 바뀌었을 때** — 꾸밈은 리포트의 절 제목·표 머리·굵은 머리말(`수정 전`·`종합 판정` 등)을 보고 붙습니다. 형식의 원천은 감사 에이전트(`a11y-reporter.md`, 전역판 `~/.claude/a11y/`의 `a11y-html-reporter.md`)입니다. 형식이 달라지면 내용은 그대로 나오고 꾸밈만 빠집니다. 그때는

1. 새 형식의 리포트를 `test/fixtures/`에 더하고
2. `scripts/lib/profile-a11y.mjs`의 해당 구간을 고친 뒤
3. 아래 검증을 돌립니다.

**파서 버전을 올릴 때** — `vendor/markdown-it/`의 세 파일을 새 배포 파일(`dist/markdown-it.min.mjs` 계열의 자립형 ESM)로 바꾸고 테스트를 돌립니다. 파일 안에 외부 `import`가 남아 있으면 안 됩니다.

## 검증

```bash
cd ~/.claude/skills/md-html
npm test                                   # 결정성, 자립성, 글자 보존, 개수 일치

# 만든 HTML 자체의 접근성 — axe 사본과 Chrome이 필요합니다
node test/tools/axe-run.mjs <만든.html> --axe=~/.claude/a11y/vendor/axe-core/axe.min.js
node test/tools/axe-run.mjs <만든.html> --axe=… --width=500
```

화면은 Chrome으로 직접 열어 봅니다(`file://`). 헤드리스 Chrome은 창 너비가 500px 아래로 줄지 않으니 좁은 화면은 개발자 도구의 기기 모드로 봅니다.

## 한계

- 코드 문법 강조가 없습니다. 수정 전·후 조각이 하나씩일 때 바뀐 줄만 표시합니다.
- 심각도·기기 필터가 없습니다(항목에 `data-sev`·`data-devices`는 달려 있습니다).
- 밝은 테마 하나입니다.
- 한글 바로 뒤에 붙은 `**굵게**`처럼 CommonMark가 굵게로 보지 않는 자리는 `**`가 글자로 남고 경고가 나옵니다. prettier가 `__`를 `**`로 바꾼 리포트도 같은 경고로 드러납니다 — 리포트 md는 prettier 대상에서 빼 두세요.
- `test/fixtures/`의 리포트 사본에는 프로젝트 내부 경로가 들어 있습니다. 이 폴더를 팀 밖으로 넘길 때는 픽스처를 뺍니다.
