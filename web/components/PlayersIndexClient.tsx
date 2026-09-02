"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { posAbbr } from "@/lib/positions";
import type { PlayersIndex, PlayerRow, PosGroup } from "@/lib/types";

type SortKey = "min" | "g" | "a" | "xg" | "sh" | "pa" | "tc" | "rbl" | "prg" | "ov";

const COLUMNS: { key: SortKey; label: string; hint?: string }[] = [
  { key: "min", label: "출전" },
  { key: "g", label: "골" },
  { key: "a", label: "도움" },
  { key: "xg", label: "xG" },
  { key: "sh", label: "슛" },
  { key: "pa", label: "패스" },
  { key: "prg", label: "전진", hint: "전진 패스 + 전진 캐리" },
  { key: "rbl", label: "라인 사이 수신", hint: "상대 수비-미드 라인 사이에서 볼을 받은 횟수. 패스를 넣은 것이 아니라 받은 쪽이다. 360 데이터로만 셀 수 있다" },
  { key: "ov", label: "관여", hint: "같은 포지션군 대비 8개 지표 백분위의 평균. 평점이 아니라 관여도 요약이다. 출전 180분 미만은 표본 부족으로 비워 둔다" },
];

const GROUP_ORDER: PosGroup[] = ["GK", "DF", "MF", "AM", "FW"];

export function PlayersIndexClient({ index }: { index: PlayersIndex }) {
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<PosGroup | "all">("all");
  const [team, setTeam] = useState("all");
  const [sort, setSort] = useState<SortKey>("min");
  const [per90, setPer90] = useState(false);

  const teams = useMemo(
    () => [...new Set(index.players.map((p) => p.team))].sort(),
    [index],
  );

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const val = (p: PlayerRow, k: SortKey) => {
      const raw = (p[k] ?? 0) as number;
      if (!per90 || k === "min" || k === "ov") return raw;
      return p.min >= 30 ? (raw * 90) / p.min : 0;
    };
    return index.players
      .filter((p) => group === "all" || p.grp === group)
      .filter((p) => team === "all" || p.team === team)
      .filter((p) => !needle ||
        (p.nick ?? p.name).toLowerCase().includes(needle) ||
        p.name.toLowerCase().includes(needle) ||
        p.team.toLowerCase().includes(needle))
      .sort((a, b) => val(b, sort) - val(a, sort) || a.name.localeCompare(b.name));
  }, [index, q, group, team, sort, per90]);

  const fmt = (p: PlayerRow, k: SortKey) => {
    if (k === "ov") return p.ov === null ? "—" : p.ov.toFixed(0);
    const raw = p[k] as number;
    if (k === "min") return raw.toFixed(0);
    if (per90) {
      if (p.min < 30) return "—";
      const v = (raw * 90) / p.min;
      return k === "xg" ? v.toFixed(2) : v.toFixed(1);
    }
    return k === "xg" ? raw.toFixed(2) : String(raw);
  };

  return (
    <main className="mx-auto max-w-[1400px] px-4 pb-24 pt-8 sm:px-6">
      <Link href="/" className="eyebrow hover:text-ink-2">← 64경기</Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <h1 className="display text-[clamp(1.9rem,4vw,2.75rem)] leading-none">선수 {index.n}명</h1>
        <Link href="/compare/"
          className="rounded-sm px-3 py-2 text-[15px] ring-1 ring-line transition-colors hover:bg-surface-1 hover:ring-line-strong">
          선수 비교 →
        </Link>
      </div>
      <p className="mt-3 max-w-[52ch] text-[15px] leading-relaxed text-ink-2">
        2022 월드컵에 한 번이라도 뛴 선수 전원. <b className="text-ink-1">라인 사이 수신</b> 열은
        그 선수가 상대 수비-미드 라인 사이에서 <b className="text-ink-1">볼을 받은</b> 횟수다.
        패스를 넣은 쪽이 아니라 받은 쪽이며, 360 데이터가 없으면 셀 수 없다.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <input
          type="search" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder="선수 · 팀 검색"
          aria-label="선수 또는 팀 검색"
          className="w-56 rounded-sm bg-surface-1 px-3 py-1.5 text-[14px] ring-1 ring-line placeholder:text-ink-3"
        />
        <select value={group} onChange={(e) => setGroup(e.target.value as PosGroup | "all")}
          aria-label="포지션군"
          className="rounded-sm bg-surface-1 px-2 py-1.5 text-[14px] ring-1 ring-line">
          <option value="all">전체 포지션</option>
          {GROUP_ORDER.map((g) => <option key={g} value={g}>{index.groups[g]}</option>)}
        </select>
        <select value={team} onChange={(e) => setTeam(e.target.value)}
          aria-label="팀"
          className="rounded-sm bg-surface-1 px-2 py-1.5 text-[14px] ring-1 ring-line">
          <option value="all">전체 팀</option>
          {teams.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <button onClick={() => setPer90(!per90)} aria-pressed={per90}
          className={`rounded-sm px-2.5 py-1.5 text-[14px] transition-colors ${
            per90 ? "bg-surface-2 text-ink-1 ring-1 ring-line-strong" : "text-ink-3 ring-1 ring-line hover:text-ink-2"}`}>
          90분당
        </button>
        <span className="num text-[13px] text-ink-3">{rows.length}명</span>
      </div>

      <div className="scroll-x mt-4">
        <table className="w-full min-w-[720px] border-collapse text-[14px]">
          <thead>
            <tr className="border-b border-line text-ink-3">
              <th scope="col" className="py-2 pr-3 text-left font-normal">선수</th>
              <th scope="col" className="py-2 pr-3 text-left font-normal">팀</th>
              <th scope="col" className="py-2 pr-3 text-left font-normal">포지션</th>
              {COLUMNS.map((c) => (
                <th key={c.key} scope="col" className="py-2 pl-3 text-right font-normal">
                  <button onClick={() => setSort(c.key)} title={c.hint}
                    className={`transition-colors hover:text-ink-1 ${sort === c.key ? "text-ink-1" : ""}`}>
                    {c.label}{sort === c.key ? " ↓" : ""}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 300).map((p) => (
              <tr key={p.id} className="border-b border-line/60 transition-colors hover:bg-surface-1">
                <td className="py-1.5 pr-3">
                  <Link href={`/player/${p.id}/`} className="hover:text-ink-1">
                    {p.nick ?? p.name}
                  </Link>
                </td>
                <td className="py-1.5 pr-3 text-ink-3">{p.team}</td>
                <td className="num py-1.5 pr-3 text-ink-3">{posAbbr(p.pos)}</td>
                {COLUMNS.map((c) => (
                  <td key={c.key} className="num py-1.5 pl-3 text-right">{fmt(p, c.key)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 300 && (
        <p className="mt-3 text-[13px] text-ink-3">상위 300명만 표시. 검색이나 필터로 좁히면 된다.</p>
      )}
    </main>
  );
}
