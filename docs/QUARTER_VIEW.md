# 쿼터뷰 효과 만들기

이 fork에서 추가한 문서입니다. 목적, 확정한 것, 읽을 Wildgrave 문서는 [AGENTS.md](../AGENTS.md)에 있고, 여기에는 만드는 방법만 적습니다. 효과의 품질 기준과 그리기 함수는 [AUTHORING.md](AUTHORING.md)를 그대로 따르되, 좌표와 방향과 크기는 이 문서를 따릅니다.

## 좌표

단위 하나가 1920 × 1080 화면의 1px입니다. 원점은 피벗이며, 발밑이나 바닥 중심입니다.

| 축 | 뜻 | 화면에서 |
|---|---|---|
| `a` | 바닥에서 화면 오른쪽 | 그대로 오른쪽 |
| `b` | 바닥에서 보는 사람 쪽 | 줄어서 아래쪽 |
| `h` | 높이 | 조금 줄어서 위쪽 |

`project(a, b, h)`가 화면 좌표를 줍니다. 범위는 칸으로 정하고 `cells(n)`으로 바꿉니다. 반경 n칸의 원은 `cells(n)`을 반지름으로 바닥에 그립니다. 칸 크기와 카메라 각도는 `src/core/iso.js` 맨 위 한 곳에만 있고, 검증이 Wildgrave의 값과 비교합니다.

## 파일

효과 하나는 `src/iso/<분류>/<이름>.js`입니다. 옆 화면 원본이 있으면 같은 이름을 쓰고, 원본 파일은 고치지 않습니다. 이름이 `_`로 시작하는 파일은 효과가 아닙니다.

```js
import { cells, clamp, ease, rand, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/ice/frost-nova.js";
import { FROST, brokenHoop, gem, inked, isNear, stage } from "../_lib.js";

export const meta = { ...side, duration: 6 / 12, fps: 12, options: { palette: FROST, radius: 2, seed: 1 } };
export const iso = {
  ...stage(60),              // size와 origin: 그리는 판과 피벗. 바닥 위로 60px을 비웁니다
  dirs: 1,                   // 1, 8, 16
  radius: (o) => o.radius,   // 판정 범위(칸). 게임의 radius_cells가 됩니다
  lift: 0,                   // 피벗에서 효과의 중심까지의 높이. 게임의 lift_px가 됩니다
  show: { t: 0.25 },         // look이 3배로 보여 줄 순간
};

export function create(o, view) {
  const R = cells(o.radius);
  const spikes = (p, t, near) => {
    for (let i = 0; i < 12; i++) {
      const g = ((i + rand(i, o.seed)) / 12) * TAU, h = 30 * ease.outCubic(clamp(t / 0.2)) * (1 - clamp((t - 0.3) / 0.15));
      if (isNear(g) === near) gem(p.stand([Math.cos(g) * R * 0.7, Math.sin(g) * R * 0.7, 0]), h * (near ? 0.6 : 1), 9, 0, o.palette);
    }
  };
  return {
    ground(p, t) { inked(p, (q) => brokenHoop(q, R * ease.outCubic(clamp((t + 1 / 12) / 0.25)), 5, o.palette.slice(2), { gap: clamp((t - 0.25) / 0.25), seed: o.seed })); },
    back: (p, t) => spikes(p, t, false),
    front: (p, t) => spikes(p, t, true),
  };
}
```

`size`와 `origin`은 값이거나 옵션을 받는 함수입니다. 반경이 옵션인 효과는 `stage(위로 비울 px)`를 쓰면 반경에 맞춰 판이 커지고 작아집니다.

`create`는 층 이름의 함수들과 `update`(없어도 됨)를 돌려줍니다. 시간만의 함수인 효과도 같은 꼴입니다. 한 번 나오는 효과는 `duration`에 아무것도 남기지 않습니다.

## 게임의 그림체

`src/iso/`의 효과들이 본보기입니다. 근거는 `AGENTS.md`의 표에 있는 `feel.md`와 `ASSET_PIPELINE.md`입니다.

- **색:** 모든 픽셀은 불투명하고 게임 팔레트의 색입니다. 빛 번짐, 디더, 반투명을 쓰지 않습니다. 이 규칙을 넘는 그림은 [규격 옵션](#규격-옵션)으로만 만듭니다. 색 묶음은 `src/iso/_lib.js`에서 고르고, 원본의 색이 팔레트에 없으면 짝이 되는 스킬의 색을 씁니다.
- **사라짐:** 옅어지지 않고 조각나며 작아집니다.
- **빛과 무게:** 빛은 왼쪽 위에서 옵니다. 오른쪽과 아래에 어두운 선을 두르고(`inked`), 바닥의 고리는 가까운 쪽이 두껍습니다(`brokenHoop`).
- **시간:** 초당 12프레임의 칸에 맞춥니다. 원본의 길이를 그대로 쓰지 않고 짝이 되는 스킬의 길이로 줄입니다.
- **반경:** 짝이 되는 Wildgrave 스킬의 문서에서 가져와 `options.radius`의 기본값으로 둡니다. 짝이 없으면 2.5칸입니다. 바닥 그림은 정확히 그 반경까지 닿습니다.
- **반복:** 상태나 예고처럼 끝나는 때를 게임이 정하는 것은 `loop: true`, 한 번의 동작은 `false`입니다. 원본의 값을 물려받으므로 짝에 맞는지 확인합니다.
- **높이:** 머리나 가슴에 뜨는 효과는 피벗을 발밑에 두고 `iso.lift`에 높이를 적습니다. 게임이 몸 크기가 다른 대상에게 옮겨 그릴 때 씁니다.
- **옵션:** 크기, 반경, 색은 `meta.options`에 두어 `--opts '{"radius":2.5}'`로 바꿀 수 있게 합니다.

`_lib.js`에는 이 밖에 `thrown`(던진 물체의 위치), `splinter`(날아가는 조각), `cloud`(깔리는 먼지), `billow`(뭉게뭉게 오르는 연기), `boulder`(돌), `gem`(결정), `tongue`(불꽃 한 줄기), `plus`(십자 표시), `burst`(뾰족한 섬광의 꼭짓점), `solid`(세계 좌표로 채우는 면)가 있습니다. 새 효과를 그리기 전에 먼저 봅니다.

## 층

아래에서 위로 그리는 차례입니다. 몸은 `back`과 `front` 사이에 옵니다. 필요한 층만 만듭니다.

| 층 | 담는 것 |
|---|---|
| `ground` | 바닥에 붙은 그림: 고리, 균열, 서리, 문양 |
| `back` | 피벗보다 먼 쪽(`b < 0`)에 서거나 날아다니는 것 |
| `front` | 피벗보다 가까운 쪽. 몸을 가리지 않게 낮게 |
| `over` | 머리 위 표시 |

## 평면 고르기

그리기 전에 평면을 고르면 `AUTHORING.md`의 그리기 함수가 그 평면 위에서 동작합니다. 층마다 `stand()`에서 시작합니다.

| 부르는 것 | 평면 | 쓰는 곳 |
|---|---|---|
| `p.stand(at)` | 화면을 보고 선 그림, 1:1 | 결정, 불꽃, 입자, 표시 |
| `p.floor(at)` | 바닥. x는 `a`, y는 `b` | 고리, 균열, 바닥 빛 |
| `p.facing(at)` | 방향에 맞춰 돌린 바닥. x는 앞, y는 몸의 오른손 쪽 | 베기 궤적. `at`에 높이를 주면 허리 높이의 평면 |
| `p.plane(u, v, at)` | 세계 벡터 둘이 만드는 평면 | 비스듬한 베기 |
| `p.aim(at)` | 화면 각도로만 돌림 | 둥글거나 짧은 투사체 |
| `p.along(at)` | 화면 각도로 돌리고 길이를 원근만큼 줄임 | 화살, 광선, 꼬리 |

- `at`은 그 평면의 원점이 놓이는 세계 좌표입니다. `view.at(앞, 오른쪽, 높이)`가 방향에 맞는 좌표를 줍니다.
- 점과 선은 어느 평면에서나 1px입니다. 면(`circle`, `arc`, `poly`, `beam`, `shade`)은 평면에서 화면 1px 단위로 잘라 냅니다.
- 옆 화면 효과처럼 점을 촘촘히 찍어 면을 채우면(`band`, `crystal`) 크게 그릴 때 구멍이 납니다. 면 함수로 그립니다.
- 바닥의 1px 원은 `p.hoop(r, 색, 알파, { at, keep })`입니다. 두꺼운 고리는 `p.floor().arc(...)`이고, 두께를 함수로 주어 가까운 쪽을 두껍게 할 수 있습니다.
- 카메라와 나란해서 선으로만 보이는 평면은 오류를 냅니다. `project`한 점들을 선으로 잇습니다.
- 글자 스프라이트(`p.sprite`)는 돌리면 깨집니다. 방향마다 면과 선으로 그립니다.

## 방향

| `iso.dirs` | 행 이름 | 간격 | 쓰는 곳 |
|---|---|---|---|
| 1 | `omni` | | 어느 쪽에서 봐도 같은 효과 |
| 8 | `down`, `down_right`, `right`, … | 바닥에서 45° | 몸에 붙는 효과. 영웅 시트의 행과 같습니다 |
| 16 | `angle_0` … `angle_15` | 화면에서 22.5°, 오른쪽부터 시계 방향 | 투사체. 무기 그림의 각도와 같습니다 |

`create`의 `view`에 `forward`, `right`(바닥의 단위 벡터), `at()`, `screen`(화면 각도), `squash`(길이가 줄어드는 비율)가 있습니다. 빛은 어느 방향에서나 왼쪽 위에서 오므로 명암은 방향마다 다시 정합니다.

## 바닥 위의 입자

`GroundParticles`와 `GroundBits`는 `Particles`, `Bits`와 같은 종류를 바닥 전체로 던집니다. `toss`에 세계 좌표와 속도 `[a, b, h]`를 주면 저마다의 자리에 떨어지고, `draw(p, "back")`과 `draw(p, "front")`가 피벗의 뒤와 앞을 나눠 그립니다. `gravity`는 옆 화면보다 몇 배 무거운지입니다. 2배 크게 그린 장면은 2로 두어야 떨어지는 시간이 원본과 같습니다.

## 보기

```
node tools/iso.mjs look <id>            .look/<id>/에 아래 그림을 씁니다
node tools/iso.mjs look <id> --t 0.4    3배 확대와 모든 방향 그림의 순간을 고릅니다
```

| 파일 | 담는 것 |
|---|---|
| `compare.png` | 옆 화면 원본의 여러 순간과 쿼터뷰의 모든 프레임 |
| `compare_x3.png` | 한 순간의 3배 확대. 방향이 여럿이면 네 방향 |
| `compare_dirs.png` | 한 순간의 모든 방향 (방향이 여럿일 때) |
| `compare_options.png` | `iso.show.variants`에 적은 후보들의 3배 확대 |
| `compare.gif` | 옆 화면 원본과 쿼터뷰. 짧은 쪽을 되풀이합니다 |

Wildgrave 시험 장면의 바닥과 기사 위에 얹습니다. 투사체는 `--at 앞,오른쪽,높이`로 몸에서 떨어뜨려 봅니다. 효과마다 `iso.show`에 볼 순간 `t`, 놓을 자리 `at`, 기사의 자세 `pose(t)`를 적어 두면 늘 같은 모습으로 봅니다. 다른 영웅은 `hero`, 맞는 쪽에 세울 대역은 `target`, 몸과 함께 움직이는 효과의 이동 거리(px)는 `run(t)`, 고를 색이나 크기는 `variants: { 이름: 옵션 }`입니다. 바닥도 방향도 없는 옆 화면 효과는 `--as stand|aim|along`으로 그대로 얹어 볼 수 있습니다. 쓰기로 하면 `src/iso/`에 `fromSide(원본, "stand")`로 등록합니다.

## 내보내기

```
node tools/render.mjs <id> --view iso --layers --sheet
```

`records/<id>/iso/`에 층마다 `<이름>_<층>.png`와 `.json`을 씁니다. `--layers`가 없으면 한 장으로 합칩니다. 한 효과의 모든 방향과 층은 칸 크기, 피벗, 프레임 수가 같습니다. 한 번도 그리지 않는 층은 파일을 만들지 않습니다.

- 시트는 방향마다 새 줄에서 시작하고 프레임은 왼쪽에서 오른쪽으로 놓습니다. 폭이 변환 도구의 한도를 넘으면 한 방향이 여러 줄이 됩니다(`lines_per_row`).
- 기본은 게임과 같은 초당 12프레임입니다.
- JSON의 `frames`와 `meta.pixelfx`는 원본 pixelfx 시트와 같은 꼴입니다. `meta.wildgrave`는 게임 시트의 필드 이름(`frame_w`, `rows`, `durations_ms`, `pivot`, `loop`, `radius_cells`, `perspective_y`, `layer`)에 `row_angles_deg`, `layers`, `lines_per_row`, `lift_px`를 더한 것입니다.
- 규격 옵션을 주면 폴더 이름에 옵션이 붙고(`iso-light-alpha-source`), 기본 시트는 그대로 남습니다.
- 층이 나뉜 시트를 `fx_sheet.py`로 바꿀 때는 `--keep-empty`를 붙입니다. 없으면 층마다 빈 프레임이 따로 잘려 시간이 어긋납니다.

## 규격 옵션

지금 게임의 규칙(불투명, 팔레트 색, 짧은 길이, 1px 선)을 넘는 그림을 비교하려고 둔 것입니다. 게임에 쓸지는 정해지지 않았습니다 `[제안]`. 옵션을 주지 않으면 그림과 JSON이 달라지지 않습니다.

```
node tools/render.mjs <id> --view iso --layers --sheet --light
node tools/render.mjs <id> --view iso --layers --sheet --light --alpha --duration source
node tools/iso.mjs specs <id> <id> ...     판을 낮과 밤에 나란히 놓은 그림을 .look/spec-test/에 씁니다
```

| 옵션 | 하는 일 | 효과에 필요한 것 |
|---|---|---|
| `--light` | 빛을 `<이름>_light` 시트로 따로 냅니다. 칸 크기와 피벗이 다른 층과 다르고, `blend: "add"`입니다. 색 × 알파를 화면에 더합니다 | `light(p)` 층 |
| `--duration source` | 원본에 가까운 길이로 그립니다 | `iso.long`(초)과 `view.spec.long`일 때의 그림 |
| `--alpha` | 반투명을 허용합니다. `--duration source`와 함께 씁니다. 없으면 같은 그림이 점으로 흩어지며 사라집니다 | 위와 같음 |
| `--line N` | 큰 원의 선을 N px로 긋습니다 | `iso.line: true`와 `view.spec.line` |

- `create`는 `view.spec`(`light`, `alpha`, `long`, `line`)을 보고 그림을 고릅니다. `light(p)`는 다른 층과 같은 자리에서 불리고, 빛을 내는 함수(`p.light`, `shade`의 `o.l`)로만 그립니다.
- 빛 층은 몸과 밤의 어둠보다 위에 더해집니다. 바닥과 몸 뒤의 그림은 어둠에 묻히므로, 스스로 빛나는 선과 불꽃은 `shining`으로 빛 층에도 옅게 넣습니다. 몸 뒤의 것이 몸에 비쳐 보이지 않게 `offBody`로 가립니다.
- 연기는 모두 `back`에 둡니다. 앞에 두면 몸을 가리고, 밤에는 어둠 위에 회색으로 뜹니다.
- `_lib.js`의 `puff`(비치는 연기·먼지·불덩이), `veil`(바닥에 깔리는 색), `gleam`(바닥에 깔리는 빛)은 규격 옵션에서만 씁니다.
- `specs`의 밤은 게임의 밤 규칙(어둠의 색, 불빛의 반경과 모양, 그리는 차례)을 Wildgrave 코드에서 읽어 흉내 냅니다. 빛 층의 세기는 밤에 100%, 낮에 65%입니다 `[제안]`. 불빛의 자리는 `iso.show.lamp`(화면 px)로 정합니다.
- 검증은 `iso.long`이 있는 효과마다 빛 층이 있는지, 빛 말고는 기본 그림과 같은지, 반투명을 허용할 때만 반투명한지, 길이 안에 끝나는지를 함께 봅니다.

## 검증

```
node tools/iso.mjs verify
```

투영 값이 Wildgrave와 같은지, 원·방향·입자가 제자리에 그려지는지, `src/iso`의 효과가 규칙을 지키는지(판 밖으로 나가지 않음, 불투명, 게임 팔레트, 반경을 바꿔도 바닥 그림이 그 반경에 정확히 닿음), 옆 화면 효과가 `main`과 모든 프레임에서 같은지 봅니다. upstream을 받아온 뒤에도 돌립니다. `--quick`은 마지막의 옆 화면 비교를 건너뛰므로 그리는 동안에만 씁니다.
