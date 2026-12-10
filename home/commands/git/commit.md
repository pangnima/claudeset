---
description: '[NHNKCP-UI팀/번호] 말머리 + 이모지 컨벤셔널 커밋 메시지로 커밋을 생성합니다. 사용자가 "커밋해줘", "커밋 해", "커밋 부탁", "commit" 등 커밋을 요청하면 직접 git commit을 실행하지 말고 반드시 이 커맨드를 사용합니다.'
argument-hint: '[업무번호 | 팀명/번호]'
allowed-tools:
  [
    'Bash(git add:*)',
    'Bash(git status:*)',
    'Bash(git commit:*)',
    'Bash(git diff:*)',
    'Bash(git log:*)',
  ]
---

# Claude 명령어: Commit

이모지와 컨벤셔널 커밋 메시지로 잘 포맷된 커밋을 생성합니다.

## 사용법

```
/git:commit 835                          # 말머리 [NHNKCP-UI팀/835]
/git:commit UI팀-디자인-퍼블리싱파트/178   # 다른 팀 말머리: [UI팀-디자인-퍼블리싱파트/178]
/git:commit                              # 번호 없이 실행 → 번호 확인 절차 진행
```

인자: $ARGUMENTS

## 프로세스

1. **말머리 번호 확정** (아래 "말머리 규칙" 참고)
2. 스테이지된 파일 확인, 스테이지된 파일이 있으면 해당 파일만 커밋
3. 여러 논리적 변경사항에 대한 diff 분석
4. 필요시 분할 제안 (분할된 커밋에도 같은 말머리 사용, 다른 작업이면 번호 다시 확인)
5. 말머리 + 이모지 컨벤셔널 포맷으로 커밋 생성

## 커밋 포맷

`[NHNKCP-UI팀/<번호>] <이모지> <타입>: <설명>`

예시:

```
[NHNKCP-UI팀/835] 💄 style: simplestore 컴포넌트 가이드 페이지 개편
[NHNKCP-UI팀/812] ✨ feat: 브릿지 결제수단에 로켓페이 추가
[NHNKCP-UI팀/828] 🔧 chore: dist 빌드 결과물 git 관리 추가
```

## 말머리 규칙

번호는 업무 요청(티켓) 번호이며 순차 증가값이 아니다. **추측해서 붙이지 않는다.**

1. 인자가 숫자만 있으면 → `[NHNKCP-UI팀/<숫자>]`
2. 인자에 `/`가 포함되면 (예: `UI팀-디자인-퍼블리싱파트/178`) → 그대로 `[<인자>]`
3. 인자가 없으면:
   - 현재 브랜치명에 번호가 있으면 (예: `feature/835-...`) 그 번호를 후보로 제시
   - `git log --format=%s -20`에서 최근 사용한 말머리 번호들을 후보로 제시
   - 사용자에게 번호를 물어보고 확정한 뒤 진행 (말머리 없이 커밋하라고 명시하면 생략)
4. 말머리와 이모지 사이에는 공백 한 칸 (`[NHNKCP-UI팀/835] 💄 style: ...`)

**타입:**

- `feat`: 새로운 기능
- `fix`: 버그 수정
- `docs`: 문서화
- `style`: 포맷팅
- `refactor`: 코드 리팩토링
- `perf`: 성능 개선
- `test`: 테스트
- `chore`: 빌드/도구

**규칙:**

- 명령형 어조 ("추가" not "추가됨")
- 첫 줄은 말머리를 제외하고 72자 미만
- 원자적 커밋 (단일 목적)
- 관련 없는 변경사항 분할

## 이모지 맵

✨ feat | 🐛 fix | 📝 docs | 💄 style | ♻️ refactor | ⚡ perf | ✅ test | 🔧 chore | 🚀 ci | 🚨 warnings | 🔒️ security | 🚚 move | 🏗️ architecture | ➕ add-dep | ➖ remove-dep | 🌱 seed | 🧑‍💻 dx | 🏷️ types | 👔 business | 🚸 ux | 🩹 minor-fix | 🥅 errors | 🔥 remove | 🎨 structure | 🚑️ hotfix | 🎉 init | 🔖 release | 🚧 wip | 💚 ci-fix | 📌 pin-deps | 👷 ci-build | 📈 analytics | ✏️ typos | ⏪️ revert | 📄 license | 💥 breaking | 🍱 assets | ♿️ accessibility | 💡 comments | 🗃️ db | 🔊 logs | 🔇 remove-logs | 🙈 gitignore | 📸 snapshots | ⚗️ experiment | 🚩 flags | 💫 animations | ⚰️ dead-code | 🦺 validation | ✈️ offline

## 분할 기준

다른 관심사 | 혼합된 타입 | 파일 패턴 | 큰 변경사항

## 참고사항

- 말머리 번호가 확정되기 전에는 커밋하지 않음
- 스테이지된 파일이 있으면 해당 파일만 커밋
- 분할 제안을 위한 diff 분석
- **커밋에 Claude 서명 절대 추가하지 않음**
