/** 360 프리즈프레임 기반 팀 형태 분석.
 *
 *  이 모듈이 M2 의 차별점이다. 여기 계산은 **선수 신원을 전혀 쓰지 않는다** —
 *  프레임 하나의 좌표 '집합'만 있으면 되므로, M0 스파이크가 확인한 신원 추정
 *  정확도 45.9% 라는 제약과 완전히 무관하다.
 *
 *  기존 공개 사이트가 못 하는 이유: 그들의 히트맵은 '볼을 만진 위치'다.
 *  여기 점유 밀도는 **볼과 무관하게 11명 전원이 실제로 서 있던 위치**다.
 */
import type { Frames, Frame } from "./frames";
import type { EventsFile, Side } from "./types";
import { PITCH_X, PITCH_Y } from "./pitch";
import type { Range } from "./analysis";

/** 형태 지표 계산용 — 그 팀이 좌→우 공격하는 프레임으로 되돌린다.
 *  수비 라인 같은 값은 '자기 골문 기준'이라 방향을 맞춰야 계산이 성립한다.
 *  반면 **렌더용 좌표는 매치 프레임 그대로** 둔다 (홈은 좌→우, 원정은 우→좌). */
const ax = (x: number, side: Side) => (side === 0 ? x : PITCH_X - x);
const ay = (y: number, side: Side) => (side === 0 ? y : PITCH_Y - y);

export function framesInTimeRange(frames: Frames, ev: EventsFile, r: Range): Frame[] {
  const t = ev.cols.t;
  const pe = ev.cols.pe;
  return frames.frames.filter((f) => {
    const i = f.eventIndex;
    return i < ev.n && pe[i] < 5 && t[i] >= r.t0 && t[i] <= r.t1;
  });
}

/** 형태 패널은 이벤트 히트맵(24x16)보다 촘촘하게 그린다.
 *  표본이 프레임당 최대 11명 x 수천 프레임이라 격자를 잘게 썰어도 빈 칸이 생기지 않는다. */
export const OCC_NX = 36;
export const OCC_NY = 24;

export interface Occupancy {
  bins: number[];
  nx: number;
  ny: number;
  frames: number;
  samples: number;
  /** 프레임당 평균 가시 인원 (11명 중). 관측 신뢰도 표시에 쓴다. */
  visiblePerFrame: number;
}

/** 팀 점유 밀도 — 볼 터치가 아니라 '거기 서 있던 사람'의 밀도.
 *  좌표는 매치 프레임 그대로다: 홈은 오른쪽으로, 원정은 왼쪽으로 공격한다. */
export function occupancy(frames: Frames, list: Frame[], side: Side): Occupancy {
  const bins = new Array<number>(OCC_NX * OCC_NY).fill(0);
  let samples = 0;
  const wantHome = side === 0;
  for (const f of list) {
    frames.eachPlayer(f, (px, py, isHome) => {
      if (isHome !== wantHome) return;
      if (px < 0 || px > PITCH_X || py < 0 || py > PITCH_Y) return;
      const cx = Math.min(((px / PITCH_X) * OCC_NX) | 0, OCC_NX - 1);
      const cy = Math.min(((py / PITCH_Y) * OCC_NY) | 0, OCC_NY - 1);
      bins[cy * OCC_NX + cx]++;
      samples++;
    });
  }
  // 두 번 통과 = 더 넓은 가우시안. 짧은 구간은 셀당 표본이 4~5개뿐이라 한 번으로는 여전히 거칠다.
  return {
    bins: smooth(smooth(bins, OCC_NX, OCC_NY), OCC_NX, OCC_NY),
    nx: OCC_NX, ny: OCC_NY,
    frames: list.length,
    samples,
    visiblePerFrame: list.length ? samples / list.length : 0,
  };
}

/** 3x3 가중 평활 — 밀도는 연속량인데 격자를 그대로 그리면 모자이크로 읽힌다.
 *  표본이 셀당 수십 개 수준이라 이웃과 섞어야 '형태'가 드러난다. */
const KERNEL = [1, 2, 1, 2, 4, 2, 1, 2, 1];

function smooth(bins: number[], nx: number, ny: number): number[] {
  const out = new Array<number>(bins.length).fill(0);
  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) {
      let acc = 0;
      let wsum = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const px = x + dx;
          const py = y + dy;
          if (px < 0 || px >= nx || py < 0 || py >= ny) continue;
          const w = KERNEL[(dy + 1) * 3 + (dx + 1)];
          acc += bins[py * nx + px] * w;
          wsum += w;
        }
      }
      out[y * nx + x] = wsum ? acc / wsum : 0;
    }
  }
  return out;
}

export interface ShapeStats {
  /** 자기 골문 기준 최종 수비 라인 높이(m) */
  lineHeight: number | null;
  /** 위 값을 매치 프레임 x 좌표로 옮긴 것 — 그리기용 */
  lineX: number | null;
  /** 최종 수비 라인의 좌우 폭(m) */
  lineWidth: number | null;
  /** 필드플레이어 전체의 종적 길이(m) = 라인 사이 압축도 */
  depth: number | null;
  /** 필드플레이어 전체의 횡적 폭(m) */
  width: number | null;
  frames: number;
  visiblePerFrame: number;
}

/** 한 프레임에서 side 팀의 형태 지표. 가시 인원이 부족하면 null. */
function shapeOfFrame(frames: Frames, f: Frame, side: Side) {
  const xs: number[] = [];
  const ys: number[] = [];
  const wantHome = side === 0;
  frames.eachPlayer(f, (x, y, isHome, _actor, keeper) => {
    if (isHome !== wantHome || keeper) return;
    xs.push(ax(x, side));
    ys.push(ay(y, side));
  });
  if (xs.length < 5) return null;

  // 자기 골문(x=0)에 가까운 4명 = 최종 수비 라인
  const order = xs.map((x, i) => i).sort((a, b) => xs[a] - xs[b]);
  const back = order.slice(0, 4);
  const lineHeight = back.reduce((s, i) => s + xs[i], 0) / back.length;
  const backYs = back.map((i) => ys[i]);
  return {
    lineHeight,
    lineWidth: Math.max(...backYs) - Math.min(...backYs),
    depth: Math.max(...xs) - Math.min(...xs),
    width: Math.max(...ys) - Math.min(...ys),
    n: xs.length,
  };
}

export function shapeStats(frames: Frames, list: Frame[], side: Side): ShapeStats {
  let lh = 0, lw = 0, dp = 0, wd = 0, n = 0, vis = 0;
  for (const f of list) {
    const s = shapeOfFrame(frames, f, side);
    if (!s) continue;
    lh += s.lineHeight; lw += s.lineWidth; dp += s.depth; wd += s.width;
    vis += s.n; n++;
  }
  if (!n) {
    return {
      lineHeight: null, lineX: null, lineWidth: null, depth: null,
      width: null, frames: 0, visiblePerFrame: 0,
    };
  }
  const lineHeight = lh / n;
  return {
    lineHeight,
    lineX: side === 0 ? lineHeight : PITCH_X - lineHeight,
    lineWidth: lw / n,
    depth: dp / n,
    width: wd / n,
    frames: n,
    visiblePerFrame: vis / n,
  };
}

/** 분 단위 수비 라인 높이 시계열 — 타임라인과 동기화된다. */
export function lineHeightByMinute(
  frames: Frames, ev: EventsFile, side: Side, endMin: number,
): (number | null)[] {
  const sum = new Array<number>(endMin + 1).fill(0);
  const cnt = new Array<number>(endMin + 1).fill(0);
  const t = ev.cols.t;
  const pe = ev.cols.pe;
  for (const f of frames.frames) {
    const i = f.eventIndex;
    if (i >= ev.n || pe[i] >= 5) continue;
    const m = Math.min((t[i] / 60) | 0, endMin);
    const s = shapeOfFrame(frames, f, side);
    if (!s) continue;
    sum[m] += s.lineHeight;
    cnt[m]++;
  }
  return sum.map((v, i) => (cnt[i] >= 3 ? v / cnt[i] : null));
}

/** 구간 내 관측 범위 합집합의 커버리지(0~1) — "카메라가 얼마나 봤나". */
export function observationCoverage(frames: Frames, list: Frame[]): number {
  if (!list.length) return 0;
  const NX = 24, NY = 16;
  const seen = new Uint8Array(NX * NY);
  for (const f of list) {
    const poly = frames.area(f);
    if (poly.length < 3) continue;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of poly) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const cx0 = Math.max(0, ((minX / PITCH_X) * NX) | 0);
    const cx1 = Math.min(NX - 1, ((maxX / PITCH_X) * NX) | 0);
    const cy0 = Math.max(0, ((minY / PITCH_Y) * NY) | 0);
    const cy1 = Math.min(NY - 1, ((maxY / PITCH_Y) * NY) | 0);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) seen[cy * NX + cx] = 1;
    }
  }
  let n = 0;
  for (let i = 0; i < seen.length; i++) n += seen[i];
  return n / seen.length;
}
