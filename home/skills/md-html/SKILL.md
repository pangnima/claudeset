---
name: md-html
description: 마크다운(.md) 파일을 항상 같은 모양의 HTML 한 파일로 바꿉니다(CSS·JS 인라인, 외부 요청 없음, 인쇄용 A4 스타일 포함). 접근성 감사 리포트(*-a11y-report.md)면 요약 카드·심각도 배지·수정 전/후 비교가 붙습니다. 사용자가 md를 HTML로 바꿔 달라고 하거나 리포트를 외부에 전달할 HTML을 요청했을 때만 씁니다. 감사 뒤에 스스로 실행하지 않습니다.
argument-hint: '[파일.md] [--out=경로] [--profile=auto|a11y|doc] [--strict] [--force]'
allowed-tools: Bash(node "${CLAUDE_SKILL_DIR}/scripts/md-html.mjs" *)
---

# md-html — 마크다운을 HTML 한 파일로

변환은 스크립트가 합니다. HTML을 직접 쓰거나 고치지 않습니다(같은 md에서 늘 같은 파일이 나와야 합니다).

## 실행

Bash 도구로 아래 명령을 그대로 실행합니다. 인자는 사용자가 준 것을 그대로 붙입니다.

```bash
node "${CLAUDE_SKILL_DIR}/scripts/md-html.mjs" $ARGUMENTS
```

- 파일을 주지 않으면 현재 폴더의 `docs/a11y/*-a11y-report*.md` 가운데 이름순 마지막 파일을 바꿉니다.
- 결과는 md 옆에 같은 이름의 `.html`로 생깁니다(`--out=`으로 바꿀 수 있습니다).
- `--profile=doc`은 리포트 꾸밈 없이 문서 스타일로만, `--strict`는 경고가 있으면 실패로 끝냅니다.

## 보고

스크립트가 출력한 것만 전합니다.

1. 만든 파일의 경로
2. 적용된 스타일(접근성 리포트 / 일반 문서)
3. 경고가 있으면 그 줄을 그대로 — 경고는 원문 md의 문제이므로 HTML을 고치지 말고 md의 해당 줄을 안내합니다.

## 하지 않는 것

- 만든 HTML을 읽어 내용을 요약하거나 손으로 고치지 않습니다. 모양을 바꾸려면 `assets/`의 CSS를, 꾸밈 규칙을 바꾸려면 `scripts/lib/profile-a11y.mjs`를 고칩니다(`README.md`).
- "이미 있는 파일이고 md-html이 만든 것이 아닙니다"로 끝나면(종료 코드 1) 덮어쓰지 말고 사용자에게 `--force`나 `--out=`을 물어봅니다. 종료 코드 2는 `--strict`에서 경고가 있었다는 뜻이고 파일은 만들어져 있습니다.
- PDF는 만들지 않습니다. 브라우저에서 인쇄(Ctrl+P)하면 A4에 맞춰 나옵니다.
