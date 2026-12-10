---
description: '정적 HTML 웹접근성 감사 파이프라인 — a11y-html-reviewer(정적 분석 + PC·모바일·iOS(WebKit) 기기 프로필의 axe-core·위젯 플로우·가상 스크린리더 동적 검사, KWCAG 2.2 33항목) → a11y-html-reporter(수정 가이드 리포트) 순서로 실행합니다. Astro 템플릿 프로젝트에서는 /a11y:audit을 씁니다'
argument-hint: '[경로·글롭...] [--device=pc|mo|ios] [--static-only] [--screenshots] [--overwrite] [--root=폴더] [--base-url=주소] [--out=폴더] [--max=N] [--exclude=글롭]'
allowed-tools:
  [
    'Agent',
    'SendMessage',
    'AskUserQuestion',
    'Read',
    'Glob',
    'Grep',
    'Bash(curl:*)',
    'Bash(date:*)',
    'Bash(echo:*)',
    'Bash(test:*)',
    'Bash(git rev-parse:*)',
    'Bash(git status:*)',
    'Bash(git diff:*)',
    'Bash(rm -rf .playwright-mcp)',
  ]
---

# Claude 명령어: A11y Audit (정적 HTML)

프레임워크 없는 정적 HTML 저장소용 웹접근성 감사 파이프라인. `a11y-html-reviewer` 서브에이전트가 WCAG 2.2 AA + KWCAG 2.2 기준으로 검사해 findings JSON을 만들고, `a11y-html-reporter` 서브에이전트가 그것을 수정 가이드 리포트로 작성합니다.

프로젝트에 자체 감사 커맨드가 있으면(`.claude/commands/a11y/audit.md` — Astro 템플릿에서 만든 프로젝트) 이 커맨드 대신 `/a11y:audit`을 씁니다. 이 커맨드를 실행했는데 그 파일이 있으면 그 사실을 알리고 중단합니다.

## 사용법

```
/a11y:audit-html                                  # git에서 작업 중인(없으면 마지막 커밋의) .html
/a11y:audit-html mobile/pay/card.html             # 페이지 하나
/a11y:audit-html "enterprise/html/한국어/PC/*.html" # 글롭(한글·공백 경로는 따옴표)
/a11y:audit-html simplestore/html --max=12        # 폴더 — 한 번에 검사할 페이지 수(기본 8)
/a11y:audit-html css/common.css                   # CSS·JS → 그 파일을 쓰는 페이지 최대 3개
/a11y:audit-html card.html --device=ios           # iOS(WebKit · iPhone 15) 프로필만. pc · mo도 같다
/a11y:audit-html card.html --static-only          # 서버·브라우저 없이 정적 분석만
/a11y:audit-html card.html --out=../a11y-reports  # 리포트를 저장소 밖에 저장(기본 docs/a11y/)
/a11y:audit-html card.html --base-url=http://localhost:8080   # 이미 떠 있는 서버로 검사
```

페이지마다 **대상 기기**를 정해 그 프로필에서만 검사한다 — 뷰포트 메타가 없는 페이지는 PC(1280×800)만, 모바일 경로의 페이지는 모바일(390×844·Android Chrome 에뮬레이션)과 iOS(iPhone 15·WebKit 엔진), 그 밖에는 셋 다. 저장소의 규칙(기기별 경로·검사 제외 선택자·스크린리더 매트릭스·결정된 예외)은 인자로 주지 않는다 — reviewer가 루트 `CLAUDE.md`·`docs/a11y/project.md`의 "접근성 검토 사실" 절에서 읽는다(양식은 `~/.claude/a11y/README.md`).

## 컨텍스트

- 오늘 날짜: !`date +%Y-%m-%d`
- git 최상위: !`git rev-parse --show-toplevel 2>/dev/null || echo "git 저장소 아님"`
- 감사용 서버(4310): !`curl -s -m 2 http://127.0.0.1:4310/__a11y__/ping || echo down`
- 감사 전 `.playwright-mcp` 폴더: !`test -d .playwright-mcp && echo 있음 || echo 없음`
- 인자: $ARGUMENTS

## 프로세스

1. **인자 파싱**: 인자를 공백으로 나눈다(따옴표 안의 공백은 한 인자). `--`로 시작하면 옵션, 아니면 대상 경로·글롭이다.
   - `--device`의 값이 `pc`·`mo`·`ios`가 아니면, `--max`가 1 이상의 정수가 아니면, `--base-url`이 `http://localhost`·`http://127.0.0.1`로 시작하지 않으면 즉시 중단하고 안내한다(외부 사이트는 검사하지 않는다).
   - **서빙 루트**: `--root`, 없으면 컨텍스트의 git 최상위, git 저장소가 아니면 작업 폴더. 상대 경로 자산(`../css/…`)이 풀리도록 저장소 루트를 쓴다.
   - **저장 폴더**: `--out`, 없으면 `<서빙 루트>/docs/a11y/`.
2. **대상 확정**(이 커맨드가 한다 — reviewer는 받은 목록만 검사한다):
   - 경로가 파일이면 그대로, 폴더면 `<폴더>/**/*.html`, 글롭이면 Glob으로 푼다. `.html`·`.htm`만 남긴다.
   - 경로가 `.css`·`.scss`·`.js`면 Grep으로 그 파일 이름을 `<link>`·`<script>`에서 참조하는 HTML을 찾아 최대 3개를 대상으로 삼는다(같은 폴더·가까운 폴더 우선). 하나도 없으면 중단하고 알린다.
   - 경로가 없으면 `git status --porcelain`의 변경·추가된 `.html`, 그것도 없으면 `git diff --name-only HEAD~1 HEAD`의 `.html`. 둘 다 없으면 **AskUserQuestion으로 어느 페이지를 검사할지 묻는다** — 저장소 전체를 추측으로 돌지 않는다.
   - `--exclude` 글롭, `node_modules`·`.git`·`.playwright-mcp` 아래, 삭제된 파일은 뺀다. 없는 경로가 있으면 즉시 중단하고 안내한다.
   - 대상이 `--max`(기본 8)를 넘으면 앞에서부터 그 수만 넘기고, 나머지는 결과 보고에 "미검사 n개 — 이어서 검사하려면 …"으로 경로와 함께 알린다. 한 번에 많이 돌리면 reviewer의 턴 예산이 모자라 낭독·위젯 검사가 생략된다.
3. **서버 힌트**: 컨텍스트의 감사용 서버 응답이 JSON이면 "4310 포트에 감사용 서버 응답 — root=<값>. 서빙 루트와 같으면 재사용하고 종료하지 말 것"을, `down`이면 "4310 응답 없음 — `node ~/.claude/a11y/serve.mjs`로 직접 기동"을 reviewer 프롬프트에 넣는다. `--base-url`이 있으면 "<주소> 사용 — 종료하지 말 것"을 넣는다. 이 커맨드는 서버를 직접 띄우지 않는다.
4. **검토 실행**: `Agent` 도구로 `subagent_type: "a11y-html-reviewer"`를 호출한다. 프롬프트는 아래 템플릿을 그대로 채운다.

   ```
   정적 HTML 접근성 검토를 수행하라.
   - 대상(서빙 루트 기준 상대 경로): <파일 목록 — 한 줄에 하나>
   - 서빙 루트: <절대 경로>
   - 옵션: <--static-only · --screenshots · --base-url=… 중 받은 것, 없으면 "없음">
   - 기기: <"페이지별 판정"(기본) 또는 --device의 값 하나>
   - 오늘 날짜: <YYYY-MM-DD>
   - 서버: <힌트>
   - 프로젝트 사실 문서: <서빙 루트의 CLAUDE.md·docs/a11y/project.md 중 있는 것, 없으면 "없음(기본값으로 검사)">
   최종 메시지는 요약 3줄 + ```json 블록 하나(schemaVersion 3, findings 배열 포함)만 반환하라.
   ```

5. **결과 검증**: 반환 메시지에 ```json 블록이 있고, 그 안에 `"schemaVersion": 3` 과 `"findings": [` 와 `"profiles": [` 가 있는지 확인한다. 없으면 `SendMessage`로 같은 reviewer 에이전트에 "스키마대로 JSON 블록만 다시 출력하라"고 한 번 요청한다. 그래도 형식이 맞지 않으면 파이프라인을 중단하고 reviewer 원문을 그대로 사용자에게 보여준다.
6. **리포트 작성**: `Agent` 도구로 `subagent_type: "a11y-html-reporter"`를 호출한다.

   ```
   아래 findings JSON으로 접근성 리포트를 작성하라.
   - 오늘 날짜: <YYYY-MM-DD>
   - 덮어쓰기: <--overwrite 있으면 "예", 없으면 "아니오">
   - 저장 폴더: <절대 경로> (파일명 규칙은 에이전트 정의를 따른다)
   - 서빙 루트: <절대 경로>

   <reviewer가 반환한 json 블록 원문>
   ```

7. **정리**: 컨텍스트의 감사 전 `.playwright-mcp`가 "없음"이었는데 지금 작업 폴더에 그 폴더가 생겼으면 `rm -rf .playwright-mcp`로 지운다(브라우저 도구가 남긴 스냅샷이다). 감사 전에 "있음"이었으면 건드리지 않는다.
8. **결과 보고**: 사용자에게 다음을 출력한다(용어는 `a11y-html-reporter.md`의 표기 맵 — 영어 값을 그대로 내지 않는다).
   - 리포트 저장 경로
   - 검사한 페이지 수와 페이지별 대상 기기(`meta.urlDevices` — "PC만 n · 모바일·iOS n · 셋 다 n"), 미검사로 남긴 대상(있을 때)
   - 심각도별 건수(치명적 / 심각 / 보통 / 경미 / 확인 필요)
   - 기기별 건수(PC n · 모바일(Android) n · iOS(WebKit) n — `summary.byDevice`에 있는 기기만)와 프로필의 상태(`meta.profiles` — 모바일은 "터치·모바일 UA 에뮬레이션" 또는 "화면 크기만", iOS는 `engine` 값 또는 "생략 — <경고의 사유>")
   - 치명적·심각 상위 3건 `[ID] 제목 — 파일:라인`
   - 검사 범위: KWCAG 2.2 33항목 중 통과/미달/확인 필요/해당 없음 n/n/n/n(`summary.coverage`)
   - 지난 감사 대비: 신규 n · 해소 n · 유지 n(리포트 1절 — 비교 대상이 없으면 "비교 대상 없음")
   - 위젯 플로우: 탐지 n · 조작 n(`meta.widgets`), axe-core 버전과 출처(`meta.axe` — "4.14.0 · 로컬 사본" 또는 "CDN", null이면 "미실행, 폴백")
   - 실기 확인 항목 수와 "리포트 8절의 실기 열을 기기에서 채워야 끝난다" 한 줄
   - `meta.warnings` 내용(있을 때)

## 실패 처리

- reviewer가 `meta.mode = "static-only"`로 돌아오면(서버 기동 실패, Playwright MCP 미연결) 파이프라인은 계속 진행한다. 결과 보고에 "동적 검사가 생략됨. `/mcp`에서 playwright 연결과 `~/.claude/a11y/serve.mjs`를 확인한 뒤 재실행 권장"을 덧붙인다.
- `--device`로 빼지 않았고 모바일 대상 페이지가 있는데 `meta.profiles`에 `ios`가 없으면 파이프라인은 계속 진행하고, 결과 보고에 "iOS(WebKit) 프로필이 생략됨 — `/mcp`에서 `playwright-ios` 서버 연결을 확인하고, 브라우저가 없다는 오류였다면 `npx -y -p @playwright/mcp@0.0.86 playwright install webkit`을 한 번 실행한 뒤 `--device=ios`로 재실행 권장"을 덧붙인다.
- reporter가 "findings JSON 형식 오류"를 돌려주면 5단계의 재요청을 한 번 더 시도한 뒤 중단한다.
- reporter의 파일 쓰기가 실패하면 리포트 본문을 그대로 출력해 사용자가 직접 저장할 수 있게 한다.
- 어느 단계에서 중단하든 7단계(정리)는 한다. reviewer가 직접 띄운 서버(`devServer.state = "started"`)가 남아 있으면 그 pid를 사용자에게 알린다.

## 참고사항

- 두 서브에이전트는 서로 호출하지 않는다. 이 커맨드가 메인 세션에서 순서대로 호출하고 JSON을 넘긴다.
- reviewer는 소스를 수정하지 않고, reporter는 저장 폴더 아래 파일 하나만 만든다. 리포트를 저장소에 남기지 않으려면 `--out`으로 밖의 폴더를 준다.
- **서버**: `file://`로는 검사하지 않는다. reviewer가 `~/.claude/a11y/serve.mjs`(Node 내장 모듈만 쓰는 정적 서버)를 서빙 루트로 띄운다 — `127.0.0.1`에만 열리고(같은 네트워크의 다른 PC에서 못 본다), 문자셋 헤더를 붙이지 않아 EUC-KR 페이지가 그대로 보이며, 끝나면 자기가 띄운 것만 종료한다. 포트는 4310(쓰이고 있으면 4319까지). 서버 사이드 인클루드·PHP 등은 처리하지 않는다 — 그런 페이지는 개발 서버를 띄워 `--base-url`로 검사한다.
- **기기 프로필**: 모바일은 `playwright` 서버의 `browser_run_code_unsafe`로 터치·모바일 UA·화면 배율을 흉내 낸다(Chromium). iOS는 별도 MCP 서버 `playwright-ios`(`@playwright/mcp` 0.0.86 · WebKit 엔진 · iPhone 15 기기 설정)에서 돌고, axe·모바일 실측·가로 방향·iOS 전용 실측(입력란 16px 미만·안전 영역·목록 시맨틱)만 잰다. 데스크톱에서 도는 WebKit이라 실제 iOS Safari·VoiceOver는 아니다 — 실제 기기의 화면 키보드·안전 영역·OS 글자 크기와 iOS에서 갈리는 동작은 리포트 8절의 실기 항목으로 나온다.
- **규칙 엔진**: axe-core 4.14.0은 `~/.claude/a11y/vendor/axe-core/`의 로컬 사본을 감사용 서버가 같은 출처(`/__a11y__/axe-core/`)로 내려준다(`--base-url`이면 CDN). `@guidepup/virtual-screen-reader` 0.33.0(가상 스크린리더)은 CDN(jsdelivr)에서 받는다. 못 받으면 reviewer가 각각 자체 색 대비 스크립트·접근성 트리 폴백으로 돌아가고 `meta.warnings`에 남긴다.
- 위젯 플로우(아코디언·모달·탭·콤보박스·폼·호버)는 DOM의 role·aria 속성으로 찾아 실제로 열고 닫으며 판정한다 — role·aria가 없는 레이어·플러그인 위젯은 자동 조작 대상이 아니고 실기 항목으로 남는다. 다른 호스트로 제출되는 폼, 결제·인증 버튼은 누르지 않는다.
- 스크린리더 판정은 브라우저 안의 가상 스크린리더까지다. 실기 확인의 기본 조합은 iOS VoiceOver + Safari · Android TalkBack + Chrome · Windows 센스리더 + Chrome/Edge이고, 프로젝트 문서의 "스크린리더 매트릭스"로 바꾼다.
- 같은 날 재실행하면 `-2`, `-3` 접미사로 새 리포트가 생긴다. 덮어쓰려면 `--overwrite`.
- 에이전트 정의는 Astro 템플릿판에서 파생했다. 버전 갱신·두 판 동기화 절차는 `~/.claude/a11y/README.md`.
