# Match Flow — 2022 월드컵 매치 센터

**경기는 어떻게 흘렀고, 선수는 어디에 있었나.**
2022 카타르 월드컵 64경기를 원하는 시간 구간으로 잘라 다시 보는 인터랙티브 축구 분석 사이트입니다.

### 🔗 [match-flow-ai.vercel.app](https://match-flow-ai.vercel.app)

[![Match Flow 첫 화면](docs/images/home.png)](https://match-flow-ai.vercel.app)

| 경기 | 팀 | 선수 | 이벤트 | 360 프레임 | 장면 |
|:---:|:---:|:---:|:---:|:---:|:---:|
| 64 | 32 | 681 | 234,637 | 203,882 | 10,160 |

## 무엇이 다른가

일반적인 경기 기록 사이트의 히트맵은 **볼을 만진 자리**를 보여줍니다. Match Flow는 StatsBomb 360 프리즈프레임을 함께 써서 **볼이 없는 선수들이 서 있던 자리**까지 다룹니다.

- **구간을 고르면 전부 다시 계산됩니다.** 모멘텀 리본을 끌어 시간대를 고르면 팀 지표, 선수 배치, 패스 네트워크, 슛맵이 그 구간만으로 갱신됩니다.
- **보고 있는 화면을 링크로 공유할 수 있습니다.** 경기 화면의 구간·탭·팀 선택이 URL에 남습니다. 예: [결승 전반전의 배치 밀도](https://match-flow-ai.vercel.app/match/3869685/?t=0-45)
- **모르는 것은 그리지 않습니다.** 카메라에 잡히지 않은 선수의 위치를 추정해 채우지 않습니다.

## 주요 화면

### 매치 센터

모멘텀 리본과 누적 xG 아래에서 일곱 가지 시각화를 오갑니다. 구간을 재생하면 변화가 애니메이션으로 이어집니다.

![결승전 배치 밀도](docs/images/shape.png)

| 탭 | 보여주는 것 |
|---|---|
| 배치 밀도 | 360 프레임에 잡힌 선수들의 위치 분포와 수비 라인 높이 |
| 빌드업 대형 | 필드플레이어 10명이 모두 보인 지공 순간을 상대 블록 높이별로 분류 |
| 패스 네트워크 | 선수 평균 위치와 선수 사이 패스 연결 |
| 슛맵 | 슛 위치와 xG |
| 압박 | 압박 밀도와 볼을 되찾은 지점 |
| 존 흐름 | 피치를 6×3으로 나눈 존 사이의 패스 이동 |
| 장면 | 골·역습·라인 브레이킹 등 태그가 붙은 점유 장면 |

| 빌드업 대형 | 장면 |
|:---:|:---:|
| ![빌드업 대형](docs/images/buildup.png) | ![장면 카드](docs/images/scenes.png) |

### 선수와 팀

- **선수**: 국면별 히트맵, 수신·캐리 위치, 패스 소나, 포지션군 백분위 레이더, 역할이 비슷한 선수
- **선수 비교**: 포지션이 다른 두 선수도 필드플레이어 전체 기준 백분위로 비교
- **팀**: 압박·볼 회수·내준 지역, 존 흐름, 경기별 지표, 스쿼드

| 선수 | 선수 비교 |
|:---:|:---:|
| ![선수 페이지](docs/images/player.png) | ![선수 비교](docs/images/compare.png) |

## 구조

백엔드 없이 동작합니다. 무거운 계산은 Python으로 미리 끝내고, 구간에 따라 달라지는 계산만 브라우저에서 합니다.

```mermaid
flowchart LR
    A[StatsBomb Open Data<br/>원본 약 630MB] --> B[Python 전처리<br/>scripts/build]
    B --> C[JSON + 360 바이너리<br/>약 54MB]
    C --> D[Next.js 정적 빌드]
    D --> E[Vercel]
    C -. 경기별로 요청 .-> F[브라우저에서<br/>구간별 재계산]
```

| 영역 | 기술 |
|---|---|
| 전처리 | Python 표준 라이브러리 |
| 웹 | Next.js 15(정적 export), React 19, TypeScript, Tailwind CSS 4 |
| 시각화 | SVG 직접 구현, D3(scale·shape·delaunay·array) |
| 배포 | Vercel |

```
scripts/
  download_statsbomb_wc22.py   원본 데이터 다운로드
  build/                       전처리 파이프라인
  validate/                    산출물 검증
  spike/                       선수 추적 실험
web/
  app/                         페이지
  components/                  시각화·UI
  lib/                         구간별 지표 계산, 360 바이너리 파서
  public/data/                 전처리 결과
docs/                          데이터 스키마
plans/                         기획과 실험 기록
```

## 만들면서 푼 문제

**360 데이터를 브라우저에서 읽을 수 있는 크기로.** 원본 360 JSON은 439MB입니다. 좌표를 양자화한 전용 바이너리로 바꿔 경기당 약 260KB(gzip)로 줄였습니다. 이 파일을 뺀 경기 데이터는 약 75KB입니다.

**"돌아간다"와 "맞다"를 구분하기.** 산출물을 원본과 공식 스코어에 대조하는 검증기를 만들었고, 눈으로는 놓친 오류를 잡았습니다.

- 승부차기가 득점으로 합산되어 결승 스코어가 7–5로 집계됨
- 라인업의 시각 정보가 깨져 있어 메시의 출전시간이 213분으로 계산됨
- 피치 밖 좌표가 잘려 위치가 최대 9.4m 어긋남

**만들지 않기로 한 것.** 360 프레임에는 볼을 다루는 선수 외에는 이름이 없습니다. 프레임 사이를 이어 이름을 추정하는 실험을 했지만 정확도가 45.9%에 그쳐, 이름표를 붙인 22인 리플레이는 넣지 않았습니다. 자세한 과정은 [실험 보고서](plans/M0_결과보고.md)에 있습니다.

## 로컬에서 실행하기

전처리 결과가 저장소에 들어 있어 웹만 바로 실행할 수 있습니다. Node.js 20 이상을 권장합니다.

```bash
git clone https://github.com/GeonwooNam/dacon-worldcup.git
cd dacon-worldcup/web
npm install
npm run dev        # http://localhost:3000
```

<details>
<summary>데이터를 처음부터 다시 만들기</summary>

저장소 루트에서 실행합니다. 외부 Python 패키지는 필요 없습니다.

```bash
python3 scripts/download_statsbomb_wc22.py      # 약 630MB, 중단 후 재실행하면 이어받음
python3 scripts/build/build_all.py              # web/public/data 생성
python3 scripts/validate/verify_outputs.py      # 원본과 대조
```

`scripts/spike/`의 실험 코드는 `numpy`, `scipy`, `matplotlib`, `mplsoccer`를 추가로 사용합니다.

</details>

<details>
<summary>검증과 빌드</summary>

```bash
cd web
npm run typecheck
npm run verify     # 브라우저 쪽 지표 계산이 Python 결과와 같은지 대조
npm run build      # 정적 파일을 web/out 에 생성
```

</details>

## 데이터의 한계

- 한 프레임에 보이는 선수는 22명 중 중앙값 16명입니다.
- 프레임 간격은 중앙값 1.28초이며, 그 사이의 움직임은 알 수 없습니다. 뛴 거리나 속도는 제공하지 않습니다.
- 점유율은 시간이 아니라 온볼 이벤트 수 기준이라 공식 기록과 다를 수 있습니다.
- 선수당 최대 7경기뿐이라 90분당 지표는 표본이 작습니다.

지표 정의와 파일 형식은 [데이터 스키마](docs/데이터_스키마.md)에 정리했습니다.

## 배경

2026년 1월 K리그 연맹 주최 대회에서 2위를 한 [Match Flow AI](https://github.com/GeonwooNam/match_flow_ai)(2인 팀)의 후속 개인 프로젝트입니다. 전작이 노트북에서 경기 흐름을 분석했다면, 이번에는 누구나 직접 구간을 골라 탐색하는 웹사이트로 옮겼습니다.

## 데이터 출처

데이터 제공: **StatsBomb** — [StatsBomb Open Data](https://github.com/statsbomb/open-data), FIFA World Cup 2022

비상업적 연구·학습 목적의 프로젝트이며 StatsBomb 및 FIFA와 관련이 없습니다. 데이터의 권리는 StatsBomb에 있고 [이용 약관](https://github.com/statsbomb/open-data/blob/master/LICENSE.pdf)이 적용됩니다.
