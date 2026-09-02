import { notFound } from "next/navigation";
import { PlayerClient } from "@/components/PlayerClient";
import { getPlayer, getPlayersIndex } from "@/lib/data";

export const dynamicParams = false;

export async function generateStaticParams() {
  const idx = await getPlayersIndex();
  return idx.players.map((p) => ({ id: String(p.id) }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const idx = await getPlayersIndex();
  const p = idx.players.find((x) => x.id === Number(id));
  if (!p) return { title: "Match Flow" };
  return {
    title: `${p.nick ?? p.name} — Match Flow`,
    description: `${p.team} · ${p.mp}경기 ${p.min.toFixed(0)}분. 국면별 히트맵, 라인 사이 수신, 역할 지문.`,
  };
}

export default async function PlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const pid = Number(id);
  if (!Number.isFinite(pid)) notFound();

  const [player, idx] = await Promise.all([getPlayer(pid), getPlayersIndex()]);
  // 명단(players)은 빼고 넘긴다 — 681개 페이지에 157KB 짜리 같은 배열이 복제된다.
  const { players: _roster, ...meta } = idx;

  return (
    <PlayerClient
      player={player}
      groupLabel={idx.groups[player.group]}
      groupN={idx.group_n[player.group]}
      minMinutes={idx.min_minutes}
      meta={meta}
    />
  );
}
