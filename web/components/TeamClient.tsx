"use client";

import { useState } from "react";
import Link from "next/link";
import { AttackArrow, Pitch } from "@/components/Pitch";
import { HeatLayer, HeatLegend } from "@/components/Heat";
import { ZoneFlowPanel } from "@/components/panels/ZoneFlow";
import { TooltipProvider, useTooltip } from "@/components/Tooltip";
import { posAbbr } from "@/lib/positions";
import { STAGE_KO } from "@/lib/labels";
import { formation } from "@/lib/format";
import type { PlayerRow, Team } from "@/lib/types";

type TabId = "press" | "recovery" | "conceded" | "zones";
const TABS: { id: TabId; label: string; note: string }[] = [
  { id: "press", label: "압박", note: "우리가 압박한 위치" },
  { id: "recovery", label: "볼 회수", note: "볼을 되찾은 위치" },
  { id: "conceded", label: "내준 지역", note: "상대 패스가 도착한 위치 (우리 진영 기준)" },
  { id: "zones", label: "존 흐름", note: "존 사이 성공 패스" },
];

const COLOR = "var(--away)";

export function TeamClient({ team, squad }: { team: Team; squad: PlayerRow[] }) {
  const [tab, setTab] = useState<TabId>("press");
  const t = team.totals;
  const w = team.matches.filter((m) => m.gf > m.ga).length;
  const d = team.matches.filter((m) => m.gf === m.ga).length;
  const l = team.matches.length - w - d;
  const bins = tab === "press" ? team.pressure : tab === "recovery" ? team.recovery : team.conceded;

  return (
    <TooltipProvider>
      <main className="mx-auto max-w-[1400px] px-4 pb-24 pt-5 sm:px-6">
        <Link href="/teams/" className="eyebrow hover:text-ink-2">← 32팀</Link>

        <header className="mt-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div>
            <h1 className="display text-[clamp(1.9rem,4vw,2.9rem)] leading-none">{team.name}</h1>
            <p className="num mt-2 flex flex-wrap items-center gap-x-3 text-[14px] text-ink-3">
              {team.group && <span>그룹 {team.group}</span>}
              {team.manager && <span>{team.manager}</span>}
              <span>{team.matches.length}경기 {w}승 {d}무 {l}패</span>
              <span>{team.formations.map(([f]) => formation(f)).slice(0, 3).join(" · ")}</span>
            </p>
          </div>
          <dl className="flex flex-wrap gap-x-6 gap-y-2">
            <Stat label="득점" v={team.matches.reduce((s, m) => s + m.gf, 0)} />
            <Stat label="실점" v={team.matches.reduce((s, m) => s + m.ga, 0)} />
            <Stat label="xG" v={t.xg} d={2} />
            <Stat label="수비 라인" v={team.line_height ?? 0} d={1} unit="m"
              hint="360 실측 — 자기 골문 기준 최종 수비 4인의 평균 위치" />
          </dl>
        </header>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section aria-label="팀 시각화">
            <div role="tablist" aria-label="시각화 선택" className="scroll-x mb-3 flex gap-1">
              {TABS.map((x) => (
                <button key={x.id} role="tab" aria-selected={tab === x.id}
                  onClick={() => setTab(x.id)}
                  className={`whitespace-nowrap rounded-sm px-2.5 py-1.5 text-[14px] transition-colors ${
                    tab === x.id
                      ? "bg-surface-2 text-ink-1 ring-1 ring-line-strong"
                      : "text-ink-3 hover:text-ink-2"}`}>
                  {x.label}
                </button>
              ))}
            </div>
            <div className="rounded-sm bg-surface-1 p-3 ring-1 ring-line sm:p-4">
              {tab === "zones" ? (
                <ZoneFlowPanel flow={team.flow} color={COLOR} teamName={team.name} side={0} />
              ) : (
                <>
                  <Pitch overlayLines label={`${team.name} ${TABS.find((x) => x.id === tab)!.label} 지도`}>
                    <HeatLayer bins={bins} color={COLOR} />
                    <AttackArrow color={COLOR} />
                  </Pitch>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                    <HeatLegend color={COLOR} label={TABS.find((x) => x.id === tab)!.label} />
                    <p className="text-[13px] text-ink-3">{TABS.find((x) => x.id === tab)!.note}</p>
                  </div>
                </>
              )}
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-ink-3">
              모든 그림은 <b className="text-ink-2">{team.name}이 좌→우로 공격하는 기준</b>이다.
              &ldquo;내준 지역&rdquo;만 우리 수비 방향으로 뒤집어, 왼쪽이 우리 골문이다.
            </p>

            <section className="mt-8" aria-label="경기 기록">
              <h2 className="eyebrow mb-2">경기 {team.matches.length}</h2>
              <div className="scroll-x">
                <table className="w-full min-w-[640px] border-collapse text-[14px]">
                  <thead>
                    <tr className="border-b border-line text-ink-3">
                      {["상대", "단계", "결과", "점유", "틸트", "xG", "PPDA", "라인"].map((h) => (
                        <th key={h} scope="col"
                          className={`py-2 font-normal ${h === "상대" || h === "단계" ? "text-left" : "text-right"}`}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {team.matches.map((m) => (
                      <tr key={m.m} className="border-b border-line/60 transition-colors hover:bg-surface-1">
                        <td className="py-1.5 pr-3">
                          <Link href={`/match/${m.m}/`} className="hover:text-ink-1">vs {m.opp}</Link>
                        </td>
                        <td className="py-1.5 pr-3 text-ink-3">{STAGE_KO[m.stage] ?? m.stage}</td>
                        <td className="num py-1.5 text-right">{m.gf}–{m.ga}</td>
                        <td className="num py-1.5 text-right text-ink-2">{m.poss.toFixed(0)}%</td>
                        <td className="num py-1.5 text-right text-ink-2">{m.tilt.toFixed(0)}%</td>
                        <td className="num py-1.5 text-right text-ink-2">{m.xg.toFixed(2)}</td>
                        <td className="num py-1.5 text-right text-ink-2">{m.ppda?.toFixed(2) ?? "—"}</td>
                        <td className="num py-1.5 text-right text-ink-2">{m.line?.toFixed(0) ?? "—"}m</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </section>

          <aside className="space-y-6">
            <section aria-label="대회 누적">
              <h2 className="eyebrow mb-2">대회 누적</h2>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-sm bg-surface-1 p-3 ring-1 ring-line">
                <Mini label="패스" v={t.passes} />
                <Mini label="패스 성공률" v={t.passes ? (100 * t.passes_ok) / t.passes : 0} suffix="%" />
                <Mini label="전진 패스" v={t.prog_passes} />
                <Mini label="슛" v={t.shots} />
                <Mini label="박스 진입" v={(t.box_passes ?? 0) + (t.box_carries ?? 0)} />
                <Mini label="압박" v={t.pressures} />
                <Mini label="볼 회수" v={t.recoveries} />
                <Mini label="라인 사이 수신" v={t.receptions_bl} />
              </dl>
            </section>

            <section aria-label="스쿼드">
              <h2 className="eyebrow mb-2">스쿼드 {squad.length}</h2>
              <ul className="divide-y divide-line rounded-sm bg-surface-1 ring-1 ring-line">
                {squad.map((p) => (
                  <li key={p.id}>
                    <Link href={`/player/${p.id}/`}
                      className="flex items-baseline justify-between gap-2 px-3 py-1.5 transition-colors hover:bg-surface-2">
                      <span className="truncate text-[14px]">
                        <span className="num mr-1.5 text-[12px] text-ink-3">{p.num ?? ""}</span>
                        {p.nick ?? p.name}
                      </span>
                      <span className="num shrink-0 text-[12px] text-ink-3">
                        {posAbbr(p.pos)} {p.min.toFixed(0)}′
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </div>
      </main>
    </TooltipProvider>
  );
}

function Stat({ label, v, d = 0, unit, hint }: {
  label: string; v: number; d?: number; unit?: string; hint?: string;
}) {
  const { show, hide } = useTooltip();
  return (
    <div onPointerEnter={(e) => hint && show(e, hint)} onPointerLeave={hide}>
      <dt className="eyebrow">{label}</dt>
      <dd className="num text-[22px] text-ink-1">
        {v.toFixed(d)}{unit && <span className="ml-0.5 text-[12px] text-ink-3">{unit}</span>}
      </dd>
    </div>
  );
}

function Mini({ label, v, suffix }: { label: string; v: number; suffix?: string }) {
  return (
    <div>
      <dt className="text-[12px] text-ink-3">{label}</dt>
      <dd className="num text-[15px] text-ink-1">{v.toFixed(suffix ? 1 : 0)}{suffix}</dd>
    </div>
  );
}
