"use client";

import { useMemo, useState } from "react";
import { AttackArrow, Pitch } from "@/components/Pitch";
import { HeatLayer, HeatLegend } from "@/components/Heat";
import { useTooltip } from "@/components/Tooltip";
import { HEAT_NX, HEAT_NY, heatBin } from "@/lib/pitch";
import { FrameModal, type FramePick } from "@/components/player/FrameModal";
import type { Player } from "@/lib/types";

const PHASES = [
  { key: "all", label: "전체" },
  { key: "ip", label: "우리 팀 점유" },
  { key: "oop", label: "비점유" },
  { key: "trans", label: "전환 5초" },
] as const;
type PhaseKey = (typeof PHASES)[number]["key"];

const BUCKETS: [number, number, string][] = [
  [0, 15, "0–15′"], [15, 30, "15–30′"], [30, 45, "30–45′"],
  [45, 60, "45–60′"], [60, 75, "60–75′"], [75, 999, "75′+"],
];

const PHASE_IN_POSS = 1;
const PHASE_TRANSITION = 2;

function keepPhase(bits: number, phase: PhaseKey): boolean {
  if (phase === "all") return true;
  if (phase === "ip") return (bits & PHASE_IN_POSS) !== 0;
  if (phase === "oop") return (bits & PHASE_IN_POSS) === 0;
  return (bits & PHASE_TRANSITION) !== 0;
}

/** 국면별 히트맵 (V14) + 시간대 (V15).
 *  다른 사이트는 통합 히트맵 하나만 준다. 국면을 나누면 같은 선수가
 *  공격 때와 수비 때 어디에 서는지가 갈려 보인다. */
export function HeatPanel({
  player, color, matchIdx,
}: { player: Player; color: string; matchIdx: number | null }) {
  const [phase, setPhase] = useState<PhaseKey>("all");
  const [bucket, setBucket] = useState<number | null>(null);

  const { bins, total } = useMemo(() => {
    const grid = new Array<number>(HEAT_NX * HEAT_NY).fill(0);
    let n = 0;
    for (const [x, y, bits, mi, min] of player.touches) {
      if (matchIdx !== null && mi !== matchIdx) continue;
      if (!keepPhase(bits, phase)) continue;
      if (bucket !== null && (min < BUCKETS[bucket][0] || min >= BUCKETS[bucket][1])) continue;
      grid[heatBin(x, y)]++;
      n++;
    }
    return { bins: grid, total: n };
  }, [player.touches, matchIdx, phase, bucket]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="radiogroup" aria-label="국면" className="flex gap-1">
          {PHASES.map((p) => (
            <button key={p.key} role="radio" aria-checked={phase === p.key}
              onClick={() => setPhase(p.key)}
              className={`rounded-sm px-2.5 py-1 text-[13px] transition-colors ${
                phase === p.key
                  ? "bg-surface-2 text-ink-1 ring-1 ring-line-strong"
                  : "text-ink-3 hover:text-ink-2"}`}>
              {p.label}
            </button>
          ))}
        </div>
        <div role="radiogroup" aria-label="시간대" className="flex gap-1">
          {BUCKETS.map(([, , lab], i) => (
            <button key={lab} role="radio" aria-checked={bucket === i}
              onClick={() => setBucket(bucket === i ? null : i)}
              className={`num rounded-sm px-2 py-1 text-[12px] transition-colors ${
                bucket === i
                  ? "bg-surface-2 text-ink-1 ring-1 ring-line-strong"
                  : "text-ink-3 hover:text-ink-2"}`}>
              {lab}
            </button>
          ))}
        </div>
      </div>

      <Pitch overlayLines label={`${player.name} 히트맵`}>
        <HeatLayer bins={bins} color={color} />
        <AttackArrow color={color} />
      </Pitch>
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <HeatLegend color={color} label="터치 밀도" />
        <p className="num text-[12px] text-ink-3">
          {PHASES.find((p) => p.key === phase)!.label}
          {bucket !== null ? ` · ${BUCKETS[bucket][2]}` : ""} · 터치 {total}
        </p>
      </div>
    </div>
  );
}

/** 캐리 맵 (V17) — 3m 이상 운반만, 긴 순으로 최대 400개. */
export function CarryPanel({
  player, color, matchIdx,
}: { player: Player; color: string; matchIdx: number | null }) {
  const [minDist, setMinDist] = useState(0);
  const shown = player.carries.filter(
    (c) => c[4] >= minDist && (matchIdx === null || c[5] === matchIdx));
  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <label className="flex items-center gap-2 text-[13px] text-ink-2">
          최소 거리
          <input type="range" min={0} max={40} step={5} value={minDist}
            onChange={(e) => setMinDist(Number(e.target.value))}
            className="h-1 w-40 accent-[var(--away)]" />
          <span className="num w-10 text-ink-1">{minDist}m</span>
        </label>
        <span className="num text-[13px] text-ink-3">{shown.length}회</span>
      </div>
      <Pitch label={`${player.name} 캐리 맵`}>
        {shown.map((c, i) => (
          <g key={i}>
            <line x1={c[0]} y1={c[1]} x2={c[2]} y2={c[3]}
              stroke={color} strokeWidth={0.35} opacity={0.5} strokeLinecap="round" />
            <circle cx={c[2]} cy={c[3]} r={0.6} fill={color} opacity={0.75} />
          </g>
        ))}
        <AttackArrow color={color} />
      </Pitch>
      <p className="mt-2 text-[13px] text-ink-3">
        점이 도착 지점. 3m 이상 운반만 표시하며, 긴 것부터 최대 400개.
      </p>
    </div>
  );
}

/** 수신 맵 (V18·V19) — 360 이 있어야만 나오는 두 가지를 색으로 구분한다. */
export function ReceptionPanel({
  player, color, oppColor, matchIdx,
}: { player: Player; color: string; oppColor: string; matchIdx: number | null }) {
  const { show, hide } = useTooltip();
  const [pick, setPick] = useState<FramePick | null>(null);
  const [only, setOnly] = useState<"all" | "between" | "press">("all");
  const inMatch = player.receptions.filter((r) => matchIdx === null || r[4] === matchIdx);
  const list = inMatch.filter((r) =>
    only === "all" ? true : only === "between" ? r[3] === 1 : r[2] >= 1);
  const nBetween = inMatch.filter((r) => r[3] === 1).length;
  const nPress = inMatch.filter((r) => r[2] >= 1).length;
  const noFF = inMatch.filter((r) => r[2] < 0).length;

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-1">
        {([
          ["all", `전체 ${inMatch.length}`],
          ["between", `라인 사이 ${nBetween}`],
          ["press", `압박 속 ${nPress}`],
        ] as const).map(([k, lab]) => (
          <button key={k} onClick={() => setOnly(k)} aria-pressed={only === k}
            className={`rounded-sm px-2.5 py-1 text-[13px] transition-colors ${
              only === k ? "bg-surface-2 text-ink-1 ring-1 ring-line-strong" : "text-ink-3 hover:text-ink-2"}`}>
            {lab}
          </button>
        ))}
      </div>
      <Pitch label={`${player.name} 수신 맵`}>
        {list.map((r, i) => {
          const between = r[3] === 1;
          const pressed = r[2] >= 1;
          return (
            <circle key={i} cx={r[0]} cy={r[1]}
              r={between ? 1.35 : 0.8}
              fill={between ? color : "none"}
              stroke={between ? "var(--ink-1)" : color}
              strokeWidth={between ? 0.2 : 0.4}
              opacity={pressed ? 1 : 0.55}
              onPointerEnter={(e) => show(e, (
                <>
                  {between ? <b>라인 사이에서 받음</b> : "수신"}
                  <br />{r[2] < 0 ? "360 프레임 없음" : `3m 내 상대 ${r[2]}명`}
                  <br /><span className="text-ink-3">클릭하면 그 순간 배치</span>
                </>
              ))}
              onPointerLeave={hide}
              onClick={() => {
                hide();
                setPick({
                  mi: r[4], eventIndex: r[5], minute: r[6],
                  between, opp3m: r[2],
                });
              }}
              style={{ cursor: "pointer" }} />
          );
        })}
        <AttackArrow color={color} />
      </Pitch>
      <div className="mt-2 space-y-1 text-[13px] text-ink-3">
        <p>
          <span className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle"
            style={{ background: color }} aria-hidden /> 채운 점 = 상대 수비·미드 라인 사이에서 받은 것 ·
          진한 점 = 3m 안에 상대가 있는 상태에서 받은 것
        </p>
        <p>점을 클릭하면 그 순간 양 팀이 어디 있었는지 보여준다.</p>
        {noFF > 0 && <p>{noFF}회는 그 순간 360 프레임이 없어 압박 여부를 알 수 없다.</p>}
      </div>

      {pick && (
        <FrameModal
          pick={pick}
          match={player.matches[pick.mi]}
          teamName={player.team}
          color={color}
          oppColor={oppColor}
          playerName={player.nick ?? player.name}
          onClose={() => setPick(null)}
        />
      )}
    </div>
  );
}
