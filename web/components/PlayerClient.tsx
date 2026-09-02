"use client";

import { useState } from "react";
import Link from "next/link";
import { TooltipProvider } from "@/components/Tooltip";
import { Radar } from "@/components/player/Radar";
import { Compare } from "@/components/player/Compare";
import { Sonar } from "@/components/player/Sonar";
import { CarryPanel, HeatPanel, ReceptionPanel } from "@/components/player/PitchMaps";
import { MatchFilter } from "@/components/player/MatchFilter";
import { posAbbr } from "@/lib/positions";
import { STAGE_KO } from "@/lib/labels";
import type { Player, PlayersMeta } from "@/lib/types";

type TabId = "heat" | "sonar" | "carry" | "receive";
const TABS: { id: TabId; label: string }[] = [
  { id: "heat", label: "히트맵" },
  { id: "receive", label: "수신" },
  { id: "carry", label: "캐리" },
  { id: "sonar", label: "패스 소나" },
];

export function PlayerClient({
  player, meta, groupLabel, groupN, minMinutes,
}: {
  player: Player;
  meta: PlayersMeta;
  groupLabel: string;
  groupN: number;
  minMinutes: number;
}) {
  const [tab, setTab] = useState<TabId>("heat");
  /** 히트맵·수신·캐리에 한 번에 걸리는 경기 필터 */
  const [matchIdx, setMatchIdx] = useState<number | null>(null);
  const radarAxes = meta.radar;
  const color = "var(--away)";
  const t = player.totals;
  const p90 = player.per90;

  return (
    <TooltipProvider>
      <main className="mx-auto max-w-[1400px] px-4 pb-24 pt-5 sm:px-6">
        <Link href="/players/" className="eyebrow hover:text-ink-2">← 선수 681명</Link>

        <header className="mt-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div>
            <h1 className="display text-[clamp(1.8rem,4vw,2.75rem)] leading-none">
              {player.nick ?? player.name}
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-ink-2">
              <Link href={`/team/${player.team_id}/`} className="hover:text-ink-1">{player.team}</Link>
              {player.num !== null && <span className="num text-ink-3">#{player.num}</span>}
              <span className="num text-ink-3">
                {player.pos.map(([id]) => posAbbr(id)).filter(Boolean).join(" · ")}
              </span>
              <span className="num text-ink-3">{t.minutes.toFixed(0)}분 · {player.matches.length}경기</span>
            </p>
            {player.nick && player.nick !== player.name && (
              <p className="mt-1 text-[12px] text-ink-3">{player.name}</p>
            )}
          </div>
          <dl className="flex flex-wrap gap-x-6 gap-y-2">
            <Stat label="골" v={t.goals} />
            <Stat label="어시스트" v={t.assists} />
            <Stat label="xG" v={t.xg} d={2} />
            <Stat label="키패스" v={t.key_passes} />
            <Stat label="라인 사이 수신" v={t.receptions_bl} hint="상대 수비-미드 라인 사이에서 받은 횟수 — 360 데이터로만 셀 수 있다" />
            {player.overall !== null && (
              <Stat label="관여 지수" v={player.overall} d={0}
                hint="같은 포지션군 대비 8개 지표 백분위의 평균. 얼마나 잘했는지가 아니라 얼마나 많은 국면에 관여했는지를 요약한 값이다" />
            )}
          </dl>
        </header>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section aria-label="선수 시각화">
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
            {tab !== "sonar" && (
              <div className="mb-3 rounded-sm bg-surface-1 px-3 py-2 ring-1 ring-line">
                <MatchFilter matches={player.matches} value={matchIdx} onChange={setMatchIdx} />
              </div>
            )}

            <div className="rounded-sm bg-surface-1 p-3 ring-1 ring-line sm:p-4">
              {tab === "heat" && <HeatPanel player={player} color={color} matchIdx={matchIdx} />}
              {tab === "receive" && (
                <ReceptionPanel player={player} color={color}
                  oppColor="var(--home)" matchIdx={matchIdx} />
              )}
              {tab === "carry" && <CarryPanel player={player} color={color} matchIdx={matchIdx} />}
              {tab === "sonar" && (
                player.sonar.length
                  ? <Sonar cells={player.sonar} color={color} />
                  : <p className="py-12 text-center text-[14px] text-ink-3">패스 기록이 없다.</p>
              )}
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-ink-3">
              피치 그림은 <b className="text-ink-2">{player.team}이 좌→우로 공격하는 기준</b>이다.
              경기별 실제 방향과 무관하게 통일해 선수끼리 비교할 수 있게 했다.
              {tab === "sonar"
                ? " 소나는 위쪽이 전방이고, 부채꼴 길이가 횟수, 색이 진할수록 성공률이 높다. 소나는 경기별로 나눌 수 없다."
                : ""}
            </p>
          </section>

          <aside className="space-y-6">
            <section aria-label="역할 지문">
              <h2 className="eyebrow mb-2">역할 지문</h2>
              <div className="rounded-sm bg-surface-1 p-3 ring-1 ring-line">
                {player.pct ? (
                  <Radar axes={radarAxes}
                    series={[{ name: player.nick ?? player.name, pct: player.pct, color }]}
                    reference={`${groupLabel} ${groupN}명`} />
                ) : (
                  <p className="py-8 text-center text-[13px] leading-relaxed text-ink-3">
                    출전 {minMinutes}분 미만이라 백분위를 내지 않는다.
                    <br />표본이 작으면 90분 환산값이 요동친다.
                  </p>
                )}
              </div>
            </section>

            <section aria-label="90분당 지표">
              <h2 className="eyebrow mb-2">90분당</h2>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-sm bg-surface-1 p-3 ring-1 ring-line">
                <Per90 label="터치" v={p90.touches} />
                <Per90 label="패스" v={p90.passes} />
                <Per90 label="전진 패스" v={p90.prog_passes} />
                <Per90 label="전진 캐리" v={p90.prog_carries} />
                <Per90 label="라인 사이 수신" v={p90.receptions_bl} />
                <Per90 label="압박 속 수신" v={p90.receptions_press} />
                <Per90 label="압박" v={p90.pressures} />
                <Per90 label="볼 회수" v={p90.recoveries} />
              </dl>
            </section>

            {player.similar && (
              <section aria-label="유사한 선수">
                <h2 className="eyebrow mb-2">비슷한 역할</h2>
                <ul className="divide-y divide-line rounded-sm bg-surface-1 ring-1 ring-line">
                  {player.similar.map((s) => (
                    <li key={s.id}>
                      <Link href={`/player/${s.id}/`}
                        className="flex items-baseline justify-between gap-3 px-3 py-2 transition-colors hover:bg-surface-2">
                        <span className="truncate text-[14px]">{s.name}</span>
                        <span className="num shrink-0 text-[12px] text-ink-3">{s.team}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <p className="mt-1.5 text-[12px] leading-relaxed text-ink-3">
                  같은 {groupLabel} 중 90분당 지표 14개를 표준화해 코사인 유사도로 뽑았다.
                </p>
              </section>
            )}

            <section aria-label="경기 로그">
              <h2 className="eyebrow mb-2">경기 {player.matches.length}</h2>
              <ul className="divide-y divide-line rounded-sm bg-surface-1 ring-1 ring-line">
                {player.matches.map((m) => (
                  <li key={m.m}>
                    <Link href={`/match/${m.m}/`}
                      className="block px-3 py-2 transition-colors hover:bg-surface-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[14px]">vs {m.opp}</span>
                        <span className="num shrink-0 text-[12px] text-ink-3">
                          {m.st.minutes.toFixed(0)}′
                        </span>
                      </div>
                      <p className="num mt-0.5 text-[12px] text-ink-3">
                        {STAGE_KO[m.stage] ?? m.stage} · 터치 {m.st.touches} · 패스 {m.st.passes}
                        {m.st.goals ? ` · 골 ${m.st.goals}` : ""}
                        {m.st.assists ? ` · 도움 ${m.st.assists}` : ""}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </div>

        <Compare base={player} meta={meta} />
      </main>
    </TooltipProvider>
  );
}

function Stat({ label, v, d = 0, hint }: { label: string; v: number; d?: number; hint?: string }) {
  return (
    <div title={hint}>
      <dt className="eyebrow">{label}</dt>
      <dd className="num text-[22px] text-ink-1">{v.toFixed(d)}</dd>
    </div>
  );
}

function Per90({ label, v }: { label: string; v: number }) {
  return (
    <div>
      <dt className="text-[12px] text-ink-3">{label}</dt>
      <dd className="num text-[15px] text-ink-1">{v.toFixed(1)}</dd>
    </div>
  );
}
