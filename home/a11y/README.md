# 접근성 감사 (전역 · 정적 HTML판)

프레임워크 없는 정적 HTML 저장소에서 쓰는 웹접근성 감사 도구입니다. Astro 템플릿의 `/a11y:audit`에서 파생했고, 기준(WCAG 2.2 AA + KWCAG 2.2 33항목)·검사 스크립트·결과 형식은 두 판이 같습니다.

| 무엇 | Astro 템플릿판 | 전역 HTML판 |
|---|---|---|
| 커맨드 | `/a11y:audit` | `/a11y:audit-html` |
| 검토 에이전트 | `a11y-reviewer` | `a11y-html-reviewer` |
| 리포트 에이전트 | `a11y-reporter` | `a11y-html-reporter` |
| 위치 | 프로젝트의 `.claude/` | `~/.claude/` |
| 서버 | `astro dev` | `serve.mjs`(이 폴더) |
| axe-core 로컬 사본 | 프로젝트 devDependency | `vendor/axe-core/`(이 폴더) |

Astro 템플릿으로 만든 프로젝트에서는 그 프로젝트의 `/a11y:audit`을 쓰고, 그 밖의 정적 HTML 저장소에서는 `/a11y:audit-html`을 씁니다.

## 구성

```
~/.claude/
  agents/a11y-html-reviewer.md     검사(정적 분석 + 브라우저 실측) → findings JSON
  agents/a11y-html-reporter.md     findings JSON → 수정 가이드 리포트(마크다운)
  commands/a11y/audit-html.md      /a11y:audit-html — 대상 확정 → reviewer → reporter → 정리
  a11y/serve.mjs                   감사용 정적 서버(127.0.0.1 전용, Node 내장 모듈만)
  a11y/vendor/axe-core/            axe-core 4.14.0 (axe.min.js · locales/ko.json · LICENSE)
  a11y/check-sync.mjs              두 판이 어긋났는지 대조
  a11y/README.md                   이 문서
```

## 처음 한 번

1. **iOS 프로필용 MCP 서버** — 사용자 범위에 등록돼 있어야 합니다(`/mcp`에 `playwright-ios`).

   ```
   claude mcp add playwright-ios -s user -- npx -y @playwright/mcp@0.0.86 --browser webkit --device "iPhone 15" --isolated --headless
   ```

2. **WebKit 브라우저** — 서버와 브라우저 빌드가 짝이 맞아야 뜹니다. 서버 버전과 같은 버전으로 설치합니다.

   ```
   npx -y -p @playwright/mcp@0.0.86 playwright install webkit
   ```

   이 명령은 같은 폴더(`%LOCALAPPDATA%\ms-playwright`)의 쓰지 않는 Chromium 빌드를 정리할 수 있습니다. PC·모바일 프로필의 `playwright` 서버는 설치된 Chrome을 쓰므로 영향이 없습니다.

3. **권한** — `~/.claude/settings.json`의 `permissions.allow`에 `mcp__playwright`·`mcp__playwright-ios`.

둘 중 하나가 없으면 감사는 iOS 프로필만 건너뛰고 경고를 남깁니다(PC·모바일 검사와 iOS 실기 항목은 그대로 나옵니다).

## 사용법

```
/a11y:audit-html                         # git에서 작업 중인(없으면 마지막 커밋의) .html
/a11y:audit-html mobile/pay/card.html    # 페이지 하나
/a11y:audit-html "pc/**/*.html" --max=12 # 글롭. 한 번에 검사할 수(기본 8)
/a11y:audit-html card.html --device=ios  # 한 기기만(pc · mo · ios)
/a11y:audit-html card.html --out=../reports   # 리포트를 저장소 밖에
```

전체 옵션과 흐름은 `commands/a11y/audit-html.md`에 있습니다.

- 페이지마다 대상 기기를 정합니다 — 뷰포트 메타가 없으면 PC만, 모바일 경로면 모바일(Android)과 iOS, 그 밖에는 셋 다.
- 리포트는 기본으로 `<저장소>/docs/a11y/YYYY-MM-DD-a11y-report.md`에 생깁니다.
- 서버를 직접 띄워 두고 싶으면 `node ~/.claude/a11y/serve.mjs --root <저장소 루트>`. 감사가 `/__a11y__/ping`으로 알아보고 재사용합니다(감사는 자기가 띄운 서버만 종료합니다).

## 프로젝트 사실 문서 (선택)

저장소 루트의 `CLAUDE.md` 또는 `docs/a11y/project.md`에 아래 절을 두면 reviewer가 기본값 대신 읽습니다. 필요한 항목만 적습니다 — 굵은 이름은 그대로 써야 합니다.

```markdown
## 접근성 검토 사실

- **기기별 경로 규칙** — `**/PC/**` → pc · `**/mobile/**`, `**/m/**` → mo, ios · 그 밖 → 자동 판정
- **기기 전환** — (같은 URL을 쿼리로 가를 때만) `?device=pc|mo`, 기준 뷰포트 PC 1280×800 · MO 390×844
- **한 페이지 안의 화면 목록** — `/pay/order.html?step=1|2|3` — 페이지 이동 없이 전환하는 화면
- **검사 제외 선택자** — `.debug-panel`, `.pub-guide` — 개발 중에만 주입되고 운영에는 없는 요소
- **결정된 예외** — 1.4.4 확대 제한 유지 (2026-12-02 결정됨 — 결제 키패드 오입력 방지, 담당 OOO)
- **스크린리더 매트릭스** — iOS VoiceOver + Safari · Android TalkBack + Chrome · Windows 센스리더 + Chrome/Edge
- **실기 대상 위젯** — 카드사 선택 바텀시트 · 약관 전체 동의 체크박스 · 인증번호 타이머
```

- 매트릭스를 적지 않으면 위의 세 조합이 기본입니다.
- 결정된 예외는 날짜와 "결정됨"이 있어야 인정됩니다 — finding이 아니라 통과 항목에 "프로젝트 결정"으로 인용됩니다.

## 두 판 동기화

Astro판이 원본이고 HTML판이 파생입니다. 공통 부분(스크립트·매핑표·심각도·출력 스키마·리포트 형식)은 **Astro판에서 먼저 고치고** 같은 변경을 HTML판에 옮깁니다.

```
node ~/.claude/a11y/check-sync.mjs <astroTemplate 폴더>
```

- `같음` — 두 판이 같다. `의도` — 다르게 두기로 한 곳(소스 위치 조회 스크립트, axe의 `LOCAL` 줄, HTML판에만 있는 검사 제외 스크립트). `다름` — 맞춰야 할 곳과 처음 달라지는 줄.
- HTML판에만 있는 부분(머리말·페이지 골격 확인·정적 HTML 특화 체크·1단계·서버 결정·소스 위치 조회)은 HTML판에서 직접 고칩니다.
- 의도된 차이를 늘릴 때는 `check-sync.mjs` 맨 위의 목록에 더합니다.
- 결과 형식을 바꾸면 `schemaVersion`을 올리고 reviewer·reporter·커맨드의 검증 문구를 두 판 모두 고칩니다.
- 리포트(마크다운)의 형식 — 절 제목·표 머리·`수정 전`/`수정 후` 같은 굵은 머리말 — 을 바꾸면 전달용 HTML 변환기 `~/.claude/skills/md-html/`의 `scripts/lib/profile-a11y.mjs`와 `test/fixtures/`도 봅니다. 맞추지 않아도 내용은 그대로 나오고 꾸밈만 빠집니다.

## 버전 갱신

| 무엇 | 지금 | 올리는 법 |
|---|---|---|
| axe-core | 4.14.0 | 빈 폴더에서 `npm pack axe-core@<버전>` → 풀어서 `axe.min.js`·`locales/ko.json`·`LICENSE`·`package.json`을 `vendor/axe-core/`에 덮어쓴다. reviewer의 `VER`, 버전 표, 커맨드 참고사항을 고친다(Astro판은 `package.json`의 devDependency도) |
| Playwright MCP(iOS) | 0.0.86 · WebKit 27.2 | `claude mcp remove playwright-ios -s user` → 새 버전으로 다시 `claude mcp add …` → `npx -y -p @playwright/mcp@<버전> playwright install webkit`. reviewer k항의 설치 명령과 버전 표, 커맨드, 이 문서를 고친다(Astro판은 `.mcp.json`도) |
| 가상 스크린리더 | 0.33.0 (CDN) | reviewer의 import 주소와 공개 API 목록 |

올린 뒤에는 페이지 하나를 감사해 `meta.axe.version`·`meta.axe.source`·`meta.profiles`의 `engine`이 기대한 값인지 봅니다.

## 한계

- iOS 프로필은 데스크톱에서 도는 Playwright WebKit입니다 — 실제 iOS Safari·VoiceOver·화면 키보드·안전 영역·주소창 접힘은 재지 못하고, 리포트 8절의 실기 항목으로 넘깁니다.
- 모바일(Android) 프로필은 데스크톱 Chrome의 에뮬레이션입니다.
- role·aria가 없는 레이어·플러그인 위젯은 자동으로 열고 닫지 못합니다(키보드 도달 여부만 판정).
- 서버 사이드 인클루드·PHP·JSP는 처리하지 않습니다 — 개발 서버를 띄워 `--base-url`로 검사합니다.
- 다른 호스트로 제출되는 폼, 결제·인증 버튼은 누르지 않습니다.
