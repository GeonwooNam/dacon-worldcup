"use client";

import { useState } from "react";
import { PitchLines } from "@/components/Pitch";
import { useTooltip } from "@/components/Tooltip";
import {
  BLOCK_HINT, BLOCK_LABEL, blockLabelWith, type BlockClass,
  type BuildupSnapshot, summarize,
} from "@/lib/buildup";
import { PITCH_X, PITCH_Y } from "@/lib/pitch";

const MAX_CARDS = 24;

export function BuildupPanel({
  snaps, color, oppColor, teamName, oppName, attackRight,
}: {
  snaps: BuildupSnapshot[];
  color: string; oppColor: string;
  teamName: string; oppName: string;
  /** 매치 프레임 기준 공격 방향 (홈=오른쪽). 카드마다 화살표를 넣으면 시끄러워서 상단에 한 번만 둔다. */
  attackRight: boolean;
}) {
  const [filter, setFilter] = useState<BlockClass | "all">("all");
  const groups = summarize(snaps);
  const shown = (filter === "all" ? snaps : snaps.filter((s) => s.block === filter))
    .sort((a, b) => a.t - b.t);

  return (
    <div>
      <p className="mb-3 text-[14px] leading-relaxed text-ink-2">
        지공 상황(역습·세트피스 제외)의 패스 순간 중 <b className="text-ink-1">{teamName} 필드플레이어
        10명이 모두 카메라에 잡힌</b> 프레임만 모은 것이다.
        분류 기준은 <b className="text-ink-1">{oppName}의 최종수비 라인 높이</b>다 —
        블록은 수비하는 쪽이 세우는 것이므로, &ldquo;어떤 블록을 상대로 빌드업했나&rdquo;를 보려면
        상대 라인이 기준이어야 한다.
      </p>

      <Legend color={color} oppColor={oppColor} teamName={teamName}
        oppName={oppName} attackRight={attackRight} />

      <div className="mb-3 grid gap-2 sm:grid-cols-4">
        <FilterCard
          active={filter === "all"} onClick={() => setFilter("all")}
          label="전체" n={snaps.length} sub={`${teamName} 빌드업 스냅샷`}
        />
        {groups.map((g) => (
          <FilterCard
            key={g.key}
            active={filter === g.key}
            onClick={() => setFilter(g.key)}
            label={blockLabelWith(g.key, oppName)}
            n={g.list.length}
            sub={g.avgHeight === null ? "표본 없음" : `${oppName} 라인 평균 ${g.avgHeight.toFixed(0)}m`}
            title={BLOCK_HINT[g.key]}
          />
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="py-12 text-center text-[14px] text-ink-3">
          이 구간에는 10명이 모두 잡힌 지공 프레임이 없다.
        </p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {shown.slice(0, MAX_CARDS).map((s) => (
              <SnapshotCard key={s.eventIndex} snap={s} color={color} oppColor={oppColor}
                teamName={teamName} oppName={oppName} />
            ))}
          </div>
          {shown.length > MAX_CARDS && (
            <p className="mt-3 text-[13px] text-ink-3">
              {shown.length}개 중 앞 {MAX_CARDS}개. 리본이나 구간 바로 시간대를 좁히면 줄어든다.
            </p>
          )}
        </>
      )}

      <p className="mt-4 border-t border-line pt-3 text-[13px] leading-relaxed text-ink-3">
        상대 선수는 점으로 그리지 않는다 — 카드마다 22개 점이 흩어지면 우리 배치가 안 읽힌다.
        대신 상대 블록을 두 개의 선으로 요약했다. 블록 높이는 최종라인과 상대 골문 사이 거리이고,
        경계 {40}m·{53}m 는 전체 표본 2,960개의 삼분위에서 가져왔다.
        카드에 마우스를 올리면 두 라인을 기준으로 아군이 어떻게 나뉘어 있는지 나온다.
      </p>
    </div>
  );
}

function Legend({
  color, oppColor, teamName, oppName, attackRight,
}: {
  color: string; oppColor: string; teamName: string; oppName: string; attackRight: boolean;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-sm bg-surface-2 px-3 py-2 text-[13px] ring-1 ring-line">
      <span className="flex items-center gap-2" style={{ color }}>
        <svg width="44" height="10" aria-hidden>
          {attackRight ? (
            <g><line x1="2" y1="5" x2="34" y2="5" stroke={color} strokeWidth="1.6" />
              <path d="M42 5 L34 1.5 L34 8.5 Z" fill={color} /></g>
          ) : (
            <g><line x1="10" y1="5" x2="42" y2="5" stroke={color} strokeWidth="1.6" />
              <path d="M2 5 L10 1.5 L10 8.5 Z" fill={color} /></g>
          )}
        </svg>
        <b>{teamName} 공격 방향</b>
      </span>
      <span className="flex items-center gap-2 text-ink-2">
        <svg width="26" height="10" aria-hidden><circle cx="6" cy="5" r="4" fill={color} /></svg>
        필드플레이어 10명
      </span>
      <span className="flex items-center gap-2 text-ink-2">
        <svg width="26" height="10" aria-hidden>
          <line x1="2" y1="5" x2="24" y2="5" stroke={oppColor} strokeWidth="1.4" strokeDasharray="2 2.6" />
        </svg>
        {oppName} 압박선
      </span>
      <span className="flex items-center gap-2 text-ink-2">
        <svg width="26" height="10" aria-hidden>
          <line x1="2" y1="5" x2="24" y2="5" stroke={oppColor} strokeWidth="2" strokeDasharray="5 3" />
        </svg>
        {oppName} 최종수비 라인
      </span>
    </div>
  );
}

function FilterCard({
  active, onClick, label, n, sub, title,
}: {
  active: boolean; onClick: () => void; label: string; n: number; sub: string; title?: string;
}) {
  return (
    <button
      type="button" onClick={onClick} title={title} aria-pressed={active}
      className={`rounded-sm px-3 py-2 text-left transition-colors ${
        active ? "bg-surface-2 ring-1 ring-line-strong" : "ring-1 ring-line hover:bg-surface-2"
      }`}
    >
      <span className="eyebrow block">{label}</span>
      <span className="num text-[19px] text-ink-1">{n}</span>
      <span className="mt-0.5 block text-[12px] text-ink-3">{sub}</span>
    </button>
  );
}

function SnapshotCard({
  snap, color, oppColor, teamName, oppName,
}: {
  snap: BuildupSnapshot; color: string; oppColor: string;
  teamName: string; oppName: string;
}) {
  const { show, hide } = useTooltip();
  const pad = 3;
  return (
    <figure className="rounded-sm bg-surface-1 ring-1 ring-line">
      <svg
        viewBox={`${-pad} ${-pad} ${PITCH_X + pad * 2} ${PITCH_Y + pad * 2}`}
        className="block w-full"
        role="img"
        aria-label={`${Math.floor(snap.t / 60)}분 ${teamName} 빌드업 배치. ${blockLabelWith(snap.block, oppName)}, ${oppName} 최종수비 라인 ${snap.blockHeight.toFixed(0)}m`}
      >
        <PitchLines pad={pad} />
        {/* 상대 압박선과 최종수비 라인 */}
        <line x1={snap.pressLineX} x2={snap.pressLineX} y1={0} y2={PITCH_Y}
          stroke={oppColor} strokeWidth={0.3} strokeDasharray="1 1.4" opacity={0.6} />
        <line x1={snap.backLineX} x2={snap.backLineX} y1={0} y2={PITCH_Y}
          stroke={oppColor} strokeWidth={0.45} strokeDasharray="2 1.4" opacity={0.85} />
        {snap.keeper && (
          <circle cx={snap.keeper.x} cy={snap.keeper.y} r={1.2} fill="none"
            stroke={color} strokeWidth={0.4} opacity={0.7} />
        )}
        {snap.own.map((p, i) => (
          <circle key={`m${i}`} cx={p.x} cy={p.y} r={1.7} fill={color} />
        ))}
        {snap.ball && (
          <circle cx={snap.ball.x} cy={snap.ball.y} r={0.9} fill="var(--ink-1)"
            stroke="var(--surface-1)" strokeWidth={0.35} />
        )}
      </svg>
      <figcaption
        className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 border-t border-line px-2.5 py-2"
        onPointerEnter={(e) => show(e, (
          <>
            <b>{blockLabelWith(snap.block, oppName)}</b>
            <br />{oppName} 최종수비 라인 {snap.blockHeight.toFixed(1)}m (자기 골문 기준)
            <br />압박선 뒤 {snap.split[0]} · 라인 사이 {snap.split[1]} · 최종라인 너머 {snap.split[2]}
          </>
        ))}
        onPointerLeave={hide}
      >
        <span className="num text-[13px]" style={{ color }}>
          {Math.floor(snap.t / 60)}′
        </span>
        <span className="num text-[12px] text-ink-3">
          {BLOCK_LABEL[snap.block]} {snap.blockHeight.toFixed(0)}m
        </span>
      </figcaption>
    </figure>
  );
}
