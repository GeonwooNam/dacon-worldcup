/** 빌드업 대형 — 지공 상황의 '완전한' 배치 스냅샷.
 *
 *  이 분석이 성립하는 이유: **팀 소속만 알면 되고 선수 신원은 필요 없다.**
 *  360 프리즈프레임에는 teammate 플래그가 있으므로 M0 스파이크가 확인한
 *  신원 추정 정확도 45.9% 라는 제약과 무관하다.
 *
 *  표본 (전체 64경기 실측): 지공 패스 프레임 25,623개 중
 *  **아군 필드플레이어 10명이 모두 잡힌 프레임 2,960개** (경기당 46개).
 */
import type { Frames, Frame } from "./frames";
import type { EventsFile, Side } from "./types";
import type { Range } from "./analysis";
import { F, T } from "./enums";
import { PITCH_X, PITCH_Y } from "./pitch";

/** 지공으로 보는 play_pattern: 정규 플레이 · 골킥 · 골키퍼로부터.
 *  역습(6)·코너(2)·프리킥(3)·스로인(4)은 배치가 상황에 종속돼 빌드업 구조로 읽을 수 없다. */
const SETTLED_PATTERNS = new Set([1, 7, 8]);

/** 상대 최종수비 라인이 자기 골문에서 이 거리 안쪽이면 로우블록.
 *  경계값은 전체 2,960개 표본의 삼분위(40.4m / 53.0m)에서 가져왔다. */
export const BLOCK_LOW = 40;
export const BLOCK_MID = 53;

export type BlockClass = "low" | "mid" | "high";

/** '블록'은 수비하는 쪽이 세우는 것이므로 항상 **상대 기준**이다.
 *  우리 팀 라인으로 바꾸면 "어떤 블록을 상대로 빌드업했나"가 아니라
 *  "우리 라인이 얼마나 높았나"가 되어 다른 질문에 답하게 된다. */
export const BLOCK_LABEL: Record<BlockClass, string> = {
  low: "상대 로우블록", mid: "상대 미들블록", high: "상대 하이블록",
};

/** 팀 이름을 넣은 라벨. 화면이 넓은 곳에서 쓴다. */
export const blockLabelWith = (k: BlockClass, oppName: string) =>
  `${oppName} ${BLOCK_LABEL[k].replace("상대 ", "")}`;

export const BLOCK_HINT: Record<BlockClass, string> = {
  low: `상대 최종수비 라인이 자기 골문에서 ${BLOCK_LOW}m 이내 — 내려앉아 막는 상대`,
  mid: `상대 최종수비 라인 ${BLOCK_LOW}~${BLOCK_MID}m — 중원에서 기다리는 상대`,
  high: `상대 최종수비 라인이 ${BLOCK_MID}m 밖 — 라인을 올려 압박하는 상대`,
};

export interface BuildupSnapshot {
  eventIndex: number;
  t: number;
  side: Side;
  /** 매치 프레임 좌표 (그리기용) */
  own: { x: number; y: number }[];
  opp: { x: number; y: number }[];
  keeper: { x: number; y: number } | null;
  ball: { x: number; y: number } | null;
  /** 자기 골문 기준 상대 최종수비 라인 높이(m) */
  blockHeight: number;
  block: BlockClass;
  /** 매치 프레임에서의 상대 최종라인·압박선 x */
  backLineX: number;
  pressLineX: number;
  /** [압박선 뒤, 라인 사이, 최종라인 너머] — 합이 10.
   *  카드 앞면에는 적지 않는다(포메이션처럼 읽혀 오해를 부른다). 툴팁에서만 보여준다. */
  split: [number, number, number];
}

export function buildupSnapshots(
  frames: Frames, ev: EventsFile, range: Range, side: Side,
): BuildupSnapshot[] {
  const c = ev.cols;
  const out: BuildupSnapshot[] = [];
  const wantHome = side === 0;
  const toAttack = (x: number) => (side === 0 ? x : PITCH_X - x);
  const toMatch = (ax: number) => (side === 0 ? ax : PITCH_X - ax);

  for (const f of frames.frames) {
    const i = f.eventIndex;
    if (i >= ev.n || c.pe[i] >= 5) continue;
    if (c.ty[i] !== T.PASS || c.sd[i] !== side) continue;
    if (!SETTLED_PATTERNS.has(c.pt[i]) || (c.fl[i] & F.SET_PIECE)) continue;
    if (c.t[i] < range.t0 || c.t[i] > range.t1) continue;

    const own: { x: number; y: number }[] = [];
    const opp: { x: number; y: number }[] = [];
    const oppAx: number[] = [];
    let keeper: { x: number; y: number } | null = null;

    frames.eachPlayer(f, (x, y, isHome, _actor, isKeeper) => {
      const mine = isHome === wantHome;
      if (isKeeper) {
        if (mine) keeper = { x, y };
        return;
      }
      if (mine) own.push({ x, y });
      else {
        opp.push({ x, y });
        oppAx.push(toAttack(x));
      }
    });

    // 10명 전원이 잡힌 프레임만. 상대는 블록을 추정할 만큼(7명) 보여야 한다.
    if (own.length !== 10 || oppAx.length < 7) continue;

    const sorted = [...oppAx].sort((a, b) => a - b);
    const pressAx = (sorted[0] + sorted[1]) / 2;                       // 상대 최전방 2명
    const backAx = sorted.slice(-4).reduce((s, v) => s + v, 0) / 4;    // 상대 최종수비 4명
    const blockHeight = PITCH_X - backAx;

    const split: [number, number, number] = [0, 0, 0];
    for (const p of own) {
      const ax = toAttack(p.x);
      split[ax < pressAx ? 0 : ax < backAx ? 1 : 2]++;
    }

    out.push({
      eventIndex: i,
      t: c.t[i],
      side,
      own, opp, keeper,
      ball: c.x[i] === null || c.y[i] === null ? null : { x: c.x[i]!, y: c.y[i]! },
      blockHeight,
      block: blockHeight < BLOCK_LOW ? "low" : blockHeight < BLOCK_MID ? "mid" : "high",
      backLineX: toMatch(backAx),
      pressLineX: toMatch(pressAx),
      split,
    });
  }
  return out;
}

/** 블록 유형별 개수와 평균 라인 높이. */
export function summarize(snaps: BuildupSnapshot[]) {
  const byClass: Record<BlockClass, BuildupSnapshot[]> = { low: [], mid: [], high: [] };
  for (const s of snaps) byClass[s.block].push(s);
  return (["low", "mid", "high"] as BlockClass[]).map((k) => ({
    key: k,
    list: byClass[k],
    avgHeight: byClass[k].length
      ? byClass[k].reduce((s, x) => s + x.blockHeight, 0) / byClass[k].length
      : null,
  }));
}
