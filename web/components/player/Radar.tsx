"use client";

import { useTooltip } from "@/components/Tooltip";

/** 역할 지문 — 같은 포지션군 안에서의 백분위. 원시 per90 을 쓰지 않는 이유는
 *  센터백의 패스 15회와 윙어의 패스 15회가 전혀 다른 뜻이기 때문이다. */
export interface RadarSeries {
  name: string;
  pct: Record<string, number>;
  color: string;
}

export function Radar({
  axes, series, reference,
}: {
  axes: { key: string; label: string }[];
  series: RadarSeries[];
  /** 비교 기준 집단을 그대로 적은 문구. 예: "미드필더 85명" */
  reference: string;
}) {
  const { show, hide } = useTooltip();
  const R = 66;
  const cx = 150, cy = 100;
  const k = axes.length;
  const pt = (i: number, r: number): [number, number] => {
    const a = (Math.PI * 2 * i) / k - Math.PI / 2;
    return [cx + Math.cos(a) * R * r, cy + Math.sin(a) * R * r];
  };
  const polys = series.map((s) =>
    axes.map((ax, i) => pt(i, (s.pct[ax.key] ?? 0) / 100).join(",")).join(" "));

  return (
    <div>
      <svg viewBox="0 0 300 200" className="block w-full" role="img"
        aria-label={`역할 지문 — ${reference} 중 백분위`}>
        {[0.25, 0.5, 0.75, 1].map((r) => (
          <polygon key={r}
            points={axes.map((_, i) => pt(i, r).join(",")).join(" ")}
            fill="none" stroke="var(--line)" strokeWidth={r === 1 ? 1 : 0.75} />
        ))}
        {axes.map((_, i) => {
          const [x, y] = pt(i, 1);
          return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--line)" strokeWidth={0.75} />;
        })}
        {polys.map((poly, si) => (
          <polygon key={series[si].name} points={poly}
            fill={series[si].color} fillOpacity={series.length > 1 ? 0.14 : 0.25}
            stroke={series[si].color} strokeWidth={2} />
        ))}
        {axes.map((ax, i) => {
          // 라벨이 길면 가운데 정렬로는 차트와 겹친다. 축 위치에 따라 바깥으로 밀어 정렬한다.
          // 좌우 축은 정렬 자체가 글자를 바깥으로 밀어내므로 반지름을 더 짧게 잡아야
          // 위·대각 라벨과 팔각형까지의 거리가 비슷해 보인다.
          const dxRaw = Math.cos((Math.PI * 2 * i) / k - Math.PI / 2);
          const anchor = Math.abs(dxRaw) < 0.35 ? "middle" : dxRaw > 0 ? "start" : "end";
          const [lx, ly] = pt(i, anchor === "middle" ? 1.14 : 1.04);
          const ox = anchor === "middle" ? 0 : dxRaw > 0 ? 2 : -2;
          return (
            <g key={ax.key}>
              {series.map((s) => {
                const v = s.pct[ax.key] ?? 0;
                const [x, y] = pt(i, v / 100);
                return (
                  <circle key={s.name} cx={x} cy={y} r={3} fill={s.color}
                    onPointerEnter={(e) => show(e, (
                      <>
                        <b>{ax.label}</b> · {s.name}
                        <br />{reference} 중 상위 {(100 - v).toFixed(0)}%
                      </>
                    ))}
                    onPointerLeave={hide} style={{ cursor: "pointer" }} />
                );
              })}
              <text x={lx + ox} y={ly + 3} textAnchor={anchor} fontSize={9.5} fill="var(--ink-3)">
                {ax.label}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-3">
        <span>{reference} 대비 백분위 · 바깥일수록 상위</span>
        {series.length > 1 && series.map((s) => (
          <span key={s.name} className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-[1px]" style={{ background: s.color }} aria-hidden />
            {s.name}
          </span>
        ))}
      </div>
    </div>
  );
}
