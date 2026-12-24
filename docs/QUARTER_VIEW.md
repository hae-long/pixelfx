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
import { cells, GroundParticles, P, Rng, fit, ease, TAU, WHITE } from "../../core/index.js";
import { meta as side } from "../../fx/ice/frost-nova.js";

export const meta = { ...side, duration: 1 };
export const iso = {
  size: [360, 260], origin: [180, 170], // 그리는 판과 피벗. 내보낼 때 남는 곳은 잘립니다
  dirs: 1,                              // 1, 8, 16
  radius: 2,                            // 판정 범위(칸). 게임의 radius_cells가 됩니다
};

export function create(o, view) {
  const C = fit(o.palette, 8), R = cells(iso.radius), ps = new GroundParticles({ rng: new Rng(o.seed), gravity: 2 });
  for (let i = 0; i < 40; i++) {
    const g = (i / 40) * TAU;
    ps.toss(P.GRIT, [0, 0, 0], [Math.cos(g) * 260, Math.sin(g) * 260, 300], 0.8, C[6], 1);
  }
  const front = (t) => R * ease.outCubic(Math.min(1, t / 0.5));
  return {
    update: (dt) => ps.update(dt),
    ground(p, t) { if (t < 0.9) p.hoop(front(t), t < 0.1 ? WHITE : C[5]); },
    back: (p) => ps.draw(p, "back"),
    front: (p) => ps.draw(p, "front"),
  };
}
```

`create`는 층 이름의 함수들과 `update`(없어도 됨)를 돌려줍니다. 시간만의 함수인 효과도 같은 꼴입니다. 한 번 나오는 효과는 `duration`에 아무것도 남기지 않습니다.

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
node tools/iso.mjs look <id>            옆 화면 원본과 쿼터뷰를 나란히: .look/<id>/compare.png, compare.gif
node tools/iso.mjs look <id> --t 0.4    방향이 여럿이면 그 순간의 모든 방향: compare_dirs.png
```

Wildgrave 시험 장면의 바닥과 기사 위에 얹습니다. 투사체는 `--at 앞,오른쪽,높이`로 몸에서 떨어뜨려 봅니다. 바닥도 방향도 없는 옆 화면 효과는 `--as stand|aim|along`으로 그대로 얹어 볼 수 있습니다. 쓰기로 하면 `src/iso/`에 `fromSide(원본, "stand")`로 등록합니다.

## 내보내기

```
node tools/render.mjs <id> --view iso --layers --sheet
```

`records/<id>/iso/`에 층마다 `<이름>_<층>.png`와 `.json`을 씁니다. `--layers`가 없으면 한 장으로 합칩니다. 한 효과의 모든 방향과 층은 칸 크기, 피벗, 프레임 수가 같습니다. 한 번도 그리지 않는 층은 파일을 만들지 않습니다.

- 시트는 방향마다 새 줄에서 시작하고 프레임은 왼쪽에서 오른쪽으로 놓습니다. 폭이 변환 도구의 한도를 넘으면 한 방향이 여러 줄이 됩니다(`lines_per_row`).
- 기본은 게임과 같은 초당 12프레임입니다.
- JSON의 `frames`와 `meta.pixelfx`는 원본 pixelfx 시트와 같은 꼴입니다. `meta.wildgrave`는 게임 시트의 필드 이름(`frame_w`, `rows`, `durations_ms`, `pivot`, `loop`, `radius_cells`, `perspective_y`, `layer`)에 `row_angles_deg`, `layers`, `lines_per_row`를 더한 것입니다.
- 층이 나뉜 시트를 `fx_sheet.py`로 바꿀 때는 `--keep-empty`를 붙입니다. 없으면 층마다 빈 프레임이 따로 잘려 시간이 어긋납니다.

## 검증

```
node tools/iso.mjs verify
```

투영 값이 Wildgrave와 같은지, 원·방향·입자가 제자리에 그려지는지, `src/iso`의 효과가 규칙을 지키는지, 옆 화면 효과가 `main`과 모든 프레임에서 같은지 봅니다. upstream을 받아온 뒤에도 돌립니다.
