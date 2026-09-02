import "server-only";

/** 홈 히어로용 — 특정 장면 하나의 스틸을 빌드 시점에 뽑아 인라인한다.
 *  frames.bin 전체(260KB)를 홈 화면에 보내지 않기 위해 서버에서 한 프레임만 디코딩한다.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Frames } from "./frames";
import type { Scene, ScenesFile } from "./types";

const DATA = path.join(process.cwd(), "public", "data");

export interface HeroScene {
  matchId: number;
  home: string;
  away: string;
  minute: number;
  scene: Scene;
  players: { x: number; y: number; home: boolean; actor: boolean; keeper: boolean }[];
  area: [number, number][];
}

export async function getHeroScene(
  matchId: number, possession: number, home: string, away: string,
): Promise<HeroScene | null> {
  const scenesFile = JSON.parse(
    await readFile(path.join(DATA, `match/${matchId}/scenes.json`), "utf8"),
  ) as ScenesFile;
  const scene = scenesFile.scenes.find((s) => s.po === possession);
  if (!scene) return null;

  const buf = await readFile(path.join(DATA, `match/${matchId}/frames.bin`));
  const frames = new Frames(
    buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer,
  );
  // 체인에서 **가장 많은 선수가 보이는** 프레임을 고른다.
  // scene.still 은 마지막 프레임인데, 슛 순간은 카메라가 좁혀져 있어 9명밖에 안 잡힌다.
  const inChain = frames.framesInRange(scene.i0, scene.i1);
  const frame = inChain.reduce<typeof inChain[number] | undefined>(
    (best, f) => (!best || f.playerCount > best.playerCount ? f : best),
    undefined,
  );
  return {
    matchId, home, away,
    minute: Math.floor(scene.t0 / 60),
    scene,
    players: frame ? frames.players(frame) : [],
    area: frame ? frames.area(frame) : [],
  };
}
