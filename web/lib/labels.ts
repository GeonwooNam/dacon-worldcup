/** 서버/클라이언트 양쪽에서 쓰는 표시용 상수.
 *  lib/data.ts 는 `server-only` 이므로 여기에 두어야 클라이언트 컴포넌트가 가져다 쓸 수 있다.
 */
import type { MatchRow, PosGroup } from "./types";

export const STAGE_ORDER = [
  "Group Stage", "Round of 16", "Quarter-finals", "Semi-finals",
  "3rd Place Final", "Final",
];

export const STAGE_KO: Record<string, string> = {
  "Group Stage": "조별리그",
  "Round of 16": "16강",
  "Quarter-finals": "8강",
  "Semi-finals": "4강",
  "3rd Place Final": "3-4위전",
  "Final": "결승",
};

export const GROUP_ORDER: PosGroup[] = ["GK", "DF", "MF", "AM", "FW"];

export function matchLabel(m: MatchRow): string {
  const so = m.shootout ? ` (승부차기 ${m.shootout[0]}-${m.shootout[1]})` : "";
  return `${m.home} ${m.score[0]}-${m.score[1]} ${m.away}${so}`;
}
