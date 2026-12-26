# 프로젝트 공통 에이전트 지침

## 이 fork의 목적

이 저장소는 [patch-gg/pixelfx](https://github.com/patch-gg/pixelfx)(MIT)의 fork입니다. 목적은 하나입니다. **사용자의 게임 Wildgrave의 쿼터뷰 화면에 바로 쓸 수 있는 픽셀 효과를 만드는 것**입니다.

원본 효과는 옆에서 보는 화면 기준입니다(바닥은 가로선, 방향은 오른쪽 하나). 그대로 쓰면 바닥, 방향, 앞뒤가 게임과 어긋납니다. 그래서 이 저장소에서 효과를 만들거나 고쳐 달라는 요청은, 시점이 적혀 있지 않아도 **쿼터뷰로 이해합니다.**

사용자에게는 공손하고 간결한 한국어로 핵심부터 보고합니다. 코드 식별자는 영어로 씁니다.

## 확정한 것 (사용자 결정, 2026-12-25)

- **그림의 규격:** 불투명한 도트만 쓰던 처음 규격으로 돌아가지 않습니다. 만드는 법은 `docs/QUARTER_VIEW.md`의 '빛, 반투명, 여운' 절입니다.
  - 모든 효과에 빛 층을 둡니다. 적 떼에 붙는 상태 효과는 여기까지입니다. 타격 불꽃, 베기, 투사체도 여기까지로 두었습니다 `[제안]`.
  - 스킬, 궁극기, 폭발에는 반투명과 여운을 더합니다. 타격을 알리는 부분의 길이는 그대로 두고 여운까지 1.5~2초 안에 끝냅니다.
  - 반경 2칸이 넘는 바닥 원의 선은 2px입니다.
- **도트:** 그 밖의 선과 점은 화면 1px입니다. 작은 그림을 확대하지 않고 Wildgrave 크기로 그립니다. 위치, 반경, 입자 수 같은 형상 값을 키웁니다. 게임에 쓸 효과만 이렇게 고칩니다.
- **방향:** 베기처럼 몸에 붙는 효과는 8방향, 투사체는 16방향을 모두 따로 뽑습니다. 좌우로 뒤집지 않습니다. 영웅의 검은 늘 오른손이라 뒤집으면 휘두르는 쪽이 몸과 어긋납니다.
- **첫 묶음의 짝, 반경, 색:** `src/iso/`의 기본값대로 확정했습니다. 치유는 금색과 십자 표시, 마법진은 주황입니다.
- **둘째 묶음의 짝과 반경:** `src/iso/`의 기본값대로 확정했습니다.
- **반복:** 상태 효과와 예고는 `loop`, 나머지는 한 번입니다. `rune-circle`은 한 바퀴(0.667초) 돌고 `rune-circle-end`(0.833초)로 이어져 1.5초가 됩니다.
- **팔레트(2026-12-26):** 효과의 본체는 공통 46색 대신 직업·속성마다의 팔레트로 바꿀 예정입니다. 초안은 `src/iso/palettes.js`에 있고 `--palette`로만 씁니다. 사용자가 확정하기 전에는 기본값(46색)을 바꾸거나 모든 효과를 다시 그리지 않습니다. 빛 층은 팔레트의 예외입니다.
- **`status/rage`의 색:** 회색 김이 임시 기본값입니다. 붉은 눈은 영웅 그림 쪽에서 살립니다. 빛 층을 넣은 비교 그림을 보고 사용자가 확정합니다.
- **짝이 없는 효과:** 쓸 곳이 없거나 애매하면 만들지 않고 이유만 보고합니다.
- **순서:** Wildgrave의 시트 변환 도구가 방향 행을 지원하기 전까지는 방향 없는 효과부터 게임에 넘깁니다.

## 하지 않을 것

- 원본의 옆 화면 동작을 바꾸지 않습니다. 쿼터뷰는 `view: "iso"`, `--view iso` 옵션과 새 파일로 추가하고, upstream 파일은 연결 지점만 작게 고칩니다.
- Wildgrave 저장소(`D:\workspace\wildgrave`)를 수정하지 않습니다. 다른 에이전트가 작업하는 곳입니다. 읽기만 하고, 그쪽 Python 도구는 `python -B`로 돌려 결과를 이 저장소의 `.look/`에 씁니다. 고칠 문장이나 기능은 `.handoff/wildgrave.md` 한 곳에 계속 모으고 변경 전후 표로 보고합니다. 전달은 사용자가 합니다. 비공개 저장소의 내용이라 이 파일은 git에 올리지 않습니다.
- patch-gg/pixelfx에 push, PR, 이슈를 만들지 않습니다.
- 배포, Patch 게시, GitHub Actions를 쓰지 않습니다.
- 유료 API, 승인 없는 새 의존성, git worktree를 쓰지 않습니다.
- `LICENSE`, `NOTICE.md`와 파일 안의 저작권 표기를 지우지 않습니다.

## 기준 문서

게임 쪽 숫자와 규칙은 Wildgrave 문서가 기준입니다. 여기에 베껴 두지 않고 필요할 때 읽습니다. 경로는 `D:\workspace\wildgrave\` 아래입니다.

| 알고 싶은 것 | 읽을 곳 |
|---|---|
| 화풍, 바닥 칸, 효과 시트 규격 | `docs/production/ASSET_PIPELINE.md` |
| 대상마다의 팔레트, 밝기의 층, 예약색 | 같은 문서의 '색' 절 |
| 투영을 이렇게 정한 까닭 | `docs/adr/0005-quarter-view-projection.md` |
| 투영 계산과 방향 이름의 차례 | `tools/quarter_view/quarter_view_math.gd` |
| 기사를 찍는 카메라와 무기 각도 | `tools/quarter_view/hero_body.py`, `tools/quarter_view/build_knight.py` |
| 층의 순서, 오라, 효과의 색과 길이, 금지 소재 | `docs/design/feel.md` |
| 화면에서 앞뒤와 범위 표시 | `docs/design/ui.md`의 쿼터뷰 절 |
| 상태 효과 | `docs/design/rules/combat.md` |
| 정한 것의 목록 | `docs/design/decisions.md` |
| 시트 변환 | `.claude/skills/wildgrave-fx-sheet/SKILL.md`, `tools/fx_sheet.py` |
| 게임이 읽는 시트의 필드 | `view/fx_sheet.gd`, `assets/art/fx/*.json` |
| 게임이 직접 그리는 효과 | `tools/build_fx_art.py` |
| 외부 스킬과 pixelfx의 쓰임 | `docs/production/AGENT_TOOLING.md` |
| 시험 장면과 확정된 기사 | `tools/quarter_view/art/`, `reports/quarter_view/compare/` |
| 이미 뽑아 둔 옆 화면 시트 | `.asset-work/fx/` |

## 효과를 만들 때

`skills/pixelfx/SKILL.md`의 맨 앞 쿼터뷰 절에서 시작하고, 만드는 방법은 `docs/QUARTER_VIEW.md`를 따릅니다. `docs/AUTHORING.md`는 옆 화면 효과의 규칙입니다.

## 브랜치와 upstream

- 작업은 `quarter-view`에서 합니다. `main`은 upstream과 같은 상태로만 둡니다.
- 승인받은 작업 단위마다 검증하고 `origin quarter-view`에 커밋·push합니다.
- 공개 저장소이므로 커밋 이메일은 GitHub noreply 주소입니다. 이 저장소의 로컬 git 설정에 넣어 두었습니다.
- upstream을 받아올 때는 `git fetch upstream`과 `git log main..upstream/main`으로 내용을 먼저 보고하고, 승인을 받은 뒤 `main`을 `--ff-only`로 옮기고 `quarter-view`에 merge합니다.

## 검증과 보고

- CI가 없으므로 push 전에 로컬에서 검증하고, 실행한 명령과 결과를 보고에 적습니다. 옆 화면 효과 검사는 `node tools/check.mjs`, 쿼터뷰와 옆 화면 보존 검사는 `node tools/iso.mjs verify`입니다.
- 사용자는 직접 돌려 볼 수 없습니다. 바뀐 효과는 옆 화면 원본과 쿼터뷰 결과를 나란히 놓은 PNG·GIF로, 되도록 Wildgrave 시험 장면의 바닥과 기사 위에 얹어 보여 줍니다.
- 보여 줄 이미지는 `.look/`에 두고(git에 올리지 않음) 절대 경로 마크다운과 폴더 경로를 함께 적습니다.
- 큰 변경은 변경 전후 표로 보고하고, 정해지지 않은 것은 `[제안]`이나 `[보류]`로 표시합니다.

## 현재 상태와 다음 단계

작업마다 이 절을 고칩니다.

- 끝남: 1단계 지침, 2단계 투영 기능과 내보내기, 첫 묶음 7종, 둘째 묶음 11종, `arcane/rune-circle-end`. 19종 모두 확정한 규격으로 다시 그렸습니다.
- 끝남: 팔레트 옵션과 초안 10개 `[제안]`(직업 여덟과 불, 얼음). 그림은 `.look/palettes/`에 있습니다.
- 기다림: 팔레트 초안의 확정. 그 뒤에 효과마다 어느 팔레트를 쓸지 정하고 19종의 기본색을 바꿉니다.
- 기다림: 새 규격으로 그린 19종에 대한 사용자의 확인, `status/rage`의 색 확정(그림은 `.look/compare/rage_options.png`), 메모리 예산 96MB `[제안]`. 확인을 받기 전에는 다음 묶음을 시작하지 않습니다.
- 만들지 않음(보류 확정): `weather/fireflies`, `melee/thrust`, `projectiles/cannonball`, `nature/root-snare`, `status/slowed`. 게임에 짝이 없거나 쓸 곳이 애매합니다. `thrust`는 암살자의 공격 그림이 정해지면 다시 봅니다.
- 기다림: `.handoff/wildgrave.md`의 도구와 코드 항목. 문서 항목은 대부분 반영됐습니다. 그 전까지는 게임 쪽 변환 없이 이 저장소의 시트와 비교 이미지로만 검증합니다.
- 나중: Wildgrave 영웅의 공격 동작이 확정되면 `melee/sword-slash`의 8방향을 그 그림에 다시 맞춥니다. 특히 `up`은 지금 궤적을 일찍 끝내 두었습니다. `hit-spark`와 `crit-hit`를 보여 주는 자세(`SWING`)도 같이 봅니다.
