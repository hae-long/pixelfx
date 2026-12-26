# 프로젝트 공통 에이전트 지침

## 이 fork의 목적

이 저장소는 [patch-gg/pixelfx](https://github.com/patch-gg/pixelfx)(MIT)의 fork입니다. 목적은 하나입니다. **사용자의 게임 Wildgrave의 "앞면이 보이는 탑다운" 화면에 바로 쓸 수 있는 픽셀 효과를 만드는 것**입니다.

원본 효과는 옆에서 보는 화면 기준입니다(바닥은 가로선, 방향은 오른쪽 하나). 그대로 쓰면 바닥, 방향, 앞뒤가 게임과 어긋납니다. 그래서 이 저장소에서 효과를 만들거나 고쳐 달라는 요청은, 시점이 적혀 있지 않아도 **앞면이 보이는 탑다운으로 이해합니다.** 땅은 위에서 본 네모 칸이라 땅의 원은 원이고, 그 위에 선 것은 앞면이 보이며 높이는 화면 위쪽으로 솟습니다.

**시점이 바뀐 경위:** 2026-12-25까지는 쿼터뷰(마름모 칸, 2:1 타원)였습니다. 2026-12-26에 사용자가 시점마다의 그림을 견준 뒤 앞면이 보이는 탑다운으로 바꿨습니다(Wildgrave의 ADR-0006). **쿼터뷰로 돌아가지 않습니다.** `src/iso/`, `tools/iso.mjs`, `iso` 같은 이름과 원격 브랜치 `quarter-view`는 그때의 흔적입니다.

**일이 들어오는 길:** 이 fork는 Wildgrave 전용입니다. 효과 작업은 보통 Wildgrave에서 시작한 세션이 그 저장소의 프로젝트 스킬 `wildgrave-fx-sheet`로 이 폴더를 열어 진행합니다. 여기에서 바로 시작한 세션도 같은 규칙을 따릅니다. 이미 있는 효과를 뽑기만 할 때는 이 파일의 나머지와 `docs/`를 읽지 않아도 됩니다.

사용자에게는 공손하고 간결한 한국어로 핵심부터 보고합니다. 코드 식별자는 영어로 씁니다.

## 확정한 것 (사용자 결정, 2026-12-25와 26)

- **바닥의 원:** 누르지 않은 원으로 그리고, 보이는 원이 곧 판정 범위입니다. 어느 방향이든 땅에서의 길이와 폭이 같습니다.
- **그림의 규격:** 불투명한 도트만 쓰던 처음 규격으로 돌아가지 않습니다. 만드는 법은 `docs/WILDGRAVE_VIEW.md`의 '빛, 반투명, 여운' 절입니다.
  - 모든 효과에 빛 층을 둡니다. 적 떼에 붙는 상태 효과는 여기까지입니다. 타격 불꽃, 베기, 투사체도 여기까지로 두었습니다 `[제안]`.
  - 스킬, 궁극기, 폭발에는 반투명과 여운을 더합니다. 타격을 알리는 부분의 길이는 그대로 두고 여운까지 1.5~2초 안에 끝냅니다.
  - 반경 2칸이 넘는 바닥 원의 선은 2px입니다.
- **도트:** 그 밖의 선과 점은 화면 1px입니다. 작은 그림을 확대하지 않고 Wildgrave 크기로 그립니다. 위치, 반경, 입자 수 같은 형상 값을 키웁니다. 게임에 쓸 효과만 이렇게 고칩니다.
- **방향:** 베기처럼 몸에 붙는 효과는 8방향, 투사체는 16방향을 모두 따로 뽑습니다. 좌우로 뒤집지 않습니다. 영웅의 검은 늘 오른손이라 뒤집으면 휘두르는 쪽이 몸과 어긋납니다.
- **짝과 반경:** 만든 19종 모두 `src/iso/`의 기본값대로 확정했습니다. 치유는 금색과 십자 표시, 마법진은 보라입니다.
- **반복:** 상태 효과와 예고는 `loop`, 나머지는 한 번입니다. `rune-circle`은 한 바퀴(0.667초) 돌고 `rune-circle-end`(0.833초)로 이어져 1.5초가 됩니다.
- **팔레트:** 효과의 본체는 `src/iso/palettes.js`의 직업·속성 팔레트로 그립니다. 효과마다의 짝은 `iso.palette`에 있고 표는 `docs/WILDGRAVE_VIEW.md`에 있습니다. 짝은 제안대로 적용한 것이라 사용자가 보고 바꿀 수 있습니다. 버서커의 베기는 핏빛, 바닥의 범위는 뼛빛입니다. 빛 층은 팔레트의 예외입니다.
- **`status/rage`의 색:** 회색 김입니다. 붉은 눈은 영웅 그림 쪽에서 살립니다.
- **메모리 예산:** 효과 전체 96MB를 임시 예산으로 씁니다. 게임의 최소 사양이 정해지면 다시 봅니다.
- **짝이 없는 효과:** 쓸 곳이 없거나 애매하면 만들지 않고 이유만 보고합니다.
- **순서:** Wildgrave의 시트 변환 도구가 방향 행을 지원하기 전까지는 방향 없는 효과부터 게임에 넘깁니다.

## 하지 않을 것

- 원본의 옆 화면 동작을 바꾸지 않습니다. 게임의 시점은 `view: "topdown"`, `--view topdown` 옵션과 새 파일로 추가하고, upstream 파일은 연결 지점만 작게 고칩니다. 이전 쿼터뷰는 비교용 옵션(`iso`)으로만 남깁니다.
- 이 폴더에서 시작한 세션은 Wildgrave 저장소(`D:\workspace\wildgrave`)를 수정하지 않습니다. 읽기만 하고, 그쪽 Python 도구는 `python -B`로 돌려 결과를 이 저장소의 `.look/`에 씁니다. 게임 쪽에서 고칠 것은 보고에 적고, Wildgrave 세션이 그 저장소의 `docs/production/FX_SHEET.md`에 반영합니다.
- Wildgrave에서 시작한 세션은 그 저장소의 지침대로 양쪽을 고치되 커밋은 저장소마다 따로 합니다. 어느 쪽에서 시작했든 한 폴더는 한 번에 한 명만 고칩니다.
- 이 저장소는 공개이고 Wildgrave는 비공개입니다. Wildgrave의 기획 문장, 코드, 그림을 여기에 커밋하지 않습니다.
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
| 시점을 이렇게 정한 까닭 | `docs/adr/0006-front-facing-top-down.md` |
| 화면에서의 시점, 앞뒤 순서, 땅의 원 | `docs/design/ui.md`의 '시점' 절 |
| 칸을 화면으로 옮기는 계산 | `view/view_coords.gd` |
| 땅의 그림 | `assets/art/terrain/`, `view/terrain/terrain_ground.gdshader` |
| 영웅을 찍는 카메라, 방향 이름의 차례, 무기 각도 | `tools/heroes/hero_body.py`, `tools/heroes/build_knight.py` |
| 층의 순서, 오라, 효과의 색과 길이, 금지 소재 | `docs/design/feel.md` |
| 상태 효과 | `docs/design/rules/combat.md` |
| 정한 것의 목록 | `docs/design/decisions.md` |
| 시트 변환 | `.claude/skills/wildgrave-fx-sheet/SKILL.md`, `tools/fx_sheet.py` |
| 게임이 시트를 읽고 그리는 데 필요한 것, 바뀌는 짝 | `docs/production/FX_SHEET.md` |
| 게임이 읽는 시트의 필드 | `view/fx_sheet.gd`, `assets/art/fx/*.json` |
| 게임이 직접 그리는 효과 | `tools/build_fx_art.py` |
| 외부 스킬과 pixelfx의 쓰임 | `docs/production/AGENT_TOOLING.md` |
| 확정된 영웅의 그림 | 게임에 들어간 것은 `assets/art/units/`와 `assets/art/weapons/`, 아직 아닌 것은 `tools/heroes/art/` |
| 이미 뽑아 둔 옆 화면 시트 | `.asset-work/fx/` |

## 효과를 만들 때

`skills/pixelfx/SKILL.md`의 맨 앞 절에서 시작하고, 만드는 방법은 `docs/WILDGRAVE_VIEW.md`를 따릅니다. `docs/AUTHORING.md`는 옆 화면 효과의 규칙입니다.

## 브랜치와 upstream

- 작업은 `wildgrave`에서 합니다. `main`은 upstream과 같은 상태로만 둡니다. 원격의 `quarter-view`는 쿼터뷰 때의 기록이니 지우거나 고치지 않습니다.
- 승인받은 작업 단위마다 검증하고 `origin wildgrave`에 커밋·push합니다.
- 공개 저장소이므로 커밋 이메일은 GitHub noreply 주소입니다. 이 저장소의 로컬 git 설정에 넣어 두었습니다.
- upstream을 받아올 때는 `git fetch upstream`과 `git log main..upstream/main`으로 내용을 먼저 보고하고, 승인을 받은 뒤 `main`을 `--ff-only`로 옮기고 `wildgrave`에 merge합니다.

## 검증과 보고

- CI가 없으므로 push 전에 로컬에서 검증하고, 실행한 명령과 결과를 보고에 적습니다. 옆 화면 효과 검사는 `node tools/check.mjs`, 게임용 효과와 옆 화면 보존 검사는 `node tools/iso.mjs verify`입니다.
- 사용자는 직접 돌려 볼 수 없습니다. 바뀐 효과는 이전 그림이나 옆 화면 원본과 나란히 놓은 PNG·GIF로, Wildgrave의 지형 그림으로 깐 네모 칸 바닥과 확정된 기사 위에 얹어 보여 줍니다.
- 보여 줄 이미지는 `.look/`에 두고(git에 올리지 않음) 절대 경로 마크다운과 폴더 경로를 함께 적습니다.
- 큰 변경은 변경 전후 표로 보고하고, 정해지지 않은 것은 `[제안]`이나 `[보류]`로 표시합니다.

## 현재 상태와 다음 단계

작업마다 이 절을 고칩니다.

- 끝남: 투영 기능과 내보내기, 효과 19종(`arcane/rune-circle-end` 포함), 팔레트 10개. 모두 앞면이 보이는 탑다운과 효과별 팔레트로 다시 그렸습니다(2026-12-26). 이전 쿼터뷰의 마지막 커밋은 `4fbfe5f`입니다.
- 기다림: 다시 그린 19종과 팔레트 짝에 대한 사용자의 확인. 그림은 `.look/topdown/`에 있습니다. 확인을 받기 전에는 다음 묶음을 시작하지 않습니다.
- `[제안]`으로 둔 것: 높이의 화면 비율(cos 30°), 몸을 두르는 것의 깊이(몸 그림과 같은 30°).
- 만들지 않음(보류 확정): `weather/fireflies`, `melee/thrust`, `projectiles/cannonball`, `nature/root-snare`, `status/slowed`. 게임에 짝이 없거나 쓸 곳이 애매합니다. `thrust`는 암살자의 공격 그림이 정해지면 다시 봅니다.
- 기다림: Wildgrave의 로드맵 그림 10번(`docs/production/FX_SHEET.md`의 도구와 코드). 그 전까지는 게임 쪽 변환 없이 이 저장소의 시트와 비교 이미지로만 검증합니다.
- 나중: Wildgrave 영웅의 공격 동작이 확정되면 `melee/sword-slash`의 8방향을 그 그림에 다시 맞춥니다. 특히 `up`은 지금 궤적을 일찍 끝내 두었습니다. `hit-spark`와 `crit-hit`를 보여 주는 자세(`SWING`)도 같이 봅니다.
