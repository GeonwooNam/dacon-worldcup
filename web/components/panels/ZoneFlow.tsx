"use client";

import { useTooltip } from "@/components/Tooltip";
import { ZONES, ZONE_COLS, ZONE_COL_LABEL, ZONE_ROWS, ZONE_ROW_LABEL } from "@/lib/pitch";

/** 존 흐름 — 18존(가로 6밴드 x 세로 3레인) 사이 성공 패스의 이동.
 *  3분면(40m)은 너무 굵어서 '수비 후방'과 '수비 전방'이 뭉쳐 보였다. */
export function ZoneFlowPanel({
  flow, color, teamName, side,
}: {
  flow: number[]; color: string; teamName: string; side: 0 | 1;
}) {
  const { show, hide } = useTooltip();
  // 실제 피치 비율(120 x 80)에 맞춘다. 정사각 격자는 피치로 안 읽혔다.
  const W = 480;
  const H = Math.round((W * 80) / 120);
  const cw = W / ZONE_COLS;
  const ch = H / ZONE_ROWS;

  /** 존 번호는 항상 '자기 골문 → 상대 골문' 기준이다.
   *  원정팀은 실제로 오른쪽에서 왼쪽으로 공격하므로 그리는 위치만 180° 돌린다. */
  const mirror = side === 1;
  const place = (z: number): [number, number] => {
    const col = (z / ZONE_ROWS) | 0;
    const lane = z % ZONE_ROWS;
    return [mirror ? ZONE_COLS - 1 - col : col, mirror ? ZONE_ROWS - 1 - lane : lane];
  };
  const center = (z: number): [number, number] => {
    const [col, lane] = place(z);
    return [col * cw + cw / 2, lane * ch + ch / 2];
  };

  const outgoing = new Array(ZONES).fill(0);
  flow.forEach((v, i) => { outgoing[(i / ZONES) | 0] += v; });
  const maxOut = Math.max(...outgoing, 0);
  
  const links = flow
    .map((n, i) => ({ from: (i / ZONES) | 0, to: i % ZONES, n }))
    .filter((l) => l.n > 0 && l.from !== l.to)
    .sort((a, b) => b.n - a.n)
    .slice(0, 24);
  const maxL = Math.max(...links.map((l) => l.n), 1);

  return (
    <div>
      <svg
        viewBox={`-30 -8 ${W + 40} ${H + 44}`}
        className="block w-full" role="img"
        aria-label={`${teamName} 존 간 패스 흐름 — 가로 6밴드 세로 3레인`}
      >
        {/* 칸의 농담 = 그 존에서 출발한 패스 수. 최댓값 대비 제곱근으로 눌러
            상위 한두 칸이 나머지를 전부 회색으로 만들지 않게 한다. */}
        {Array.from({ length: ZONES }, (_, z) => {
          const [col, lane] = place(z);
          const r = maxOut ? Math.sqrt(outgoing[z] / maxOut) : 0;
          return (
            <rect
              key={z} x={col * cw} y={lane * ch} width={cw} height={ch}
              fill={color} opacity={outgoing[z] ? 0.05 + r * 0.42 : 0}
              stroke="var(--line)" strokeWidth={1}
            />
          );
        })}

        {links.map((l, i) => {
          const [ax, ay] = center(l.from);
          const [bx, by] = center(l.to);
          return (
            <line
              key={i} x1={ax} y1={ay} x2={bx} y2={by}
              stroke={color} strokeWidth={1 + (l.n / maxL) * 6}
              opacity={0.25 + (l.n / maxL) * 0.45} strokeLinecap="round"
              onPointerEnter={(ev) => show(ev, (
                <>
                  <b>{zoneName(l.from)} → {zoneName(l.to)}</b>
                  <br />성공 패스 {l.n}회
                </>
              ))}
              onPointerLeave={hide}
              style={{ cursor: "pointer" }}
            />
          );
        })}

        {Array.from({ length: ZONES }, (_, z) => {
          const [cx, cy] = center(z);
          return (
            <g key={z}>
              <circle cx={cx} cy={cy} r={13} fill="var(--surface-1)"
                stroke="var(--line-strong)" strokeWidth={1} />
              <text x={cx} y={cy + 4} textAnchor="middle" className="num"
                fontSize={12} fill="var(--ink-1)">
                {outgoing[z]}
              </text>
            </g>
          );
        })}

        {/* 가로 밴드 이름 — 6칸이라 짧게 끊고, 방향은 축으로 따로 알린다 */}
        {ZONE_COL_LABEL.map((lab, i) => {
          const col = mirror ? ZONE_COLS - 1 - i : i;
          return (
            <text key={lab} x={col * cw + cw / 2} y={H + 13} textAnchor="middle"
              fontSize={11} fill="var(--ink-3)">
              {lab}
            </text>
          );
        })}
        {/* 화살표는 그 팀이 실제로 공격하는 방향을 가리킨다 */}
        <line x1={0} y1={H + 22} x2={W} y2={H + 22} stroke="var(--line-strong)" strokeWidth={0.75} />
        <path
          d={mirror
            ? `M0 ${H + 22} L6 ${H + 19} L6 ${H + 25} Z`
            : `M${W} ${H + 22} L${W - 6} ${H + 19} L${W - 6} ${H + 25} Z`}
          fill="var(--line-strong)"
        />
        <text x={mirror ? W : 0} y={H + 31} textAnchor={mirror ? "end" : "start"}
          fontSize={10.5} fill="var(--ink-3)">자기 골문</text>
        <text x={mirror ? 0 : W} y={H + 31} textAnchor={mirror ? "start" : "end"}
          fontSize={10.5} fill="var(--ink-3)">상대 골문</text>
        {ZONE_ROW_LABEL.map((lab, i) => {
          const lane = mirror ? ZONE_ROWS - 1 - i : i;
          return (
            <text key={lab} x={-8} y={lane * ch + ch / 2 + 4} textAnchor="end"
              fontSize={12} fill="var(--ink-3)">
              {lab}
            </text>
          );
        })}
      </svg>
      <p className="mt-2 text-[14px] text-ink-3">
        원 안 숫자는 그 존에서 <b className="text-ink-2">출발한</b> 성공 패스 수.
        선은 상위 24개 경로만 그린다. 밴드 번호는 클수록 상대 골문에 가깝다.
      </p>
    </div>
  );
}

function zoneName(z: number): string {
  return `${ZONE_COL_LABEL[(z / ZONE_ROWS) | 0]} ${ZONE_ROW_LABEL[z % ZONE_ROWS]}`;
}
