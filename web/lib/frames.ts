/** frames.bin 파서 — scripts/build/build_360.py 의 포맷과 1:1.
 *
 *  header 32B   magic "MF36" | version u16 | flags u16 | match_id u32
 *               frame_count u32 | player_total u32 | vertex_total u32 | reserved u32 x2
 *  index        frame_count x 16B { event_index u32, player_offset u32,
 *                                   area_offset u32, player_count u8, vertex_count u8, pad u16 }
 *  players      player_total x 5B { x u16, y u16, flags u8 }   flags bit0 home | bit1 actor | bit2 keeper
 *  (4바이트 경계까지 패딩)
 *  areas        vertex_total x 4B { x u16, y u16 }
 *
 *  좌표: v = q / 100 - 12  (피치 밖 좌표 1.03% 를 잘라내지 않기 위한 오프셋)
 */

export const COORD_OFFSET = 12;

export const BIT_HOME = 1;
export const BIT_ACTOR = 2;
export const BIT_KEEPER = 4;

export interface Frame {
  /** events.json 의 행 번호 */
  eventIndex: number;
  playerOffset: number;
  playerCount: number;
  areaOffset: number;
  vertexCount: number;
}

export class Frames {
  readonly version: number;
  readonly matchId: number;
  readonly frames: Frame[];
  private readonly view: DataView;
  private readonly playersStart: number;
  private readonly areasStart: number;
  /** eventIndex -> frames 배열의 위치 */
  private readonly byEvent: Map<number, number>;

  constructor(buffer: ArrayBuffer) {
    const view = new DataView(buffer);
    const magic = String.fromCharCode(
      view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3),
    );
    if (magic !== "MF36") throw new Error(`frames.bin 매직이 다릅니다: ${magic}`);

    this.view = view;
    this.version = view.getUint16(4, true);
    this.matchId = view.getUint32(8, true);
    const frameCount = view.getUint32(12, true);
    const playerTotal = view.getUint32(16, true);

    const indexStart = 32;
    this.playersStart = indexStart + frameCount * 16;
    this.areasStart = this.playersStart + playerTotal * 5 + ((-(playerTotal * 5) % 4) + 4) % 4;

    this.frames = new Array(frameCount);
    this.byEvent = new Map();
    for (let i = 0; i < frameCount; i++) {
      const o = indexStart + i * 16;
      const f: Frame = {
        eventIndex: view.getUint32(o, true),
        playerOffset: view.getUint32(o + 4, true),
        areaOffset: view.getUint32(o + 8, true),
        playerCount: view.getUint8(o + 12),
        vertexCount: view.getUint8(o + 13),
      };
      this.frames[i] = f;
      this.byEvent.set(f.eventIndex, i);
    }
  }

  /** 프레임의 선수 좌표를 콜백으로 흘려보낸다 (배열 할당 없이 순회). */
  eachPlayer(
    frame: Frame,
    fn: (x: number, y: number, isHome: boolean, isActor: boolean, isKeeper: boolean) => void,
  ): void {
    const { view, playersStart } = this;
    for (let j = 0; j < frame.playerCount; j++) {
      const o = playersStart + (frame.playerOffset + j) * 5;
      const bits = view.getUint8(o + 4);
      fn(
        view.getUint16(o, true) / 100 - COORD_OFFSET,
        view.getUint16(o + 2, true) / 100 - COORD_OFFSET,
        (bits & BIT_HOME) !== 0,
        (bits & BIT_ACTOR) !== 0,
        (bits & BIT_KEEPER) !== 0,
      );
    }
  }

  players(frame: Frame) {
    const out: { x: number; y: number; home: boolean; actor: boolean; keeper: boolean }[] = [];
    this.eachPlayer(frame, (x, y, home, actor, keeper) =>
      out.push({ x, y, home, actor, keeper }));
    return out;
  }

  /** 카메라 관측 범위 폴리곤. 이 밖의 선수는 데이터에 존재하지 않는다. */
  area(frame: Frame): [number, number][] {
    const out: [number, number][] = [];
    for (let j = 0; j < frame.vertexCount; j++) {
      const o = this.areasStart + (frame.areaOffset + j) * 4;
      out.push([
        this.view.getUint16(o, true) / 100 - COORD_OFFSET,
        this.view.getUint16(o + 2, true) / 100 - COORD_OFFSET,
      ]);
    }
    return out;
  }

  frameForEvent(eventIndex: number): Frame | undefined {
    const i = this.byEvent.get(eventIndex);
    return i === undefined ? undefined : this.frames[i];
  }

  /** 이벤트 인덱스 구간 [i0, i1] 에 걸친 프레임들. */
  framesInRange(i0: number, i1: number): Frame[] {
    return this.frames.filter((f) => f.eventIndex >= i0 && f.eventIndex <= i1);
  }
}

export async function loadFrames(matchId: number, signal?: AbortSignal): Promise<Frames> {
  const res = await fetch(`/data/match/${matchId}/frames.bin`, { signal });
  if (!res.ok) throw new Error(`frames.bin 로드 실패 (${res.status})`);
  return new Frames(await res.arrayBuffer());
}
