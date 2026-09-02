import { notFound } from "next/navigation";
import { TeamClient } from "@/components/TeamClient";
import { getPlayersIndex, getTeam, getTeamsIndex } from "@/lib/data";

export const dynamicParams = false;

export async function generateStaticParams() {
  const idx = await getTeamsIndex();
  return idx.teams.map((t) => ({ id: String(t.id) }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = (await getTeamsIndex()).teams.find((x) => x.id === Number(id));
  if (!t) return { title: "Match Flow" };
  return {
    title: `${t.name} — Match Flow`,
    description: `${t.mp}경기 · 압박 지도, 볼 회수 위치, 존 흐름, 수비 라인 높이.`,
  };
}

export default async function TeamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tid = Number(id);
  if (!Number.isFinite(tid)) notFound();

  const [team, players] = await Promise.all([getTeam(tid), getPlayersIndex()]);
  const squad = players.players
    .filter((p) => p.team_id === tid)
    .sort((a, b) => b.min - a.min);

  return <TeamClient team={team} squad={squad} />;
}
