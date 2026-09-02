import { CompareClient } from "@/components/CompareClient";
import { getPlayersIndex } from "@/lib/data";

export const metadata = {
  title: "선수 비교 — Match Flow",
  description: "두 선수의 역할 지문, 90분당 지표, 기본 통계, 패스 소나를 나란히 본다.",
};

export default async function ComparePage() {
  return <CompareClient meta={await getPlayersIndex()} />;
}
