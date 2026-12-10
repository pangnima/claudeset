# claude-config

Claude Code 전역 설정(`~/.claude`)에서 직접 만든 것만 모아 여러 PC가 같이 쓰는 저장소입니다.

## 들어 있는 것

| 경로 | 내용 |
|---|---|
| `home/CLAUDE.md` | 전역 규칙 |
| `home/settings.json` | 권한·플러그인(figma, impeccable)·언어·테마 |
| `home/commands/` | `/git:*`, `/a11y:audit-html` |
| `home/agents/` | `a11y-html-reviewer`, `a11y-html-reporter` |
| `home/skills/md-html/` | md → HTML 변환 스킬 |
| `home/a11y/` | 감사 커맨드가 쓰는 서버·axe-core 사본(`~/.claude/a11y/…` 경로로 참조됨) |
| `mcp-servers.json` | 사용자 범위 MCP 서버 6개(비밀값은 `<SET-ME>`) |

관리 대상 목록은 `scripts/sync.mjs`의 `MANAGED` 한 곳입니다. 새 스킬 폴더를 만들면 거기에 더합니다.

**넣지 않는 것** — `.credentials.json`(로그인), `history.jsonl`·`projects/`·`sessions/`(대화 기록·메모리), `plugins/`(캐시), `~/.claude.json` 전체(계정 상태).

## 새 PC에 설치

Node.js와 Claude Code가 깔려 있어야 합니다.

```powershell
git clone <저장소 주소> D:\workspace\claude-config
cd D:\workspace\claude-config
node scripts/sync.mjs install --dry-run   # 무엇이 바뀌는지 먼저 보기
node scripts/sync.mjs install             # 덮어쓰는 파일은 ~/.claude/backups/ 에 백업
# Claude Code를 모두 닫고
node scripts/sync.mjs mcp-install         # ~/.claude.json 에 MCP 서버 등록(있는 이름은 건너뜀)
```

그다음 `claude`를 열어 로그인하고 확인합니다.

- `/mcp` — supabase 등 OAuth 서버는 여기서 인증
- `/plugin` — figma·impeccable 플러그인이 자동으로 안 깔렸으면 여기서 설치
- figma-desktop은 그 PC에 Figma 데스크톱 앱이 켜져 있어야 붙습니다.

비밀값이 필요한 MCP 서버가 생기면 `mcp-servers.json`을 `mcp-servers.local.json`으로 복사해 `<SET-ME>`를 채웁니다(커밋 안 됨 — `.gitignore`). `mcp-install`은 그 파일을 먼저 읽습니다.

## 고친 것을 다른 PC로

```powershell
# 고친 PC
node scripts/sync.mjs export        # ~/.claude → home/
node scripts/sync.mjs mcp-export    # MCP 서버를 바꿨으면
git add -A; git commit -m "..."; git push

# 받는 PC
git pull
node scripts/sync.mjs install
```

`export`는 `~/.claude`에서 지운 파일을 저장소에서도 지웁니다. `install`은 `~/.claude`에만 있는 파일을 지우지 않습니다.

## 메모리를 옮기려면

프로젝트 메모리는 `~/.claude/projects/<프로젝트 경로를 바꾼 이름>/memory/`에 있고, 폴더 이름이 프로젝트의 절대 경로에서 나옵니다(예: `D:\workspace\00_payment_gateway` → `D--workspace-00-payment-gateway`). 새 PC에서도 같은 경로에 프로젝트를 두고 그 `memory` 폴더만 손으로 복사합니다. 대화 기록이 섞인 폴더라 이 저장소에는 넣지 않았습니다.
