"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { TeamRow, TeamsIndex } from "@/lib/types";

type SortKey = "name" | "mp" | "gf" | "ga" | "xg" | "shots" | "passes" | "line";

const COLUMNS: { key: SortKey; label: string; hint?: string }[] = [
  { key: "mp", label: "경기" },
  { key: "gf", label: "득점" },
  { key: "ga", label: "실점" },
  { key: "xg", label: "xG" },
  { key: "shots", label: "슛" },
  { key: "passes", label: "패스" },
  { key: "line", label: "수비 라인", hint: "360 실측 — 자기 골문 기준 최종 수비 4인의 평균 위치" },
];

export function TeamsIndexClient({ index }: { index: TeamsIndex }) {
  const [sort, setSort] = useState<SortKey>("gf");

  const rows = useMemo(() => {
    return [...index.teams].sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      const va = (a[sort] ?? -1) as number;
      const vb = (b[sort] ?? -1) as number;
      return vb - va || a.name.localeCompare(b.name);
    });
  }, [index, sort]);

  return (
    <main className="mx-auto max-w-[1400px] px-4 pb-24 pt-8 sm:px-6">
      <Link href="/" className="eyebrow hover:text-ink-2">← 64경기</Link>
      <h1 className="display mt-2 text-[clamp(1.9rem,4vw,2.75rem)] leading-none">32팀</h1>
      <p className="mt-3 max-w-[52ch] text-[15px] leading-relaxed text-ink-2">
        팀별 압박 위치, 볼을 되찾은 지점, 존 사이 패스 흐름.
        <b className="text-ink-1"> 수비 라인</b>은 360 실측값으로, 이벤트 데이터만으로는 낼 수 없다.
      </p>

      <div className="scroll-x mt-6">
        <table className="w-full min-w-[720px] border-collapse text-[14px]">
          <thead>
            <tr className="border-b border-line text-ink-3">
              <th scope="col" className="py-2 pr-3 text-left font-normal">
                <button onClick={() => setSort("name")}
                  className={`hover:text-ink-1 ${sort === "name" ? "text-ink-1" : ""}`}>팀</button>
              </th>
              <th scope="col" className="py-2 pr-3 text-left font-normal">그룹</th>
              <th scope="col" className="py-2 pr-3 text-left font-normal">감독</th>
              {COLUMNS.map((c) => (
                <th key={c.key} scope="col" className="py-2 pl-3 text-right font-normal">
                  <button onClick={() => setSort(c.key)} title={c.hint}
                    className={`hover:text-ink-1 ${sort === c.key ? "text-ink-1" : ""}`}>
                    {c.label}{sort === c.key ? " ↓" : ""}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id} className="border-b border-line/60 transition-colors hover:bg-surface-1">
                <td className="py-1.5 pr-3">
                  <Link href={`/team/${t.id}/`} className="hover:text-ink-1">{t.name}</Link>
                </td>
                <td className="num py-1.5 pr-3 text-ink-3">{t.group ?? "—"}</td>
                <td className="truncate py-1.5 pr-3 text-ink-3">{t.manager ?? "—"}</td>
                {COLUMNS.map((c) => (
                  <td key={c.key} className="num py-1.5 pl-3 text-right">
                    {fmt(t, c.key)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}

function fmt(t: TeamRow, k: SortKey): string {
  const v = t[k];
  if (v === null || v === undefined) return "—";
  if (k === "name") return String(v);
  if (k === "xg") return (v as number).toFixed(2);
  if (k === "line") return `${(v as number).toFixed(0)}m`;
  return String(v);
}
