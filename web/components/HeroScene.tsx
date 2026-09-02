import Link from "next/link";
import { PitchLines } from "@/components/Pitch";
import { PITCH_X, PITCH_Y } from "@/lib/pitch";
import type { HeroScene as Hero } from "@/lib/hero";
import { TAG_KO } from "@/lib/enums";

/** 히어로 — 집계 얼룩 대신 **실제 장면 하나**를 보여준다.
 *  305만 좌표를 한 장에 겹치면 "선수는 주로 가운데 있다"는 것 말고는 읽히지 않는다.
 *  한 장면은 이 사이트가 실제로 무엇을 그리는지(볼 경로 · 그 순간 배치 · 관측 범위)를 그대로 보여준다. */
export function HeroScene({ hero }: { hero: Hero }) {
  const { scene } = hero;
  const color = scene.sd === 0 ? "var(--home)" : "var(--away)";
  const pad = 3;
  const last = scene.path[scene.path.length - 1];

  return (
    <figure>
      <Link
        href={`/match/${hero.matchId}/?tab=scenes&t=${hero.minute}-${hero.minute + 1}`}
        className="block rounded-sm ring-1 ring-line transition-shadow hover:ring-line-strong"
      >
        <svg
          viewBox={`${-pad} ${-pad} ${PITCH_X + pad * 2} ${PITCH_Y + pad * 2}`}
          className="block h-auto w-full"
          role="img"
          aria-label={`${hero.home} 대 ${hero.away} ${hero.minute}분 역습 장면. 노란 선은 볼 경로, 점은 그 순간 선수 위치, 점선 영역은 카메라 관측 범위.`}
        >
          <PitchLines pad={pad} />
          {hero.area.length >= 3 && (
            <polygon
              points={hero.area.map(([x, y]) => `${x},${y}`).join(" ")}
              fill="var(--ink-1)" opacity={0.05}
              stroke="var(--line-strong)" strokeWidth={0.35} strokeDasharray="2 1.8"
            />
          )}
          {hero.players.map((p, i) => (
            <circle
              key={i} cx={p.x} cy={p.y} r={p.actor ? 1.7 : 1.3}
              fill={p.home ? "var(--home)" : "var(--away)"}
              opacity={p.actor ? 1 : 0.55}
              stroke={p.actor ? "var(--ink-1)" : "none"} strokeWidth={0.4}
            />
          ))}
          <polyline
            points={scene.path.map(([x, y]) => `${x},${y}`).join(" ")}
            fill="none" stroke={color} strokeWidth={0.75}
            strokeLinejoin="round" strokeLinecap="round"
          />
          {scene.path.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={0.6} fill={color} />
          ))}
          {last && <circle cx={last[0]} cy={last[1]} r={1.8} fill="none" stroke={color} strokeWidth={0.6} />}
        </svg>
      </Link>
      <figcaption className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[13px] text-ink-3">
        <span className="num" style={{ color }}>
          {hero.minute}′ {scene.sd === 0 ? hero.home : hero.away}
        </span>
        <span>
          {hero.home} 대 {hero.away} · {scene.dur}초 만에 {scene.prog.toFixed(0)}m 전진
        </span>
        <span className="num">{scene.tags.filter((t) => TAG_KO[t]).slice(0, 3).map((t) => TAG_KO[t]).join(" · ")}</span>
      </figcaption>
    </figure>
  );
}
