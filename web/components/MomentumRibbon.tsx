"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import type { Marker, Timeline } from "@/lib/types";
import type { Range } from "@/lib/analysis";
import { shortName } from "@/lib/format";

/** 페이지의 척추. 카드 안의 차트가 아니라 전면 리본이며, 여기를 끌면 아래가 전부 다시 계산된다.
 *
 *  단일 축 원칙: 모멘텀(-1~1)과 누적 xG(0~n)는 축이 다르므로 겹치지 않는다.
 *  x 축만 공유하는 스몰 멀티플로 위아래에 나눠 그린다.
 */

const RIBBON_H = 116;
const XG_H = 52;
const AXIS_H = 22;
const PAD_L = 0;

interface Props {
  timeline: Timeline;
  homeName: string;
  awayName: string;
  playerNames: Map<number, string>;
  range: Range;
  onRange: (r: Range | null) => void;
}

export function MomentumRibbon({
  timeline, homeName, awayName, playerNames, range, onRange,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ a: number; b: number } | null>(null);
  const [hover, setHover] = useState<number | null>(null);

  const end = timeline.end_min;
  const W = 1000;
  const xOf = useCallback((min: number) => PAD_L + (min / end) * (W - PAD_L), [end]);
  const minOf = useCallback(
    (px: number) => Math.max(0, Math.min(end, ((px - PAD_L) / (W - PAD_L)) * end)),
    [end],
  );

  const mom = timeline.series.mom;
  const xgH = timeline.series.xg_h;
  const xgA = timeline.series.xg_a;
  const xgMax = Math.max(xgH[xgH.length - 1] ?? 0, xgA[xgA.length - 1] ?? 0, 0.6);

  /** 모멘텀 발산 면적 — 위쪽 홈 색, 아래쪽 원정 색. 범주형 쌍이 곧 발산 쌍. */
  const areas = useMemo(() => {
    const mid = RIBBON_H / 2;
    const y = (v: number) => mid - v * (mid - 6);
    const build = (sign: 1 | -1) => {
      let d = `M ${xOf(0)} ${mid}`;
      mom.forEach((v, i) => {
        const clipped = sign > 0 ? Math.max(0, v) : Math.min(0, v);
        d += ` L ${xOf(i).toFixed(2)} ${y(clipped).toFixed(2)}`;
      });
      d += ` L ${xOf(mom.length - 1).toFixed(2)} ${mid} Z`;
      return d;
    };
    return { home: build(1), away: build(-1), mid };
  }, [mom, xOf]);

  const xgPath = useCallback(
    (series: number[]) => {
      let d = "";
      series.forEach((v, i) => {
        const px = xOf(i);
        const py = XG_H - (v / xgMax) * (XG_H - 6);
        d += i === 0 ? `M ${px} ${py}` : ` H ${px.toFixed(2)} V ${py.toFixed(2)}`;
      });
      return d;
    },
    [xOf, xgMax],
  );

  /** 골이 1분 안에 몰리면 라벨이 겹친다. 위/아래 두 단으로 어긋나게 쌓는다. */
  const goals = useMemo(() => {
    const list = timeline.markers
      .filter((m) => m.k === "goal" || m.k === "own_goal")
      .sort((a, b) => a.m - b.m);
    const lastByLane: number[] = [-99, -99];
    return list.map((m) => {
      const lane = m.m - lastByLane[0] >= end * 0.06 ? 0 : 1;
      lastByLane[lane] = m.m;
      return { m, lane };
    });
  }, [timeline.markers, end]);
  const others = timeline.markers.filter((m) => m.k !== "goal" && m.k !== "own_goal");

  const pointerMin = (e: React.PointerEvent) => {
    const el = wrapRef.current;
    if (!el) return 0;
    const r = el.getBoundingClientRect();
    return minOf(((e.clientX - r.left) / r.width) * W);
  };

  const onDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const m = pointerMin(e);
    setDrag({ a: m, b: m });
  };
  const onMove = (e: React.PointerEvent) => {
    const m = pointerMin(e);
    setHover(m);
    if (drag) setDrag({ ...drag, b: m });
  };
  const onUp = () => {
    if (!drag) return;
    const a = Math.min(drag.a, drag.b);
    const b = Math.max(drag.a, drag.b);
    setDrag(null);
    if (b - a < 1.5) onRange(null);
    else onRange({ t0: Math.floor(a) * 60, t1: Math.ceil(b) * 60 + 59 });
  };

  const selA = drag ? Math.min(drag.a, drag.b) : range.t0 / 60;
  const selB = drag ? Math.max(drag.a, drag.b) : range.t1 / 60;
  const full = !drag && range.t0 <= 0 && range.t1 >= end * 60;

  const stepKeys = (v: number) => (v === 0 ? "0" : v.toFixed(2));

  return (
    <div className="select-none">
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="flex items-center gap-4">
          <Legend color="var(--home)" name={homeName} />
          <Legend color="var(--away)" name={awayName} />
        </div>
        <p className="eyebrow">
          {full ? "경기 전체 · 리본을 끌어 구간 선택" : `선택 ${Math.floor(selA)}′–${Math.ceil(selB)}′ · 클릭하면 해제`}
        </p>
      </div>

      <div
        ref={wrapRef}
        className="relative cursor-crosshair rounded-sm bg-surface-1 ring-1 ring-line"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={() => setHover(null)}
      >
        <svg
          viewBox={`0 0 ${W} ${RIBBON_H + XG_H + AXIS_H}`}
          className="block w-full"
          style={{ height: "auto", touchAction: "none" }}
          role="img"
          aria-label={`모멘텀 리본. ${homeName}이 위, ${awayName}이 아래. 끌어서 구간을 선택합니다.`}
        >
          {/* 하프 경계 */}
          {timeline.periods.filter((p) => p.p < 5).map((p) => (
            <line
              key={p.p}
              x1={xOf(p.start / 60)} x2={xOf(p.start / 60)}
              y1={0} y2={RIBBON_H + XG_H}
              stroke="var(--line-strong)" strokeWidth={1}
            />
          ))}

          {/* 모멘텀 — 발산 면적 */}
          <path d={areas.home} fill="var(--home)" opacity={0.62} />
          <path d={areas.away} fill="var(--away)" opacity={0.62} />
          <line
            x1={0} x2={W} y1={areas.mid} y2={areas.mid}
            stroke="var(--line-strong)" strokeWidth={0.8}
          />

          {/* 선택 밖 구간을 덮어 초점을 만든다 */}
          {!full && (
            <>
              <rect x={0} y={0} width={xOf(selA)} height={RIBBON_H + XG_H}
                fill="var(--surface-0)" opacity={0.72} />
              <rect x={xOf(selB)} y={0} width={W - xOf(selB)} height={RIBBON_H + XG_H}
                fill="var(--surface-0)" opacity={0.72} />
              {[selA, selB].map((m, i) => (
                <line key={i} x1={xOf(m)} x2={xOf(m)} y1={0} y2={RIBBON_H + XG_H}
                  stroke="var(--ink-1)" strokeWidth={1.25} />
              ))}
            </>
          )}

          {/* 마커 — 골은 직접 라벨, 나머지는 틱 */}
          {others.map((m, i) => (
            <MarkerTick key={`o${i}`} m={m} x={xOf(m.m)} mid={areas.mid} />
          ))}
          {goals.map(({ m, lane }, i) => {
            const x = xOf(m.m);
            const up = m.s === 0;
            const labelY = up ? 8 + lane * 12 : RIBBON_H - 2 - lane * 12;
            const tickTop = up ? labelY + 2 : areas.mid;
            const tickBot = up ? areas.mid : labelY - 8;
            return (
              <g key={`g${i}`}>
                <line x1={x} x2={x} y1={tickTop} y2={tickBot}
                  stroke="var(--ink-1)" strokeWidth={0.8} opacity={0.35} />
                <circle cx={x} cy={areas.mid} r={4.5} fill={up ? "var(--home)" : "var(--away)"}
                  stroke="var(--surface-1)" strokeWidth={1.6} />
                <text
                  x={x} y={labelY} textAnchor="middle" className="num"
                  fontSize={11} fill="var(--ink-2)"
                >
                  {m.pl ? shortName(playerNames.get(m.pl) ?? "") : "자책"} {m.m}′
                </text>
              </g>
            );
          })}

          {/* 누적 xG — 축이 다르므로 겹치지 않고 아래에 따로 */}
          <g transform={`translate(0 ${RIBBON_H})`}>
            <rect x={0} y={0} width={W} height={XG_H} fill="var(--surface-2)" opacity={0.4} />
            <path d={xgPath(xgH)} fill="none" stroke="var(--home)" strokeWidth={2} />
            <path d={xgPath(xgA)} fill="none" stroke="var(--away)" strokeWidth={2} />
            <text x={6} y={12} className="num" fontSize={11} fill="var(--ink-3)">
              누적 xG · 최대 {xgMax.toFixed(2)}
            </text>
          </g>

          {/* x 축 */}
          <g transform={`translate(0 ${RIBBON_H + XG_H})`}>
            {tickMinutes(end).map((m) => (
              <g key={m}>
                <line x1={xOf(m)} x2={xOf(m)} y1={0} y2={4} stroke="var(--line-strong)" strokeWidth={1} />
                <text x={xOf(m)} y={15} textAnchor="middle" className="num" fontSize={11} fill="var(--ink-3)">
                  {m}′
                </text>
              </g>
            ))}
          </g>

          {hover !== null && (
            <line x1={xOf(hover)} x2={xOf(hover)} y1={0} y2={RIBBON_H + XG_H}
              stroke="var(--ink-2)" strokeWidth={0.75} opacity={0.6} pointerEvents="none" />
          )}
        </svg>

        {hover !== null && (
          <div
            className="pointer-events-none absolute top-1 z-10 -translate-x-1/2 rounded-sm bg-surface-2 px-2 py-1 text-[12px] shadow-sm ring-1 ring-line"
            style={{ left: `${(xOf(hover) / W) * 100}%` }}
          >
            <span className="num">{Math.round(hover)}′</span>
            <span className="ml-2 num" style={{ color: "var(--home)" }}>
              {stepKeys(xgH[Math.min(Math.round(hover), xgH.length - 1)] ?? 0)}
            </span>
            <span className="ml-1.5 num" style={{ color: "var(--away)" }}>
              {stepKeys(xgA[Math.min(Math.round(hover), xgA.length - 1)] ?? 0)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function Legend({ color, name }: { color: string; name: string }) {
  return (
    <span className="flex items-center gap-1.5 text-[14px]">
      <span className="h-2.5 w-2.5 rounded-[1px]" style={{ background: color }} aria-hidden />
      {name}
    </span>
  );
}

function MarkerTick({ m, x, mid }: { m: Marker; x: number; mid: number }) {
  const up = m.s === 0;
  const y = up ? mid - 9 : mid + 9;
  if (m.k === "card") {
    const red = String(m.d.card).includes("Red") || String(m.d.card).includes("Second");
    return (
      <rect x={x - 1.1} y={y - 4} width={2.2} height={8} rx={0.5}
        fill={red ? "var(--card-red)" : "var(--card-yellow)"} />
    );
  }
  if (m.k === "shift") {
    return <rect x={x - 2} y={y - 2} width={4} height={4} fill="var(--ink-3)" opacity={0.85} />;
  }
  return (
    <path
      d={`M ${x} ${up ? y - 3.4 : y + 3.4} L ${x - 3} ${up ? y + 2 : y - 2} L ${x + 3} ${up ? y + 2 : y - 2} Z`}
      fill="var(--ink-3)" opacity={0.75}
    />
  );
}

function tickMinutes(end: number): number[] {
  const step = end > 100 ? 15 : 10;
  const out: number[] = [];
  for (let m = 0; m <= end; m += step) out.push(m);
  return out;
}
