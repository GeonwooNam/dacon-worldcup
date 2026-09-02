"use client";

import { AttackArrow, Pitch, PITCH_FONT } from "@/components/Pitch";
import { HeatLayer, HeatLegend } from "@/components/Heat";
import type { Occupancy, ShapeStats } from "@/lib/shape";
import { fmt1 } from "@/lib/format";

/** 배치 밀도 — 이 프로젝트가 기존 사이트와 갈리는 지점.
 *  다른 사이트의 히트맵은 '볼을 만진 위치'다. 이것은 '볼과 무관하게 서 있던 위치'다.
 *  신원이 필요 없으므로 M0 스파이크의 45.9% 제약과 무관하다. */

export interface ShapeSide {
  occ: Occupancy;
  stats: ShapeStats;
  color: string;
  name: string;
  /** 매치 프레임 기준 공격 방향 (홈=오른쪽, 원정=왼쪽). */
  attackRight: boolean;
}

export function ShapePanel({
  sides, coverage, overlay,
}: {
  sides: ShapeSide[];
  coverage: number;
  /** 두 팀을 한 피치에 겹쳐 그린다 (각자 자기 공격 방향 기준). */
  overlay: boolean;
}) {
  const primary = sides[0];
  /** 두 수비 라인이 가까울 때만 라벨을 위아래로 어긋나게 쌓는다.
   *  멀리 떨어져 있으면 굳이 나눌 이유가 없고, 위/아래로 흩어 놓으면 두 곳을 봐야 한다. */
  const lineXs = sides.map((s) => s.stats.lineX).filter((v): v is number => v !== null);
  const stack = lineXs.length === 2 && Math.abs(lineXs[0] - lineXs[1]) < 34;
  const label = overlay
    ? `${sides.map((s) => s.name).join(" · ")} 배치 밀도 겹침`
    : `${primary.name} 배치 밀도 — 360 프리즈프레임 ${primary.occ.frames}개 기준`;

  return (
    <div>
      <Pitch overlayLines pad={9} label={label}>
        {/* 겹침은 레이어끼리 블렌드해야 한다. 부모에만 걸면 나중에 그린 팀이
            앞 팀을 그냥 덮어써서 '경합 지역'이 보이지 않는다. */}
        <g className={overlay ? "blend-stack" : undefined}>
          {sides.map((s) => (
            <g key={s.name} className={overlay ? "blend-layer" : undefined}>
              <HeatLayer bins={s.occ.bins} nx={s.occ.nx} ny={s.occ.ny} color={s.color} />
            </g>
          ))}
        </g>

        {/* 라벨은 선 위에 **중앙 정렬**한다. 팀마다 좌/우로 붙이면 어느 선의 설명인지
            읽는 사람이 방향을 되짚어야 했다. 두 선이 가까우면 위아래로 어긋나게 쌓는다. */}
        {sides.map((s, i) =>
          s.stats.lineX === null ? null : (
            <g key={`line-${s.name}`}>
              <line
                x1={s.stats.lineX} x2={s.stats.lineX} y1={0} y2={80}
                stroke={overlay ? s.color : "var(--ink-1)"}
                strokeWidth={0.4} strokeDasharray="1.6 1.4" opacity={0.85}
              />
              <text
                x={Math.max(14, Math.min(106, s.stats.lineX))}
                y={stack && i > 0 ? -4.6 : -0.8}
                textAnchor="middle"
                className="num" fontSize={PITCH_FONT.md}
                fill={overlay ? s.color : "var(--ink-2)"}
              >
                {overlay ? `${s.name} ` : ""}수비 라인 {fmt1(s.stats.lineHeight)}m
              </text>
            </g>
          ),
        )}
        {sides.map((s, i) => (
          <AttackArrow key={`arrow-${s.name}`} color={s.color} right={s.attackRight}
            y={overlay && i > 0 ? 85.6 : (stack ? -8.4 : -5)}
            label={overlay ? s.name : "공격"} />
        ))}
      </Pitch>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {sides.map((s) => (
            <HeatLegend key={s.name} color={s.color} label={overlay ? s.name : "선수 밀도"} />
          ))}
        </div>
        <p className="num text-[13px] text-ink-3">
          프레임 {primary.occ.frames} · 평균 가시 {primary.occ.visiblePerFrame.toFixed(1)}/11명 ·
          관측범위 {(coverage * 100).toFixed(0)}%
        </p>
      </div>

      {overlay ? (
        <p className="mt-3 text-[14px] text-ink-3">
          실제 경기 방향 그대로 겹쳤다 — <b className="text-ink-2">{sides[0].name}은 오른쪽으로,
          {" "}{sides[1]?.name}은 왼쪽으로</b> 공격한다. 한쪽 색이 짙은 곳은 그 팀만 있던 지역,
          밝게 섞인 곳은 두 팀이 함께 있던 경합 지역이다.
        </p>
      ) : (
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
          <Stat label="수비 라인" value={primary.stats.lineHeight} hint="자기 골문 기준 최종 수비 4인의 평균 위치" />
          <Stat label="라인 폭" value={primary.stats.lineWidth} hint="최종 수비 라인의 좌우 폭" />
          <Stat label="블록 길이" value={primary.stats.depth} hint="최전방과 최후방 사이 거리 — 압축도" />
          <Stat label="블록 폭" value={primary.stats.width} hint="필드플레이어 전체의 좌우 폭" />
        </dl>
      )}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: number | null; hint: string }) {
  return (
    <div title={hint}>
      <dt className="eyebrow">{label}</dt>
      <dd className="num text-[18px] text-ink-1">
        {value === null ? "—" : value.toFixed(1)}
        <span className="ml-0.5 text-[13px] text-ink-3">m</span>
      </dd>
    </div>
  );
}
