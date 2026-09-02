"use client";

import { useTooltip } from "@/components/Tooltip";

/** 패스 소나 — 방향 12분할 × 거리 3구간. 반지름은 횟수, 색 농도는 성공률.
 *  **위쪽이 전방**이다. 피치 그림은 좌→우 공격이지만 소나는 방향만 보는 극좌표라
 *  위를 전방으로 두는 편이 각도를 읽기 쉽다. */
const DIRS = 12;
const DIST_LABEL = ["15m 미만", "15–30m", "30m 이상"];
const RING = [26, 46, 66];

export function Sonar({
  cells, color,
}: {
  cells: { dir: number; d: number; n: number; ok: number }[];
  color: string;
}) {
  const { show, hide } = useTooltip();
  const cx = 80, cy = 80;
  const maxN = cells.reduce((m, c) => Math.max(m, c.n), 1);

  // -π/2 회전: 전방(각 0)이 위를 향하게 한다
  const wedge = (dir: number, r0: number, r1: number) => {
    const a0 = (Math.PI * 2 * dir) / DIRS - Math.PI - Math.PI / 2;
    const a1 = (Math.PI * 2 * (dir + 1)) / DIRS - Math.PI - Math.PI / 2;
    const p = (a: number, r: number) => `${cx + Math.cos(a) * r} ${cy + Math.sin(a) * r}`;
    return `M ${p(a0, r0)} A ${r0} ${r0} 0 0 1 ${p(a1, r0)} L ${p(a1, r1)} A ${r1} ${r1} 0 0 0 ${p(a0, r1)} Z`;
  };

  return (
    <div>
      <svg viewBox="0 0 160 168" className="block w-full max-w-[300px]" role="img"
        aria-label="패스 소나 — 방향별 패스 횟수와 성공률. 위쪽이 전방">
        {RING.map((r) => (
          <circle key={r} cx={cx} cy={cy} r={r} fill="none" stroke="var(--line)" strokeWidth={0.75} />
        ))}
        {cells.map((c) => {
          const inner = c.d === 0 ? 6 : RING[c.d - 1];
          const outer = inner + (RING[c.d] - inner) * Math.max(0.12, Math.sqrt(c.n / maxN));
          const rate = c.n ? c.ok / c.n : 0;
          return (
            <path key={`${c.dir}-${c.d}`} d={wedge(c.dir, inner, outer)}
              fill={color} opacity={0.2 + rate * 0.7}
              stroke="var(--surface-1)" strokeWidth={0.6}
              onPointerEnter={(e) => show(e, (
                <>
                  <b>{DIST_LABEL[c.d]}</b><br />
                  패스 {c.n}회 · 성공 {c.ok}회 ({Math.round(rate * 100)}%)
                </>
              ))}
              onPointerLeave={hide} style={{ cursor: "pointer" }} />
          );
        })}
        <circle cx={cx} cy={cy} r={5} fill="var(--surface-2)" stroke="var(--line-strong)" strokeWidth={0.75} />
        <text x={cx} y={9} textAnchor="middle" fontSize={9.5} fill="var(--ink-3)">↑ 전방</text>
        <text x={cx} y={160} textAnchor="middle" fontSize={9.5} fill="var(--ink-3)">후방</text>
      </svg>
    </div>
  );
}
