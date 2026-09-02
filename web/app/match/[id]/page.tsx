import { notFound } from "next/navigation";
import { MatchClient } from "@/components/MatchClient";
import { getMatches, getScenes, getSummary, getTimeline } from "@/lib/data";

export const dynamicParams = false;

export async function generateStaticParams() {
  const matches = await getMatches();
  return matches.map((m) => ({ id: String(m.id) }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = (await getMatches()).find((x) => x.id === Number(id));
  if (!m) return { title: "Match Flow" };
  return {
    title: `${m.home} ${m.score[0]}-${m.score[1]} ${m.away} — Match Flow`,
    description: `${m.stage} · 구간을 끌면 지표와 360 형태가 다시 계산된다.`,
  };
}

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const matchId = Number(id);
  if (!Number.isFinite(matchId)) notFound();

  const [summary, timeline, scenes] = await Promise.all([
    getSummary(matchId),
    getTimeline(matchId),
    getScenes(matchId),
  ]);

  return <MatchClient summary={summary} timeline={timeline} scenes={scenes.scenes} />;
}
