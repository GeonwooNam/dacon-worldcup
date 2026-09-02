/** 클라이언트 지연 로더 — 매치 페이지 초기 로드에서 제외되는 것들.
 *  서버 전용 로더(node:fs)와 같은 파일에 두면 번들러가 node:fs 를 클라이언트로 끌고 온다.
 */
import type { EventsFile, Player, PlayersIndex } from "./types";

export async function fetchEvents(id: number, signal?: AbortSignal): Promise<EventsFile> {
  const res = await fetch(`/data/match/${id}/events.json`, { signal });
  if (!res.ok) throw new Error(`events.json 로드 실패 (${res.status})`);
  return res.json();
}

export async function fetchPlayer(id: number, signal?: AbortSignal): Promise<Player> {
  const res = await fetch(`/data/player/${id}.json`, { signal });
  if (!res.ok) throw new Error(`player/${id}.json 로드 실패 (${res.status})`);
  return res.json();
}

export async function fetchPlayersIndex(signal?: AbortSignal): Promise<PlayersIndex> {
  const res = await fetch("/data/players/index.json", { signal });
  if (!res.ok) throw new Error(`players/index.json 로드 실패 (${res.status})`);
  return res.json();
}
