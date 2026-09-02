"use client";

import { useMemo, useState } from "react";
import { POS_ABBR, posAbbr } from "@/lib/positions";
import type { PlayerRow } from "@/lib/types";

/** 선수 선택기 — 팀·포지션으로 좁히거나 이름으로 검색한다.
 *
 *  후보 목록을 처음부터 띄우지 않는 이유: 선수 1과 선수 2에 같은 목록이 두 번 나오면
 *  화면만 차지하고 고르는 데 도움이 되지 않는다. 조건을 하나라도 주면 그때 목록이 나온다.
 */

/** 포지션 칩 — 세부 포지션까지 중복 선택할 수 있다 (CDM 과 RCM 을 함께 보는 식). */
const POS_ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24];

export function PlayerPicker({
  players, value, onChange, label, color, limit = 24, suggest,
}: {
  players: PlayerRow[];
  value: number | null;
  onChange: (id: number | null) => void;
  label: string;
  color: string;
  limit?: number;
  /** 아무 조건도 없을 때 보여줄 추천 선수 몇 명 */
  suggest?: PlayerRow[];
}) {
  const [q, setQ] = useState("");
  const [team, setTeam] = useState("all");
  const [positions, setPositions] = useState<number[]>([]);
  const [openPos, setOpenPos] = useState(false);

  const teams = useMemo(
    () => [...new Set(players.map((p) => p.team))].sort(),
    [players],
  );

  const active = q.trim() !== "" || team !== "all" || positions.length > 0;

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return players
      .filter((p) => team === "all" || p.team === team)
      .filter((p) => positions.length === 0 || (p.pos !== null && positions.includes(p.pos)))
      .filter((p) => !needle ||
        (p.nick ?? p.name).toLowerCase().includes(needle) ||
        p.name.toLowerCase().includes(needle) ||
        p.team.toLowerCase().includes(needle))
      .sort((x, y) => (y.ov ?? -1) - (x.ov ?? -1) || y.min - x.min)
      .slice(0, limit);
  }, [players, q, team, positions, limit]);

  const picked = value === null ? null : players.find((p) => p.id === value) ?? null;
  const shown = active ? list : (suggest ?? []);

  return (
    <div className="rounded-sm bg-surface-1 p-3 ring-1 ring-line">
      <div className="flex flex-wrap items-center gap-2">
        <span className="eyebrow" style={{ color }}>{label}</span>
        {picked ? (
          <span className="text-[15px]" style={{ color }}>
            {picked.nick ?? picked.name}
            <span className="num ml-1.5 text-[12px] text-ink-3">
              {picked.team} · {posAbbr(picked.pos)}
            </span>
            <button onClick={() => onChange(null)}
              className="ml-2 text-[13px] text-ink-3 hover:text-ink-2">해제</button>
          </span>
        ) : (
          <span className="text-[14px] text-ink-3">고르지 않음</span>
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <input
          type="search" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder="이름 검색" aria-label={`${label} 이름 검색`}
          className="w-40 rounded-sm bg-surface-2 px-2.5 py-1.5 text-[14px] ring-1 ring-line placeholder:text-ink-3"
        />
        <select value={team} onChange={(e) => setTeam(e.target.value)}
          aria-label={`${label} 팀`}
          className="rounded-sm bg-surface-2 px-2 py-1.5 text-[14px] ring-1 ring-line">
          <option value="all">팀 전체</option>
          {teams.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <div className="relative">
          <button onClick={() => setOpenPos(!openPos)} aria-expanded={openPos}
            className={`rounded-sm px-2.5 py-1.5 text-[14px] ring-1 transition-colors ${
              positions.length ? "bg-surface-2 text-ink-1 ring-line-strong" : "text-ink-3 ring-line hover:text-ink-2"}`}>
            포지션{positions.length ? ` ${positions.length}` : ""} ▾
          </button>
          {openPos && (
            <div className="absolute left-0 top-10 z-30 w-[268px] rounded-sm bg-surface-2 p-2.5 shadow-lg ring-1 ring-line">
              <div className="grid grid-cols-4 gap-1">
                {POS_ORDER.map((id) => {
                  const on = positions.includes(id);
                  return (
                    <button key={id} aria-pressed={on}
                      onClick={() => setPositions(on
                        ? positions.filter((x) => x !== id)
                        : [...positions, id])}
                      className={`num rounded-sm px-1 py-1 text-[12px] transition-colors ${
                        on ? "bg-surface-1 text-ink-1 ring-1 ring-line-strong" : "text-ink-3 hover:text-ink-2"}`}>
                      {POS_ABBR[id]}
                    </button>
                  );
                })}
              </div>
              <button onClick={() => setPositions([])}
                className="mt-2 text-[13px] text-ink-3 hover:text-ink-2">모두 해제</button>
            </div>
          )}
        </div>
        {active && (
          <button onClick={() => { setQ(""); setTeam("all"); setPositions([]); }}
            className="text-[13px] text-ink-3 hover:text-ink-2">조건 초기화</button>
        )}
      </div>

      {shown.length > 0 && (
        <>
          {!active && <p className="eyebrow mt-3">추천</p>}
          <ul className="scroll-x mt-2 flex gap-2 pb-1">
            {shown.map((p) => (
              <li key={p.id}>
                <button onClick={() => onChange(p.id)} aria-pressed={value === p.id}
                  className={`whitespace-nowrap rounded-sm px-2.5 py-1.5 text-[13px] transition-colors ${
                    value === p.id
                      ? "bg-surface-2 text-ink-1 ring-1 ring-line-strong"
                      : "text-ink-3 ring-1 ring-line hover:text-ink-2"}`}>
                  {p.nick ?? p.name}
                  <span className="num ml-1.5 text-[12px] text-ink-3">{posAbbr(p.pos)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {active && list.length === 0 && (
        <p className="mt-3 text-[14px] text-ink-3">조건에 맞는 선수가 없다.</p>
      )}
      {!active && !shown.length && (
        <p className="mt-3 text-[14px] text-ink-3">팀이나 포지션을 고르거나 이름을 검색하면 목록이 나온다.</p>
      )}
    </div>
  );
}
