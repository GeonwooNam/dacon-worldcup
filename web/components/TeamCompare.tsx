"use client";

import { useTooltip } from "@/components/Tooltip";
import type { SideMetrics } from "@/lib/analysis";
import { fmt1, fmt2 } from "@/lib/format";

interface Row {
  label: string;
  get: (m: SideMetrics) => number | null;
  fmt?: (v: number | null) => string;
  /** 낮을수록 좋은 지표 (PPDA) */
  lowerBetter?: boolean;
  hint?: string;
}

const ROWS: Row[] = [
  { label: "점유율", get: (m) => m.possession, fmt: (v) => (v === null ? "—" : `${v.toFixed(1)}%`) },
  { label: "필드 틸트", get: (m) => m.fieldTilt, fmt: (v) => (v === null ? "—" : `${v.toFixed(1)}%`), hint: "상대 진영 터치 점유율 — 어느 쪽 진영에서 경기가 이뤄졌나" },
  { label: "xG", get: (m) => m.xg, fmt: fmt2 },
  { label: "슛 (유효)", get: (m) => m.shots, fmt: (v) => (v === null ? "—" : String(v)) },
  { label: "박스 진입", get: (m) => m.boxEntries, fmt: (v) => (v === null ? "—" : String(v)), hint: "박스 밖에서 안으로 들어간 패스·캐리" },
  { label: "패스 (성공률)", get: (m) => m.passes, fmt: (v) => (v === null ? "—" : String(v)) },
  { label: "전진 패스", get: (m) => m.progPasses, fmt: (v) => (v === null ? "—" : String(v)), hint: "골까지 5m 이상 접근시킨 전진 패스" },
  { label: "PPDA", get: (m) => m.ppda, fmt: fmt2, lowerBetter: true, hint: "상대 패스 / 우리 수비액션 — 낮을수록 강한 압박" },
  { label: "볼 회수", get: (m) => m.recoveries, fmt: (v) => (v === null ? "—" : String(v)) },
  { label: "듀얼 승률", get: (m) => (m.duels ? (100 * m.duelsWon) / m.duels : null), fmt: (v) => (v === null ? "—" : `${v.toFixed(0)}%`) },
];

export function TeamCompare({
  home, away, homeName, awayName,
}: {
  home: SideMetrics; away: SideMetrics; homeName: string; awayName: string;
}) {
  const { show, hide } = useTooltip();
  return (
    <table className="w-full border-collapse text-[14px]">
      <caption className="sr-only">선택 구간의 팀 지표 비교</caption>
      <thead>
        <tr className="border-b border-line">
          <th scope="col" className="pb-1.5 pr-2 text-right font-normal" style={{ color: "var(--home)" }}>
            {homeName}
          </th>
          <th scope="col" className="eyebrow pb-1.5 text-center font-normal">지표</th>
          <th scope="col" className="pb-1.5 pl-2 text-left font-normal" style={{ color: "var(--away)" }}>
            {awayName}
          </th>
        </tr>
      </thead>
      <tbody>
        {ROWS.map((r) => {
          const h = r.get(home);
          const a = r.get(away);
          const fmt = r.fmt ?? fmt1;
          const total = (h ?? 0) + (a ?? 0);
          let hShare = total > 0 ? (h ?? 0) / total : 0.5;
          if (r.lowerBetter && h !== null && a !== null && total > 0) hShare = 1 - hShare;
          const extraH = r.label === "패스 (성공률)" ? ` (${home.passPct?.toFixed(0) ?? "—"}%)`
            : r.label === "슛 (유효)" ? ` (${home.shotsOn})` : "";
          const extraA = r.label === "패스 (성공률)" ? ` (${away.passPct?.toFixed(0) ?? "—"}%)`
            : r.label === "슛 (유효)" ? ` (${away.shotsOn})` : "";
          return (
            <tr
              key={r.label}
              className="group"
              onPointerEnter={(e) => r.hint && show(e, r.hint)}
              onPointerLeave={hide}
            >
              <td className="num w-[26%] py-1.5 pr-2 text-right text-ink-1">{fmt(h)}{extraH}</td>
              <td className="w-[48%] px-1 py-1.5">
                <div className="mb-1 text-center text-[12px] text-ink-3">{r.label}</div>
                <div className="flex h-[5px] items-center gap-[2px]">
                  <div className="flex flex-1 justify-end">
                    <span
                      className="block h-full rounded-l-[2px]"
                      style={{ width: `${hShare * 100}%`, background: "var(--home)", height: 5 }}
                    />
                  </div>
                  <div className="flex flex-1 justify-start">
                    <span
                      className="block h-full rounded-r-[2px]"
                      style={{ width: `${(1 - hShare) * 100}%`, background: "var(--away)", height: 5 }}
                    />
                  </div>
                </div>
              </td>
              <td className="num w-[26%] py-1.5 pl-2 text-left text-ink-1">{fmt(a)}{extraA}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
