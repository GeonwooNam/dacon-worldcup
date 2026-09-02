"use client";

import { Pitch } from "@/components/Pitch";
import { useTooltip } from "@/components/Tooltip";
import type { ShotPoint } from "@/lib/analysis";
import { shortName } from "@/lib/format";

/** 슛맵 — 실제 경기 방향 그대로. 홈은 오른쪽 골대, 원정은 왼쪽 골대를 향한다.
 *
 *  페널티는 따로 뺀다. xG 0.78 짜리 원이 같은 지점에 겹쳐 쌓이면서 주변 오픈플레이 슛을
 *  통째로 덮어버리기 때문이다. 위치 정보도 없는 것이나 마찬가지라 피치 위 버블로 그릴
 *  이유가 없다 — 별도 표식과 요약으로 뺀다.
 */
const MAX_R = 3.6;

export function ShotMapPanel({
  shots, names, homeName, awayName, sideFilter,
}: {
  shots: ShotPoint[]; names: Map<number, string>;
  homeName: string; awayName: string;
  /** null 이면 양 팀 */
  sideFilter: 0 | 1 | null;
}) {
  const { show, hide } = useTooltip();
  const shown = sideFilter === null ? shots : shots.filter((s) => s.side === sideFilter);
  const open = shown.filter((s) => !s.penalty);
  const pens = shown.filter((s) => s.penalty);
  const maxXg = open.reduce((m, s) => Math.max(m, s.xg), 0.3);
  // 큰 원을 먼저 그려 작은 원이 위에 오게 한다
  const ordered = [...open].sort((a, b) => b.xg - a.xg);

  return (
    <div>
      <Pitch label="슛맵 — 실제 경기 방향. 페널티는 제외하고 아래에 따로 표시">
        {ordered.map((s) => {
          const { x, y } = s;
          const r = 1 + Math.sqrt(s.xg / maxXg) * MAX_R;
          const color = s.side === 0 ? "var(--home)" : "var(--away)";
          return (
            <g key={s.i}
              onPointerEnter={(ev) => show(ev, (
                <>
                  <b>{shortName(names.get(s.player) ?? "")}</b> · {s.side === 0 ? homeName : awayName}
                  <br />{Math.floor(s.t / 60)}′ · xG {s.xg.toFixed(3)}
                  <br />{s.goal ? "골" : s.onTarget ? "유효슛" : "무효슛"}
                  {s.penalty ? " · 페널티" : s.setPiece ? " · 세트피스" : ""}
                </>
              ))}
              onPointerLeave={hide}
            >
              <circle cx={x} cy={y} r={r}
                fill={s.goal ? color : "none"} stroke={color}
                strokeWidth={s.goal ? 0.5 : 0.6}
                opacity={s.goal ? 1 : s.onTarget ? 0.85 : 0.45} />
              {s.goal && <circle cx={x} cy={y} r={r + 1.2} fill="none" stroke={color} strokeWidth={0.35} />}
            </g>
          );
        })}
      </Pitch>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-3">
        <span>원 크기 = xG (최대 {maxXg.toFixed(2)})</span>
        <span className="flex items-center gap-1.5">
          <svg width="14" height="14" aria-hidden><circle cx="7" cy="7" r="4" fill="var(--ink-2)" /></svg>골
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="14" height="14" aria-hidden>
            <circle cx="7" cy="7" r="4" fill="none" stroke="var(--ink-2)" strokeWidth="1.2" />
          </svg>그 외
        </span>
        <span>오픈플레이·세트피스 {open.length}개</span>
        <span>{homeName}은 오른쪽, {awayName}은 왼쪽 골대로 공격</span>
      </div>

      {pens.length > 0 && (
        <div className="mt-3 border-t border-line pt-2.5">
          <p className="eyebrow mb-1.5">페널티 {pens.length}개 — 위치가 모두 같아 피치에서 제외</p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[14px]">
            {pens.map((s) => (
              <li key={s.i} className="flex items-center gap-1.5">
                <span className="h-2 w-2 rotate-45"
                  style={{ background: s.side === 0 ? "var(--home)" : "var(--away)" }} aria-hidden />
                <span className="num text-ink-3">{Math.floor(s.t / 60)}′</span>
                <span>{shortName(names.get(s.player) ?? "")}</span>
                <span className="text-ink-3">{s.goal ? "성공" : "실패"}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

