"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { MomentumRibbon } from "@/components/MomentumRibbon";
import { TeamCompare } from "@/components/TeamCompare";
import { SceneCard } from "@/components/SceneCard";
import { TooltipProvider } from "@/components/Tooltip";
import { DEFAULT_WINDOW, WindowScrubber } from "@/components/WindowScrubber";
import { ShapePanel, type ShapeSide } from "@/components/panels/ShapePanel";
import { PassNetworkPanel } from "@/components/panels/PassNetwork";
import { ShotMapPanel } from "@/components/panels/ShotMap";
import { PressureMapPanel } from "@/components/panels/PressureMap";
import { ZoneFlowPanel } from "@/components/panels/ZoneFlow";
import { BuildupPanel } from "@/components/panels/BuildupPanel";
import { fetchEvents } from "@/lib/fetch";
import { Frames, loadFrames } from "@/lib/frames";
import {
  heatFromEvents, indicesInRange, metricsForRange, passNetwork,
  recoveryPoints, scenesInRange, shotsInRange, zoneFlow, type Range,
} from "@/lib/analysis";
import { framesInTimeRange, observationCoverage, occupancy, shapeStats } from "@/lib/shape";
import { buildupSnapshots } from "@/lib/buildup";
import { T } from "@/lib/enums";
import type { EventsFile, Scene, Summary, Timeline } from "@/lib/types";
import { formation } from "@/lib/format";

type TabId = "shape" | "buildup" | "pass" | "shots" | "press" | "zones" | "scenes";
/** null = 양 팀 */
type TeamSel = 0 | 1 | null;

const TABS: { id: TabId; label: string; teams: TeamSel[] }[] = [
  { id: "shape", label: "배치 밀도", teams: [0, 1, null] },
  { id: "buildup", label: "빌드업 대형", teams: [0, 1] },
  { id: "pass", label: "패스 네트워크", teams: [0, 1] },
  { id: "shots", label: "슛맵", teams: [null, 0, 1] },
  { id: "press", label: "압박", teams: [0, 1] },
  { id: "zones", label: "존 흐름", teams: [0, 1] },
  { id: "scenes", label: "장면", teams: [null] },
];

const PRESSURE_TYPES = new Set<number>([T.PRESSURE]);
/** 스크러버는 모든 탭에 둔다.
 *  슛맵에만 없으면 "다른 탭에서 잡은 구간이 슛맵에도 걸려 있는데 여기선 못 바꾼다"가 되어
 *  구간이 어디서 왔는지 알 수 없다. 구간은 전역이므로 조작도 전역이어야 한다. */
const SCRUBBABLE: TabId[] = ["shape", "buildup", "pass", "shots", "press", "zones", "scenes"];

export function MatchClient({
  summary, timeline, scenes,
}: {
  summary: Summary; timeline: Timeline; scenes: Scene[];
}) {
  const endMin = timeline.end_min;
  const fullRange: Range = useMemo(() => ({ t0: 0, t1: endMin * 60 + 59 }), [endMin]);

  const [range, setRange] = useState<Range>(fullRange);
  const [tab, setTab] = useState<TabId>("shape");
  const [team, setTeam] = useState<TeamSel>(0);
  const [windowMin, setWindowMin] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [events, setEvents] = useState<EventsFile | null>(null);
  const [frames, setFrames] = useState<Frames | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [urlReady, setUrlReady] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const t = q.get("t");
    if (t) {
      const [a, b] = t.split("-").map(Number);
      if (Number.isFinite(a) && Number.isFinite(b) && b > a) {
        setRange({ t0: a * 60, t1: b * 60 + 59 });
        setWindowMin(b - a);
      }
    }
    const tb = q.get("tab");
    if (tb && TABS.some((x) => x.id === tb)) setTab(tb as TabId);
    const tm = q.get("team");
    if (tm === "0" || tm === "1") setTeam(Number(tm) as 0 | 1);
    else if (tm === "both") setTeam(null);
    setUrlReady(true);
  }, []);

  useEffect(() => {
    if (!urlReady) return;
    const q = new URLSearchParams();
    const isFull = range.t0 <= fullRange.t0 && range.t1 >= fullRange.t1;
    if (!isFull) q.set("t", `${Math.floor(range.t0 / 60)}-${Math.floor(range.t1 / 60)}`);
    if (tab !== "shape") q.set("tab", tab);
    if (team !== 0) q.set("team", team === null ? "both" : String(team));
    const theme = document.documentElement.dataset.theme;
    if (theme) q.set("theme", theme);
    const qs = q.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [range, tab, team, urlReady, fullRange]);

  useEffect(() => {
    const ac = new AbortController();
    fetchEvents(summary.match_id, ac.signal).then(setEvents).catch((e) => {
      if (e.name !== "AbortError") setErr(String(e));
    });
    loadFrames(summary.match_id, ac.signal).then(setFrames).catch(() => {});
    return () => ac.abort();
  }, [summary.match_id]);

  /** 탭이 바뀌면 그 탭이 허용하는 팀 선택으로 맞춘다. */
  const tabDef = TABS.find((t) => t.id === tab)!;
  useEffect(() => {
    if (!tabDef.teams.includes(team)) setTeam(tabDef.teams[0]);
  }, [tabDef, team]);

  const names = useMemo(() => {
    const m = new Map<number, string>();
    for (const s of ["0", "1"] as const) {
      for (const p of summary.lineups[s]) m.set(p.id, p.nick ?? p.name);
    }
    return m;
  }, [summary]);
  const nums = useMemo(() => {
    const m = new Map<number, number | null>();
    for (const s of ["0", "1"] as const) {
      for (const p of summary.lineups[s]) m.set(p.id, p.num);
    }
    return m;
  }, [summary]);
  const positions = useMemo(() => {
    const m = new Map<number, number | null>();
    for (const s of ["0", "1"] as const) {
      for (const p of summary.lineups[s]) m.set(p.id, p.pos);
    }
    return m;
  }, [summary]);

  const idx = useMemo(() => (events ? indicesInRange(events, range) : []), [events, range]);
  const metrics = useMemo(() => (events ? metricsForRange(events, idx) : null), [events, idx]);
  const one: 0 | 1 = team === null ? 0 : team;

  const net = useMemo(
    () => (events && tab === "pass" ? passNetwork(events, idx, one) : null),
    [events, idx, one, tab],
  );
  const shots = useMemo(
    () => (events && tab === "shots" ? shotsInRange(events, idx) : null),
    [events, idx, tab],
  );
  const press = useMemo(
    () => (events && tab === "press"
      ? {
          pressure: heatFromEvents(events, idx, one, PRESSURE_TYPES),
          recoveries: recoveryPoints(events, idx, one),
        }
      : null),
    [events, idx, one, tab],
  );
  const zones = useMemo(
    () => (events && tab === "zones" ? zoneFlow(events, idx, one) : null),
    [events, idx, one, tab],
  );

  const buildup = useMemo(
    () => (frames && events && tab === "buildup"
      ? buildupSnapshots(frames, events, range, one)
      : null),
    [frames, events, range, one, tab],
  );

  const shape = useMemo(() => {
    if (!frames || !events || tab !== "shape") return null;
    const list = framesInTimeRange(frames, events, range);
    const build = (s: 0 | 1): ShapeSide => ({
      occ: occupancy(frames, list, s),
      stats: shapeStats(frames, list, s),
      color: s === 0 ? "var(--home)" : "var(--away)",
      name: s === 0 ? summary.home.name : summary.away.name,
      attackRight: s === 0,
    });
    return {
      sides: team === null ? [build(0), build(1)] : [build(team)],
      coverage: observationCoverage(frames, list),
    };
  }, [frames, events, range, team, tab, summary]);

  const rangeScenes = useMemo(
    () => scenesInRange(scenes, range).sort((a, b) => b.score - a.score),
    [scenes, range],
  );

  const home = summary.home.name;
  const away = summary.away.name;
  const teamColor = one === 0 ? "var(--home)" : "var(--away)";
  const teamName = one === 0 ? home : away;
  const isFull = range.t0 <= fullRange.t0 && range.t1 >= fullRange.t1;
  const rangeLabel = isFull ? "경기 전체" : `${Math.floor(range.t0 / 60)}′–${Math.floor(range.t1 / 60)}′`;

  const onRibbonRange = useCallback((r: Range | null) => {
    setPlaying(false);
    if (r === null) {
      setWindowMin(0);
      setRange(fullRange);
    } else {
      setWindowMin(Math.round((r.t1 - r.t0) / 60));
      setRange(r);
    }
  }, [fullRange]);

  return (
    <TooltipProvider>
      <div className="mx-auto max-w-[1400px] px-4 pb-24 pt-5 sm:px-6">
        <Scoreboard summary={summary} />

        <section className="mt-6" aria-label="모멘텀 리본">
          <MomentumRibbon
            timeline={timeline} homeName={home} awayName={away}
            playerNames={names} range={range} onRange={onRibbonRange}
          />
        </section>

        {err && (
          <p className="mt-6 rounded-sm bg-surface-1 p-4 text-[14px] text-ink-2 ring-1 ring-line">
            데이터를 불러오지 못했습니다. <code className="num">python scripts/build/build_all.py</code> 를 먼저 실행하세요.
          </p>
        )}

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section aria-label="피치 시각화">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div role="tablist" aria-label="시각화 선택" className="scroll-x flex gap-1">
                {TABS.map((t) => (
                  <button
                    key={t.id} role="tab" aria-selected={tab === t.id}
                    onClick={() => setTab(t.id)}
                    className={`whitespace-nowrap rounded-sm px-2.5 py-1.5 text-[14px] transition-colors ${
                      tab === t.id
                        ? "bg-surface-2 text-ink-1 ring-1 ring-line-strong"
                        : "text-ink-3 hover:text-ink-2"
                    }`}
                  >
                    {t.label}
                    {t.id === "scenes" && <span className="num ml-1.5 text-[12px] text-ink-3">{rangeScenes.length}</span>}
                  </button>
                ))}
              </div>
              {tabDef.teams.length > 1 && (
                <div role="radiogroup" aria-label="팀 선택" className="flex gap-1">
                  {tabDef.teams.map((s) => (
                    <button
                      key={String(s)} role="radio" aria-checked={team === s}
                      onClick={() => setTeam(s)}
                      className="rounded-sm px-2.5 py-1.5 text-[14px] transition-opacity"
                      style={{
                        color: team === s
                          ? s === 0 ? "var(--home)" : s === 1 ? "var(--away)" : "var(--ink-1)"
                          : "var(--ink-3)",
                        opacity: team === s ? 1 : 0.7,
                        boxShadow: team === s ? "inset 0 -2px 0 currentColor" : "none",
                      }}
                    >
                      {s === 0 ? home : s === 1 ? away : "양 팀"}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {SCRUBBABLE.includes(tab) && (
              <div className="mb-3 rounded-sm bg-surface-1 px-3 py-2 ring-1 ring-line">
                <WindowScrubber
                  endMin={endMin} windowMin={windowMin} range={range}
                  playing={playing} speed={speed}
                  onWindow={setWindowMin} onRange={setRange}
                  onPlaying={setPlaying} onSpeed={setSpeed}
                />
              </div>
            )}

            <div className="rounded-sm bg-surface-1 p-3 ring-1 ring-line sm:p-4">
              <h2 className="sr-only">{tabDef.label}</h2>
              {!events && !err && <Skeleton />}
              {tab === "shape" && (shape
                ? <ShapePanel sides={shape.sides} coverage={shape.coverage} overlay={team === null} />
                : events && <Skeleton note="360 프레임을 불러오는 중" />)}
              {tab === "buildup" && (buildup
                ? <BuildupPanel snaps={buildup} color={teamColor}
                    oppColor={one === 0 ? "var(--away)" : "var(--home)"}
                    teamName={teamName} oppName={one === 0 ? away : home}
                    attackRight={one === 0} />
                : events && <Skeleton note="360 프레임을 불러오는 중" />)}
              {tab === "pass" && net && (
                <PassNetworkPanel net={net} side={one} color={teamColor} teamName={teamName}
                  names={names} nums={nums} positions={positions} />
              )}
              {tab === "shots" && shots && (
                <ShotMapPanel shots={shots} names={names} homeName={home} awayName={away}
                  sideFilter={team} />
              )}
              {tab === "press" && press && metrics && (
                <PressureMapPanel side={one} pressure={press.pressure} recoveries={press.recoveries}
                  color={teamColor} teamName={teamName} ppda={metrics[one].ppda} names={names} />
              )}
              {tab === "zones" && zones && (
                <ZoneFlowPanel flow={zones} color={teamColor} teamName={teamName} side={one} />
              )}
              {tab === "scenes" && (
                rangeScenes.length === 0
                  ? <p className="py-12 text-center text-[14px] text-ink-3">이 구간에는 표시할 장면이 없다.</p>
                  : (
                    <>
                      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {rangeScenes.slice(0, 12).map((s) => (
                          <SceneCard key={s.id} scene={s} frames={frames}
                            homeName={home} awayName={away} />
                        ))}
                      </div>
                      {rangeScenes.length > 12 && (
                        <p className="mt-3 text-[14px] text-ink-3">
                          중요도 상위 12개만 표시. 구간 {rangeScenes.length}개 중.
                        </p>
                      )}
                    </>
                  )
              )}
            </div>
          </section>

          <aside>
            <h2 className="eyebrow mb-2">{rangeLabel} 지표</h2>
            <div className="rounded-sm bg-surface-1 p-3 ring-1 ring-line">
              {metrics
                ? <TeamCompare home={metrics[0]} away={metrics[1]} homeName={home} awayName={away} />
                : <Skeleton short />}
            </div>
            <MomentumNote />
          </aside>
        </div>
      </div>
    </TooltipProvider>
  );
}

/** 모멘텀이 무엇인지 화면 안에서 답한다. 근거를 감추면 곡선은 장식이 된다. */
function MomentumNote() {
  return (
    <details className="mt-4 rounded-sm bg-surface-1 p-3 text-[14px] leading-relaxed ring-1 ring-line">
      <summary className="cursor-pointer text-ink-2">모멘텀 곡선은 어떻게 계산되나</summary>
      <div className="mt-2 space-y-2 text-ink-3">
        <p>
          5분 중앙정렬 창에서 두 값을 섞는다. 위(홈)/아래(원정)로 갈리는 −1~1 지표다.
        </p>
        <p className="num text-[13px] text-ink-2">
          모멘텀 = 0.6 × (영역 우위) + 0.4 × (위협 우위)
        </p>
        <ul className="list-disc space-y-1 pl-4">
          <li>
            <b className="text-ink-2">영역 우위</b> = 2 × 필드 틸트 − 1.
            필드 틸트는 5분 창에서 상대 진영 터치를 어느 팀이 더 가졌는지의 비율이다.
          </li>
          <li>
            <b className="text-ink-2">위협 우위</b> = 5분 창의 xG 차이 × 2 (−1~1로 자름).
            0.5 xG 차이면 최대치에 닿는다.
          </li>
        </ul>
        <p>
          즉 <b className="text-ink-2">어느 진영에서 경기가 이뤄졌는가</b>를 주로 보고,
          <b className="text-ink-2"> 실제로 위험한 장면을 만들었는가</b>로 보정한다.
          터치 표본이 5분 창에 4개 미만이면 영역 우위는 0으로 둔다.
        </p>
      </div>
    </details>
  );
}

function Scoreboard({ summary }: { summary: Summary }) {
  const [h, a] = summary.score;
  return (
    <header>
      <Link href="/" className="eyebrow hover:text-ink-2">← 64경기</Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="flex items-end gap-4 sm:gap-6">
          <TeamBlock name={summary.home.name} manager={summary.home.manager}
            form={summary.home.formation} color="var(--home)" align="right" />
          <p className="display shrink-0 text-[clamp(2.5rem,7vw,4rem)] leading-none">
            <span style={{ color: "var(--home)" }}>{h}</span>
            <span className="mx-2 text-ink-3">–</span>
            <span style={{ color: "var(--away)" }}>{a}</span>
          </p>
          <TeamBlock name={summary.away.name} manager={summary.away.manager}
            form={summary.away.formation} color="var(--away)" align="left" />
        </div>
        <dl className="num flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-ink-3">
          <div><dt className="sr-only">단계</dt><dd>{summary.stage}</dd></div>
          <div><dt className="sr-only">날짜</dt><dd>{summary.date}</dd></div>
          {summary.stadium && <div><dt className="sr-only">경기장</dt><dd>{summary.stadium}</dd></div>}
          {summary.shootout && (
            <div><dt className="sr-only">승부차기</dt>
              <dd>승부차기 {summary.shootout[0]}–{summary.shootout[1]}</dd></div>
          )}
        </dl>
      </div>
    </header>
  );
}

function TeamBlock({
  name, manager, form, color, align,
}: {
  name: string; manager: string | null; form: number | null;
  color: string; align: "left" | "right";
}) {
  return (
    <div className={align === "right" ? "text-right" : "text-left"}>
      <h1 className="display-wide text-[clamp(1.05rem,2.5vw,1.6rem)]" style={{ color }}>{name}</h1>
      <p className="num mt-0.5 text-[13px] text-ink-3">
        {formation(form)}{manager ? ` · ${manager}` : ""}
      </p>
    </div>
  );
}

function Skeleton({ note, short }: { note?: string; short?: boolean }) {
  return (
    <div className="flex items-center justify-center" style={{ minHeight: short ? 160 : 320 }}>
      <p className="eyebrow animate-pulse">{note ?? "불러오는 중"}</p>
    </div>
  );
}
