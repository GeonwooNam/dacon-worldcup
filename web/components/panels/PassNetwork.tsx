"use client";

import { Pitch, AttackArrow } from "@/components/Pitch";
import { useTooltip } from "@/components/Tooltip";
import type { PassNetwork as Net } from "@/lib/analysis";
import { shortName } from "@/lib/format";
import { posAbbr } from "@/lib/positions";

export function PassNetworkPanel({
  net, side, color, teamName, names, nums, positions,
}: {
  net: Net; side: 0 | 1; color: string; teamName: string;
  names: Map<number, string>; nums: Map<number, number | null>;
  positions: Map<number, number | null>;
}) {
  const { show, hide } = useTooltip();
  const pos = new Map(net.nodes.map((n) => [n.id, n]));
  const maxN = net.nodes.reduce((m, n) => Math.max(m, n.n), 1);
  // 좌표는 매치 프레임 그대로. 홈은 오른쪽, 원정은 왼쪽으로 공격한다.

  return (
    <div>
      <Pitch label={`${teamName} 패스 네트워크 — 선택 구간 기준`}>
        {net.edges.map((e) => {
          const a = pos.get(e.from);
          const b = pos.get(e.to);
          if (!a || !b) return null;
          const [ax, ay] = [a.x, a.y];
          const [bx, by] = [b.x, b.y];
          const w = 0.25 + (e.n / net.maxEdge) * 1.5;
          return (
            <line
              key={`${e.from}-${e.to}`}
              x1={ax} y1={ay} x2={bx} y2={by}
              stroke={color} strokeWidth={w}
              opacity={0.2 + (e.n / net.maxEdge) * 0.45}
              strokeLinecap="round"
              onPointerEnter={(ev) =>
                show(ev, (
                  <>
                    <b>{shortName(names.get(e.from) ?? "")} ↔ {shortName(names.get(e.to) ?? "")}</b>
                    <br />패스 {e.n}회 · 전진 {e.prog}회
                  </>
                ))
              }
              onPointerLeave={hide}
              style={{ cursor: "pointer" }}
            />
          );
        })}
        {net.nodes.map((n) => {
          const [x, y] = [n.x, n.y];
          const r = 1.5 + (n.n / maxN) * 2.6;
          return (
            <g key={n.id}
              onPointerEnter={(ev) =>
                show(ev, (
                  <>
                    <b>{names.get(n.id) ?? n.id}</b>
                    <br />구간 내 패스 {n.n}회 · 평균 위치 기준
                  </>
                ))
              }
              onPointerLeave={hide}
              style={{ cursor: "pointer" }}
            >
              <circle cx={x} cy={y} r={r + 0.55} fill="var(--pitch-bg)" />
              <circle cx={x} cy={y} r={r} fill={color} />
              <text
                x={x} y={y + r + 2.5} textAnchor="middle"
                fontSize={1.6} fill="var(--ink-2)"
                stroke="var(--pitch-bg)" strokeWidth={0.55} paintOrder="stroke"
              >
                <tspan className="num">{nums.get(n.id) ?? ""}</tspan>
                {" "}
                <tspan fill="var(--ink-3)">{posAbbr(positions.get(n.id))}</tspan>
                {" "}
                {shortName(names.get(n.id) ?? "").slice(0, 10)}
              </text>
            </g>
          );
        })}
        <AttackArrow color={color} right={side === 0} />
      </Pitch>
      <p className="mt-2 text-[13px] text-ink-3">
        노드는 그 구간 <b className="text-ink-2">패스 출발 위치의 평균</b>, 크기는 패스 수.
        연결선은 2회 이상 오간 조합만 그린다. 라벨은 등번호 · 포지션 · 이름 순.
      </p>
    </div>
  );
}
