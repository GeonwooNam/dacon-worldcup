import "server-only";

/** 서버(빌드 시점) 데이터 로더.
 *  빌드 시점(서버 컴포넌트)에는 파일시스템에서, 런타임에는 fetch 로 읽는다.
 *  web/public/data 는 파이썬 파이프라인 산출물이다 — `python scripts/build/build_all.py` 선행 필요.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import type {
  Enums, MatchesFile, Player, PlayersIndex, ScenesFile, Summary, Team, TeamsIndex, Timeline,
} from "./types";

const DATA_DIR = path.join(process.cwd(), "public", "data");

async function readData<T>(rel: string): Promise<T> {
  try {
    return JSON.parse(await readFile(path.join(DATA_DIR, rel), "utf8")) as T;
  } catch (err) {
    throw new Error(
      `데이터 파일을 읽지 못했습니다: public/data/${rel}\n` +
        `먼저 전처리를 실행하세요:  python scripts/build/build_all.py\n${String(err)}`,
    );
  }
}

export const getMatches = () => readData<MatchesFile>("matches.json").then((f) => f.matches);
export const getSummary = (id: number) => readData<Summary>(`match/${id}/summary.json`);
export const getTimeline = (id: number) => readData<Timeline>(`match/${id}/timeline.json`);
export const getScenes = (id: number) => readData<ScenesFile>(`match/${id}/scenes.json`);
export const getEnums = () => readData<Enums>("enums.json");
export const getPlayersIndex = () => readData<PlayersIndex>("players/index.json");
export const getPlayer = (id: number) => readData<Player>(`player/${id}.json`);
export const getTeamsIndex = () => readData<TeamsIndex>("teams/index.json");
export const getTeam = (id: number) => readData<Team>(`team/${id}.json`);

/** 표시용 상수는 lib/labels.ts 로 옮겼다 — 이 파일은 server-only 라
 *  클라이언트 컴포넌트가 여기서 무언가를 가져오면 빌드가 깨진다. */
export { GROUP_ORDER, STAGE_KO, STAGE_ORDER, matchLabel } from "./labels";
