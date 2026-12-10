# 전역 규칙

## 작업 계획
- 사용자가 "plan_task: ..."로 요청하면 (예전 shrimp-task-manager 사용 습관) Plan 모드로 계획을 세운다. shrimp-task-manager는 제거됨.
- 계획 승인 후 실행 단계는 내장 할 일 목록(Tasks)으로 진행 상황을 관리하고, 마지막에 검증 결과를 보고한다.

## Git 커밋
- 사용자가 커밋을 요청하면("커밋해줘", "커밋 해", "commit" 등) 직접 `git commit`을 실행하지 말고 항상 `git:commit` 커맨드(`~/.claude/commands/git/commit.md`)의 규칙으로 처리한다.
- 커밋 메시지 형식: `[NHNKCP-UI팀/<번호>] <이모지> <타입>: <설명>`
- PR 제목도 같은 말머리를 붙인다: `[NHNKCP-UI팀/<번호>] <이모지> <타입>: <설명>` (`git:pr` 커맨드 규칙)
- 말머리 번호는 업무 요청 번호다. 추측하지 말고, 사용자가 알려주지 않았으면 물어본 뒤 커밋한다.
- 프로젝트에 자체 커밋 규칙이 있으면(프로젝트의 `CLAUDE.md`·`.claude/commands/git/commit.md`·commitlint 설정) 그쪽이 우선이다. 위의 `[NHNKCP-UI팀/<번호>]` 말머리는 그런 규칙이 없는 저장소에 쓴다. (예: astroTemplate은 `타입(스코프): 요약` 형식을 commitlint가 강제한다)

## 접근성 점검
- 접근성 점검·감사 요청은 프로젝트에 `/a11y:audit`(`.claude/commands/a11y/audit.md` — Astro 템플릿 프로젝트)이 있으면 그것으로, 그 밖의 정적 HTML 저장소는 전역 `/a11y:audit-html`로 처리한다.
- 전역판의 구성·동기화·버전 갱신 절차는 `~/.claude/a11y/README.md`에 있다. 공통 부분은 Astro판(원본)을 먼저 고치고 `node ~/.claude/a11y/check-sync.mjs <astroTemplate 폴더>`로 대조한다.
