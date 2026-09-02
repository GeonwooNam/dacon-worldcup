"use client";

import { PitchLines } from "@/components/Pitch";
import type { Frames } from "@/lib/frames";
import type { Scene } from "@/lib/types";
import { PITCH_X, PITCH_Y } from "@/lib/pitch";
import { TAG_KO } from "@/lib/enums";

/** 정적 장면 카드 — M1 에서 이 컴포넌트 내부만 애니메이션으로 교체하면
 *  슛맵·장면 목록·탐색기가 한 번에 살아난다 (계획서 §0). */
export function SceneCard({
  scene, frames, homeName, awayName, compact = false,
}: {
  scene: Scene; frames: Frames | null; homeName: string; awayName: string; compact?: boolean;
}) {
  const color = scene.sd === 0 ? "var(--home)" : "var(--away)";
  const team = scene.sd === 0 ? homeName : awayName;
  const still = scene.still !== null && frames ? frames.frameForEvent(scene.still) : undefined;
  const players = still && frames ? frames.players(still) : [];
  const area = still && frames ? frames.area(still) : [];
  const pad = 3;

  const path = scene.path.map(([x, y]) => `${x},${y}`).join(" ");
  const last = scene.path[scene.path.length - 1];

  return (
    <figure className="rounded-sm bg-surface-1 ring-1 ring-line">
      <svg
        viewBox={`${-pad} ${-pad} ${PITCH_X + pad * 2} ${PITCH_Y + pad * 2}`}
        className="block w-full"
        role="img"
        aria-label={`${team} ${Math.floor(scene.t0 / 60)}분 장면 — ${scene.tags.map((t) => TAG_KO[t] ?? t).join(", ")}`}
      >
        <PitchLines pad={pad} />
        {area.length >= 3 && (
          <polygon
            points={area.map(([x, y]) => `${x},${y}`).join(" ")}
            fill="var(--ink-1)" opacity={0.045}
            stroke="var(--line-strong)" strokeWidth={0.3} strokeDasharray="1.5 1.5"
          />
        )}
        {players.map((p, i) => (
          <circle
            key={i} cx={p.x} cy={p.y} r={p.actor ? 1.5 : 1.15}
            fill={p.home ? "var(--home)" : "var(--away)"}
            opacity={p.actor ? 1 : 0.5}
            stroke={p.actor ? "var(--ink-1)" : "none"} strokeWidth={0.35}
          />
        ))}
        <polyline
          points={path} fill="none" stroke={color} strokeWidth={0.7}
          strokeLinejoin="round" strokeLinecap="round" opacity={0.95}
        />
        {scene.path.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={0.55} fill={color} opacity={0.9} />
        ))}
        {last && (
          <circle cx={last[0]} cy={last[1]} r={1.5} fill="none" stroke={color} strokeWidth={0.6} />
        )}
      </svg>
      <figcaption className="border-t border-line px-2.5 py-2">
        <div className="flex items-baseline justify-between gap-2">
          <span className="num text-[13px]" style={{ color }}>
            {Math.floor(scene.t0 / 60)}′ {team}
          </span>
          <span className="num text-[12px] text-ink-3">
            {scene.n}이벤트 · {scene.dur}초 · {scene.prog.toFixed(0)}m 전진
            {scene.xg > 0 ? ` · xG ${scene.xg.toFixed(2)}` : ""}
          </span>
        </div>
        {!compact && (
          <ul className="mt-1.5 flex flex-wrap gap-1">
            {scene.tags.map((t) => (
              <li
                key={t}
                className="rounded-[2px] bg-surface-2 px-1.5 py-0.5 text-[12px] text-ink-2 ring-1 ring-line"
              >
                {TAG_KO[t] ?? t}
              </li>
            ))}
          </ul>
        )}
        {still === undefined && (
          <p className="mt-1.5 text-[12px] text-ink-3">이 장면에는 360 프레임이 없어 선수 배치를 표시할 수 없다.</p>
        )}
      </figcaption>
    </figure>
  );
}
