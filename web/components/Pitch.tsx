import type { ReactNode } from "react";
import {
  BOX_X, BOX_Y0, BOX_Y1, CENTER, CIRCLE_R, GOAL_Y0, GOAL_Y1,
  PITCH_X, PITCH_Y, SIX_X, SIX_Y0, SIX_Y1, SPOT_X,
} from "@/lib/pitch";

/** 피치 배경. 선은 항상 데이터보다 뒤로 물러나 있어야 한다. */
export function PitchLines({ pad = 3 }: { pad?: number }) {
  const s = { fill: "none", stroke: "var(--pitch-line)", strokeWidth: 0.4 } as const;
  return (
    <g aria-hidden>
      <rect
        x={-pad} y={-pad} width={PITCH_X + pad * 2} height={PITCH_Y + pad * 2}
        fill="var(--pitch-bg)"
      />
      <rect x={0} y={0} width={PITCH_X} height={PITCH_Y} {...s} />
      <line x1={CENTER.x} y1={0} x2={CENTER.x} y2={PITCH_Y} {...s} />
      <circle cx={CENTER.x} cy={CENTER.y} r={CIRCLE_R} {...s} />
      <circle cx={CENTER.x} cy={CENTER.y} r={0.6} fill="var(--pitch-line)" />
      {[false, true].map((flip) => {
        const fx = (x: number) => (flip ? PITCH_X - x : x);
        return (
          <g key={String(flip)}>
            <rect
              x={Math.min(fx(BOX_X), fx(PITCH_X))} y={BOX_Y0}
              width={PITCH_X - BOX_X} height={BOX_Y1 - BOX_Y0} {...s}
            />
            <rect
              x={Math.min(fx(SIX_X), fx(PITCH_X))} y={SIX_Y0}
              width={PITCH_X - SIX_X} height={SIX_Y1 - SIX_Y0} {...s}
            />
            <rect
              x={flip ? -1.6 : PITCH_X} y={GOAL_Y0}
              width={1.6} height={GOAL_Y1 - GOAL_Y0} {...s}
            />
            <circle cx={fx(SPOT_X)} cy={CENTER.y} r={0.5} fill="var(--pitch-line)" />
          </g>
        );
      })}
    </g>
  );
}

export function Pitch({
  children, pad = 3, className, label, overlayLines = false,
}: {
  children?: ReactNode; pad?: number; className?: string;
  label: string;
  /** 히트맵이 깔리는 패널에서는 선을 데이터 위에 한 번 더 얹어야 구조가 읽힌다. */
  overlayLines?: boolean;
}) {
  return (
    <svg
      viewBox={`${-pad} ${-pad} ${PITCH_X + pad * 2} ${PITCH_Y + pad * 2}`}
      className={className}
      role="img"
      aria-label={label}
      style={{ display: "block", width: "100%", height: "auto" }}
    >
      <PitchLines pad={pad} />
      {children}
      {overlayLines && (
        <g aria-hidden fill="none" stroke="var(--ink-1)" strokeWidth={0.28} opacity={0.3}>
          <rect x={0} y={0} width={PITCH_X} height={PITCH_Y} />
          <line x1={CENTER.x} y1={0} x2={CENTER.x} y2={PITCH_Y} />
          <circle cx={CENTER.x} cy={CENTER.y} r={CIRCLE_R} />
          <rect x={0} y={BOX_Y0} width={PITCH_X - BOX_X} height={BOX_Y1 - BOX_Y0} />
          <rect x={BOX_X} y={BOX_Y0} width={PITCH_X - BOX_X} height={BOX_Y1 - BOX_Y0} />
        </g>
      )}
    </svg>
  );
}

/** 공격 방향 화살표 — 어느 쪽으로 공격하는지 매번 명시한다. */
export function AttackArrow({
  color, right = true, y = -1.4, label = "공격",
}: { color: string; right?: boolean; y?: number; label?: string }) {
  const [x0, x1, tip, textX, anchor] = right
    ? [103, 116, 118, 101, "end" as const]
    : [4, 17, 2, 19, "start" as const];
  return (
    <g aria-hidden opacity={0.55}>
      <text x={textX} y={y + 0.6} fontSize={1.6} fill={color} textAnchor={anchor}>{label}</text>
      <line x1={x0} y1={y} x2={x1} y2={y} stroke={color} strokeWidth={0.35} />
      <path
        d={right
          ? `M${tip} ${y} L${tip - 2.5} ${y - 0.8} L${tip - 2.5} ${y + 0.8} Z`
          : `M${tip} ${y} L${tip + 2.5} ${y - 0.8} L${tip + 2.5} ${y + 0.8} Z`}
        fill={color}
      />
    </g>
  );
}

/** 피치 좌표계(120x80) 안에서 읽히는 크기의 라벨. 렌더 폭 ~950px 기준 1 단위 ≈ 7.5px. */
export const PITCH_FONT = { sm: 1.5, md: 1.9, lg: 2.4 } as const;
