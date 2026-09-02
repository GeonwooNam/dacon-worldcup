"""360 프리즈프레임을 브라우저가 바로 읽는 바이너리로 압축한다 (계획서 §6-2).

원본 JSON 439MB → 양자화 바이너리 약 20MB. 좌표는 **매치 프레임**(홈이 좌→우)으로
정규화해 저장하므로 프론트는 어느 팀이 행위 팀인지 몰라도 그대로 그릴 수 있다.

레이아웃 (little-endian)
    header  32B
        magic       4s   "MF36"
        version     u16
        flags       u16
        match_id    u32
        frame_count u32
        player_total u32
        vertex_total u32
        reserved    u32 x2
    index   frame_count x 16B
        event_index   u32   events.json 의 행 번호
        player_offset u32   players 섹션 레코드 번호
        area_offset   u32   areas 섹션 정점 번호
        player_count  u8
        vertex_count  u8
        pad           u16
    players player_total x 5B   { x u16, y u16, flags u8 }
        flags bit0 home / bit1 actor / bit2 keeper
    (4바이트 경계까지 패딩)
    areas   vertex_total x 4B   { x u16, y u16 }

좌표 인코딩
    q = round((v + OFFSET) * 100),  v = q / 100 - OFFSET,  OFFSET = 12.0

    피치 밖 좌표를 잘라내지 않기 위해 오프셋을 둔다. 360 원본의 실제 범위는
    x [-6.71, 129.42], y [-10.19, 89.99] 로, 전체 좌표의 1.03%(31,638개)가
    피치 밖에 있다. 골라인 뒤에 서 있는 선수 등이 여기 해당한다.
    0~120 으로 클램프하면 최대 9.4m 가 잘려나가므로 [-12, +132] 범위를 담는다.
"""
from __future__ import annotations

import struct

from common import PITCH_X, PITCH_Y, SCHEMA_VERSION, write_bytes
from context import MatchContext

MAGIC = b"MF36"
HEADER = struct.Struct("<4sHHIIIIII")     # 32B
INDEX = struct.Struct("<IIIBBH")          # 16B

BIT_HOME = 1
BIT_ACTOR = 2
BIT_KEEPER = 4


COORD_OFFSET = 12.0
COORD_MAX = 65535


def _q(v: float) -> int:
    """좌표를 1/100 단위 uint16 으로 양자화 (오프셋 +12m)."""
    return max(0, min(int(round((v + COORD_OFFSET) * 100)), COORD_MAX))


def _unq(q: int) -> float:
    return q / 100.0 - COORD_OFFSET


def build_match(ctx: MatchContext) -> dict:
    if not ctx.frames:
        return {"frames": 0, "frames_bytes": 0}

    index_rows: list[tuple[int, int, int, int, int]] = []
    players = bytearray()
    areas = bytearray()
    n_players = 0
    n_vertices = 0

    for e in ctx.events:
        raw = ctx.frames.get(e.uuid)
        if not raw:
            continue
        ff = raw.get("freeze_frame") or []
        area = raw.get("visible_area") or []
        flip = ctx.mf.needs_flip(e.team_id)

        p_off = n_players
        count = 0
        for p in ff:
            if count >= 255:
                break
            px, py = float(p["location"][0]), float(p["location"][1])
            if flip:
                px, py = PITCH_X - px, PITCH_Y - py
            # freeze_frame 의 teammate 는 '행위 팀 기준'이므로 홈/원정으로 환산한다
            is_home = p.get("teammate") != flip
            bits = (BIT_HOME if is_home else 0)
            if p.get("actor"):
                bits |= BIT_ACTOR
            if p.get("keeper"):
                bits |= BIT_KEEPER
            players += struct.pack("<HHB", _q(px), _q(py), bits)
            count += 1
        n_players += count

        a_off = n_vertices
        verts = 0
        # visible_area 는 [x1,y1,x2,y2,...] 평탄 배열
        for k in range(0, len(area) - 1, 2):
            if verts >= 255:
                break
            ax, ay = float(area[k]), float(area[k + 1])
            if flip:
                ax, ay = PITCH_X - ax, PITCH_Y - ay
            areas += struct.pack("<HH", _q(ax), _q(ay))
            verts += 1
        n_vertices += verts

        index_rows.append((e.i, p_off, a_off, count, verts))

    pad = (-len(players)) % 4
    blob = bytearray()
    blob += HEADER.pack(MAGIC, SCHEMA_VERSION, 0, ctx.match_id,
                        len(index_rows), n_players, n_vertices, 0, 0)
    for row in index_rows:
        blob += INDEX.pack(row[0], row[1], row[2], row[3], row[4], 0)
    blob += players
    blob += b"\x00" * pad
    blob += areas

    path = write_bytes(f"match/{ctx.match_id}/frames.bin", bytes(blob))
    return {
        "frames": len(index_rows),
        "frame_players": n_players,
        "frames_bytes": path.stat().st_size,
    }


def read_back(path) -> dict:
    """검증용 리더 — 프론트 파서와 동일한 규약을 따른다."""
    blob = open(path, "rb").read()
    magic, ver, _f, mid, nframes, nplayers, nverts, _r1, _r2 = HEADER.unpack_from(blob, 0)
    assert magic == MAGIC, magic
    idx_start = HEADER.size
    players_start = idx_start + nframes * INDEX.size
    areas_start = players_start + nplayers * 5 + (-(nplayers * 5)) % 4
    frames = []
    for k in range(nframes):
        ei, poff, aoff, pc, vc, _ = INDEX.unpack_from(blob, idx_start + k * INDEX.size)
        pts = []
        for j in range(pc):
            x, y, bits = struct.unpack_from("<HHB", blob, players_start + (poff + j) * 5)
            pts.append((_unq(x), _unq(y), bits))
        poly = []
        for j in range(vc):
            x, y = struct.unpack_from("<HH", blob, areas_start + (aoff + j) * 4)
            poly.append((_unq(x), _unq(y)))
        frames.append({"event_index": ei, "players": pts, "area": poly})
    return {"version": ver, "match_id": mid, "frames": frames}
