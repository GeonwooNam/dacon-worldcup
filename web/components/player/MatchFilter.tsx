"use client";

import type { PlayerMatch } from "@/lib/types";
import { STAGE_KO } from "@/lib/labels";

/** 경기 필터 — 히트맵·수신·캐리에 한 번에 걸린다.
 *  탭마다 따로 두면 탭을 옮길 때마다 다시 골라야 해서 흐름이 끊긴다. */
export function MatchFilter({
  matches, value, onChange,
}: {
  matches: PlayerMatch[];
  value: number | null;
  onChange: (v: number | null) => void;
}) {
  return (
    <div role="radiogroup" aria-label="경기 선택" className="scroll-x flex gap-1 pb-1">
      <button role="radio" aria-checked={value === null} onClick={() => onChange(null)}
        className={btn(value === null)}>
        전체 {matches.length}경기
      </button>
      {matches.map((m, i) => (
        <button key={m.m} role="radio" aria-checked={value === i} onClick={() => onChange(i)}
          title={`${STAGE_KO[m.stage] ?? m.stage} · ${m.date} · ${m.st.minutes.toFixed(0)}분`}
          className={btn(value === i)}>
          vs {m.opp}
        </button>
      ))}
    </div>
  );
}

const btn = (on: boolean) =>
  `whitespace-nowrap rounded-sm px-2.5 py-1 text-[13px] transition-colors ${
    on ? "bg-surface-2 text-ink-1 ring-1 ring-line-strong" : "text-ink-3 hover:text-ink-2"}`;
