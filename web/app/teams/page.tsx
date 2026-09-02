import { TeamsIndexClient } from "@/components/TeamsIndexClient";
import { getTeamsIndex } from "@/lib/data";

export const metadata = {
  title: "32팀 — Match Flow",
  description: "팀별 압박 지도, 볼 회수 위치, 존 흐름, 수비 라인 높이.",
};

export default async function TeamsPage() {
  return <TeamsIndexClient index={await getTeamsIndex()} />;
}
