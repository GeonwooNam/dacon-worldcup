import Link from "next/link";
import { MomentumSpark } from "@/components/MomentumSpark";
import { HeroScene } from "@/components/HeroScene";
import { getHeroScene } from "@/lib/hero";
import { getMatches, getTimeline, STAGE_KO, STAGE_ORDER } from "@/lib/data";
import type { MatchRow } from "@/lib/types";

export default async function Home() {
  const matches = await getMatches();
  // 결승 35분 디마리아 역습골 — 360 커버리지 100%, 11초 86m 전진
  const hero = await getHeroScene(3869685, 52, "아르헨티나", "프랑스");
  const moms = new Map<number, number[]>();
  await Promise.all(
    matches.map(async (m) => {
      const tl = await getTimeline(m.id);
      moms.set(m.id, tl.series.mom);
    }),
  );

  const byStage = new Map<string, MatchRow[]>();
  for (const m of matches) {
    const list = byStage.get(m.stage) ?? [];
    list.push(m);
    byStage.set(m.stage, list);
  }
  const stages = STAGE_ORDER.filter((s) => byStage.has(s));
  const totalGoals = matches.reduce((s, m) => s + m.goals, 0);
  const totalScenes = matches.reduce((s, m) => s + m.scenes, 0);

  return (
    <main className="mx-auto max-w-[1400px] px-4 pb-24 pt-8 sm:px-6">
      <section className="grid items-center gap-10 lg:grid-cols-[1fr_minmax(0,520px)]">
        <div>
          <p className="eyebrow">Match Flow · FIFA World Cup 2022</p>
          <h1 className="display mt-3 text-[clamp(2.1rem,5vw,3.6rem)] leading-[1.02]">
            경기는 어떻게 흘렀고
            <br />선수는 어디에 있었나
          </h1>
          <p className="mt-5 max-w-[44ch] text-[16px] leading-relaxed text-ink-2">
            2022 카타르 월드컵 64경기를 구간별로 다시 본다.
            리본에서 시간대를 고르면 지표도, 선수 배치도 그 구간만으로 다시 계산된다.
          </p>
          <dl className="mt-7 flex flex-wrap gap-x-8 gap-y-3">
            <Stat n={matches.length} label="경기" />
            <Stat n={totalGoals} label="골" />
            <Stat n={681} label="선수" />
            <Stat n={totalScenes} label="장면" />
          </dl>
        </div>
        {hero && <HeroScene hero={hero} />}
      </section>

      <nav className="mt-14 grid gap-3 sm:grid-cols-3" aria-label="주요 화면">
        <EntryCard
          href="#matches"
          eyebrow="매치 센터"
          title={`경기 ${matches.length}`}
          lines={["모멘텀 리본과 구간 크로스필터", "배치 밀도 · 빌드업 대형 · 패스 네트워크", "슛맵 · 압박 지도 · 존 흐름 · 장면"]}
        />
        <EntryCard
          href="/teams/"
          eyebrow="팀"
          title="팀 32"
          lines={["압박한 위치와 볼을 되찾은 지점", "존 사이 패스 흐름", "수비 라인 높이 · 스쿼드"]}
        />
        <EntryCard
          href="/players/"
          eyebrow="선수"
          title="선수 681"
          lines={["국면별 히트맵과 캐리·수신 위치", "상대 라인 사이에서 받은 횟수", "역할 지문과 선수 비교"]}
        />
      </nav>

      <section id="matches" className="mt-14 scroll-mt-6" aria-label="경기 목록">
        {stages.map((stage) => (
          <div key={stage} className="mb-10">
            <h2 className="display-wide mb-3 text-[14px] text-ink-3">{STAGE_KO[stage] ?? stage}</h2>
            <ul className="divide-y divide-line border-y border-line">
              {byStage.get(stage)!.map((m) => (
                <li key={m.id}>
                  <Link
                    href={`/match/${m.id}/`}
                    className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-2.5 transition-colors hover:bg-surface-1 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]"
                  >
                    <span className="flex items-baseline gap-2 truncate">
                      <span className="truncate text-[15px]">{m.home}</span>
                      <span className="num shrink-0 text-[15px] text-ink-2">
                        {m.score[0]}–{m.score[1]}
                      </span>
                      <span className="truncate text-[15px]">{m.away}</span>
                      {m.shootout && (
                        <span className="num shrink-0 text-[12px] text-ink-3">
                          (승부차기 {m.shootout[0]}–{m.shootout[1]})
                        </span>
                      )}
                    </span>
                    <span className="num hidden text-[13px] text-ink-3 sm:block">
                      xG {m.xg[0].toFixed(2)}–{m.xg[1].toFixed(2)}
                    </span>
                    <MomentumSpark mom={moms.get(m.id) ?? []} />
                    <span className="num hidden w-14 text-right text-[13px] text-ink-3 sm:block">
                      {m.date.slice(5)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <footer className="mt-16 border-t border-line pt-6 text-[13px] leading-relaxed text-ink-3">
        데이터 StatsBomb Open Data (FIFA World Cup 2022). 비상업·연구/교육 목적.
        지표 산출식과 한계는 <code className="num">docs/데이터_스키마.md</code> 참조.
      </footer>
    </main>
  );
}

function EntryCard({
  href, eyebrow, title, lines,
}: { href: string; eyebrow: string; title: string; lines: string[] }) {
  return (
    <Link
      href={href}
      className="group flex flex-col justify-between rounded-sm bg-surface-1 p-5 ring-1 ring-line transition-colors hover:bg-surface-2 hover:ring-line-strong"
    >
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <p className="display mt-1.5 text-[26px] leading-none">{title}</p>
      </div>
      <ul className="mt-4 space-y-1 text-[14px] leading-relaxed text-ink-3">
        {lines.map((l) => <li key={l}>{l}</li>)}
      </ul>
      <span className="mt-4 text-[14px] text-ink-2 transition-transform group-hover:translate-x-0.5">
        열기 →
      </span>
    </Link>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <div>
      <dt className="eyebrow">{label}</dt>
      <dd className="num text-[22px] text-ink-1">{n.toLocaleString("ko-KR")}</dd>
    </div>
  );
}
