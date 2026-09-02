import { PlayersIndexClient } from "@/components/PlayersIndexClient";
import { getPlayersIndex } from "@/lib/data";

export const metadata = {
  title: "선수 681명 — Match Flow",
  description: "2022 월드컵 전 선수. 국면별 히트맵, 라인 사이 수신, 역할 지문.",
};

export default async function PlayersPage() {
  return <PlayersIndexClient index={await getPlayersIndex()} />;
}
