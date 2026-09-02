/** 브러시 구간 크로스필터 — events.json 을 구간으로 잘라 지표를 다시 계산한다.
 *  전처리에서 미리 만들어두지 않는 이유: 사용자가 고르는 구간은 무한하다.
 *  경기당 이벤트가 3,666개뿐이라 브라우저에서 매 프레임 다시 계산해도 충분히 빠르다.
 */
import type { EventsFile, Scene, Side } from "./types";
import { DEF_ACTION, F, ON_BALL, RECOVERY, SHOT_ON_TARGET, T, TOUCH } from "./enums";
import { HEAT_NX, HEAT_NY, PITCH_X, PITCH_Y, ZONES, attackX, attackY, heatBin, zoneOf } from "./pitch";

export interface Range { t0: number; t1: number }

/** 구간에 속한 이벤트 인덱스. 승부차기(period 5)는 항상 제외한다. */
export function indicesInRange(ev: EventsFile, r: Range): number[] {
  const { t, pe } = ev.cols;
  const out: number[] = [];
  for (let i = 0; i < ev.n; i++) {
    if (pe[i] >= 5) continue;
    if (t[i] >= r.t0 && t[i] <= r.t1) out.push(i);
  }
  return out;
}

export interface SideMetrics {
  touches: number;
  onBall: number;
  possession: number;
  attThird: number;
  fieldTilt: number;
  passes: number;
  passesOk: number;
  passPct: number | null;
  progPasses: number;
  boxEntries: number;
  shots: number;
  shotsOn: number;
  goals: number;
  xg: number;
  pressures: number;
  defActions: number;
  ppda: number | null;
  recoveries: number;
  duels: number;
  duelsWon: number;
  lineBreaks: number;
}

const blank = (): SideMetrics => ({
  touches: 0, onBall: 0, possession: 0, attThird: 0, fieldTilt: 0,
  passes: 0, passesOk: 0, passPct: null, progPasses: 0, boxEntries: 0,
  shots: 0, shotsOn: 0, goals: 0, xg: 0, pressures: 0, defActions: 0,
  ppda: null, recoveries: 0, duels: 0, duelsWon: 0, lineBreaks: 0,
});

export function metricsForRange(ev: EventsFile, idx: number[]): [SideMetrics, SideMetrics] {
  const c = ev.cols;
  const m: [SideMetrics, SideMetrics] = [blank(), blank()];
  const oppPassLow = [0, 0];

  for (const i of idx) {
    const s = c.sd[i] as Side;
    if (s !== 0 && s !== 1) continue;
    const ty = c.ty[i];
    const t = m[s];
    const x = c.x[i];
    const ax = x === null ? null : attackX(x, s);

    if (TOUCH.has(ty) && x !== null) {
      t.touches++;
      if (ax !== null && ax >= 80) t.attThird++;
    }
    if (ON_BALL.has(ty)) t.onBall++;

    if (ty === T.PASS) {
      t.passes++;
      if (c.ok[i] === 1) t.passesOk++;
      if (c.fl[i] & F.PROGRESSIVE) t.progPasses++;
      if (ax !== null && ax <= 72) oppPassLow[1 - s]++;
    }
    // 박스 진입은 '성공한' 패스·캐리만 센다. 차단된 전진 패스는 진입이 아니다.
    if ((c.fl[i] & F.INTO_BOX) && c.ok[i] !== 0) t.boxEntries++;
    if (ty === T.SHOT) {
      t.shots++;
      t.xg += c.xg[i];
      if (SHOT_ON_TARGET.has(c.oc[i])) t.shotsOn++;
      if (c.ok[i] === 1) t.goals++;
    }
    if (ty === T.PRESSURE) t.pressures++;
    if (RECOVERY.has(ty)) t.recoveries++;
    if (ty === T.DUEL) {
      t.duels++;
      if (c.oc[i] === 4 || c.oc[i] === 16 || c.oc[i] === 17) t.duelsWon++;
    }
    if (DEF_ACTION.has(ty) && ax !== null && ax >= 48) t.defActions++;
  }

  const totalOnBall = m[0].onBall + m[1].onBall || 1;
  const totalThird = m[0].attThird + m[1].attThird || 1;
  for (const s of [0, 1] as const) {
    const t = m[s];
    t.possession = (100 * t.onBall) / totalOnBall;
    t.fieldTilt = (100 * t.attThird) / totalThird;
    t.passPct = t.passes ? (100 * t.passesOk) / t.passes : null;
    t.ppda = t.defActions >= 3 ? oppPassLow[s] / t.defActions : null;
    t.xg = Math.round(t.xg * 1000) / 1000;
  }
  return m;
}

/* ── 패스 네트워크 (V9) ─────────────────────────────────────────────── */

export interface NetworkNode { id: number; x: number; y: number; n: number }
export interface NetworkEdge { from: number; to: number; n: number; prog: number }
export interface PassNetwork { nodes: NetworkNode[]; edges: NetworkEdge[]; maxEdge: number }

export function passNetwork(ev: EventsFile, idx: number[], side: Side): PassNetwork {
  const c = ev.cols;
  const acc = new Map<number, { x: number; y: number; n: number }>();
  const edges = new Map<string, NetworkEdge>();

  for (const i of idx) {
    if (c.sd[i] !== side || c.ty[i] !== T.PASS || c.ok[i] !== 1) continue;
    const from = c.pl[i];
    const to = c.rc[i];
    const x = c.x[i];
    const y = c.y[i];
    if (!from || x === null || y === null) continue;

    const a = acc.get(from) ?? { x: 0, y: 0, n: 0 };
    a.x += x; a.y += y; a.n++;
    acc.set(from, a);

    if (!to) continue;
    const key = from < to ? `${from}-${to}` : `${to}-${from}`;
    const e = edges.get(key) ?? { from: Math.min(from, to), to: Math.max(from, to), n: 0, prog: 0 };
    e.n++;
    if (c.fl[i] & F.PROGRESSIVE) e.prog++;
    edges.set(key, e);
  }

  const nodes = [...acc.entries()].map(([id, a]) => ({ id, x: a.x / a.n, y: a.y / a.n, n: a.n }));
  const edgeList = [...edges.values()].filter((e) => e.n >= 2);
  const maxEdge = edgeList.reduce((mx, e) => Math.max(mx, e.n), 1);
  return { nodes, edges: edgeList, maxEdge };
}

/* ── 슛맵 (V10) ────────────────────────────────────────────────────── */

export interface ShotPoint {
  i: number; side: Side; player: number; x: number; y: number;
  xg: number; goal: boolean; onTarget: boolean;
  setPiece: boolean; penalty: boolean; t: number;
}

export function shotsInRange(ev: EventsFile, idx: number[]): ShotPoint[] {
  const c = ev.cols;
  const out: ShotPoint[] = [];
  for (const i of idx) {
    if (c.ty[i] !== T.SHOT) continue;
    const x = c.x[i], y = c.y[i];
    if (x === null || y === null) continue;
    out.push({
      i, side: c.sd[i] as Side, player: c.pl[i], x, y,
      xg: c.xg[i], goal: c.ok[i] === 1,
      onTarget: SHOT_ON_TARGET.has(c.oc[i]),
      setPiece: (c.fl[i] & F.SET_PIECE) !== 0,
      penalty: (c.fl[i] & F.PENALTY) !== 0,
      t: c.t[i],
    });
  }
  return out;
}

/* ── 히트맵 (V12) ──────────────────────────────────────────────────── */

/** 이벤트 기반 격자. 기본은 **매치 프레임**(홈 좌→우, 원정 우→좌).
 *  `attack=true` 로 부르면 그 팀이 좌→우 공격하는 프레임으로 뒤집는다 (팀 간 비교용). */
export function heatFromEvents(
  ev: EventsFile, idx: number[], side: Side,
  types: Set<number>, attack = false,
): number[] {
  const c = ev.cols;
  const bins = new Array<number>(HEAT_NX * HEAT_NY).fill(0);
  for (const i of idx) {
    if (c.sd[i] !== side || !types.has(c.ty[i])) continue;
    const x = c.x[i], y = c.y[i];
    if (x === null || y === null) continue;
    const px = attack ? attackX(x, side) : x;
    const py = attack ? attackY(y, side) : y;
    bins[heatBin(px, py)]++;
  }
  return bins;
}

/** 볼 회수·인터셉트의 실제 위치 (매치 프레임). 격자 버블 대신 실좌표에 작은 표식을 찍는다. */
export interface RecoveryPoint {
  x: number; y: number; t: number;
  player: number;
  intercept: boolean;
}

export function recoveryPoints(ev: EventsFile, idx: number[], side: Side): RecoveryPoint[] {
  const c = ev.cols;
  const out: RecoveryPoint[] = [];
  for (const i of idx) {
    if (c.sd[i] !== side || !RECOVERY.has(c.ty[i])) continue;
    const x = c.x[i];
    const y = c.y[i];
    if (x === null || y === null) continue;
    out.push({
      x, y, t: c.t[i], player: c.pl[i],
      intercept: c.ty[i] === T.INTERCEPTION,
    });
  }
  return out;
}

/* ── 존 흐름 (V11) ─────────────────────────────────────────────────── */

export function zoneFlow(ev: EventsFile, idx: number[], side: Side): number[] {
  const c = ev.cols;
  const m = new Array<number>(ZONES * ZONES).fill(0);
  for (const i of idx) {
    if (c.sd[i] !== side || c.ty[i] !== T.PASS || c.ok[i] !== 1) continue;
    const x = c.x[i], y = c.y[i], ex = c.ex[i], ey = c.ey[i];
    if (x === null || y === null || ex === null || ey === null) continue;
    const a = zoneOf(attackX(x, side), attackY(y, side));
    const b = zoneOf(attackX(ex, side), attackY(ey, side));
    m[a * ZONES + b]++;
  }
  return m;
}

/* ── 장면 ─────────────────────────────────────────────────────────── */

export function scenesInRange(scenes: Scene[], r: Range): Scene[] {
  return scenes.filter((s) => s.t1 >= r.t0 && s.t0 <= r.t1);
}

/* ── 유틸 ─────────────────────────────────────────────────────────── */

export function maxOf(bins: number[]): number {
  let mx = 0;
  for (const v of bins) if (v > mx) mx = v;
  return mx;
}

/** 히트맵 상위 백분위 — 이상치 한 칸이 램프 전체를 삼키지 않도록. */
export function upperQuantile(bins: number[], q = 0.98): number {
  const nz = bins.filter((v) => v > 0).sort((a, b) => a - b);
  if (!nz.length) return 1;
  return nz[Math.min(nz.length - 1, Math.floor(nz.length * q))] || 1;
}
