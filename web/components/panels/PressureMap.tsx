"use client";

import { AttackArrow, Pitch } from "@/components/Pitch";
import { HeatLayer, HeatLegend } from "@/components/Heat";
import { useTooltip } from "@/components/Tooltip";
import { fmt2, shortName } from "@/lib/format";
import type { RecoveryPoint } from "@/lib/analysis";

/** 압박 지도 — PPDA 를 숫자가 아니라 '어디서 압박했나'로 보여준다.
 *  볼 회수는 격자 버블이 아니라 **실제 좌표에 작은 십자**로 찍는다.
 *  버블은 크기가 무엇을 뜻하는지 읽히지 않고, 격자 중심으로 옮겨진 위치라 정확하지도 않았다. */
export function PressureMapPanel({
  pressure, recoveries, color, teamName, ppda, side, names,
}: {
  side: 0 | 1;
  pressure: number[];
  recoveries: RecoveryPoint[];
  color: string; teamName: string; ppda: number | null;
  names: Map<number, string>;
}) {
  const { show, hide } = useTooltip();
  return (
    <div>
      <Pitch overlayLines label={`${teamName} 압박 지도 — 압박 밀도와 볼 회수 지점`}>
        <HeatLayer bins={pressure} color={color} />
        <g>
          {recoveries.map((r, i) => (
            <g key={i}
              onPointerEnter={(ev) => show(ev, (
                <>
                  <b>{shortName(names.get(r.player) ?? "선수 미상")}</b>
                  <br />{Math.floor(r.t / 60)}′ {String(r.t % 60).padStart(2, "0")}″
                  {" · "}{r.intercept ? "인터셉트" : "볼 회수"}
                </>
              ))}
              onPointerLeave={hide}
              style={{ cursor: "pointer" }}
            >
              {/* 표식보다 넓은 투명 히트 영역 — 1.8m 짜리 십자는 마우스로 맞히기 어렵다 */}
              <circle cx={r.x} cy={r.y} r={2.2} fill="transparent" />
              <path
                d={`M${r.x - 0.9} ${r.y - 0.9} L${r.x + 0.9} ${r.y + 0.9} M${r.x - 0.9} ${r.y + 0.9} L${r.x + 0.9} ${r.y - 0.9}`}
                stroke="var(--ink-1)" strokeWidth={r.intercept ? 0.45 : 0.3}
                opacity={r.intercept ? 0.9 : 0.6} strokeLinecap="round"
                pointerEvents="none"
              />
            </g>
          ))}
        </g>
        <AttackArrow color={color} right={side === 0} />
      </Pitch>
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <HeatLegend color={color} label="압박 밀도" />
        <p className="flex items-center gap-3 text-[13px] text-ink-3">
          <span className="flex items-center gap-1.5">
            <svg width="12" height="12" aria-hidden>
              <path d="M3 3 L9 9 M3 9 L9 3" stroke="var(--ink-1)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            볼 회수 {recoveries.length}
          </span>
          <span>PPDA <span className="num text-ink-2">{fmt2(ppda)}</span></span>
        </p>
      </div>
    </div>
  );
}
