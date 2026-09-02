"""이벤트를 컬럼 지향 JSON으로 직렬화한다.

행 지향 JSON 대신 컬럼 배열을 쓰는 이유: 키 이름이 이벤트마다 반복되지 않아
gzip 전 크기가 3~4배 작고, 프론트에서 타입드 배열로 바로 올릴 수 있다.

계획서 §6-1 은 `events.bin` 이었으나 컬럼 JSON으로 바꿨다.
gzip 후 크기가 비슷하면서 디버깅·검증이 훨씬 쉽고, 스키마 변경 비용이 낮다.
좌표가 실제로 무거운 쪽은 360(`frames.bin`)이고 그쪽은 바이너리를 유지한다.
"""
from __future__ import annotations

from common import SCHEMA_VERSION, write_json
from context import MatchContext

COLUMNS = ("pe", "t", "ty", "sd", "pl", "x", "y", "ex", "ey",
           "po", "pt", "oc", "ok", "xg", "rc", "fl", "ff")


def build_match(ctx: MatchContext) -> dict:
    cols: dict[str, list] = {c: [] for c in COLUMNS}
    for e in ctx.events:
        cols["pe"].append(e.period)
        cols["t"].append(e.t)
        cols["ty"].append(e.type_id)
        cols["sd"].append(e.side)
        cols["pl"].append(e.player_id or 0)
        cols["x"].append(None if e.x is None else round(e.x, 1))
        cols["y"].append(None if e.y is None else round(e.y, 1))
        cols["ex"].append(None if e.ex is None else round(e.ex, 1))
        cols["ey"].append(None if e.ey is None else round(e.ey, 1))
        cols["po"].append(e.poss)
        cols["pt"].append(e.pattern_id)
        cols["oc"].append(e.outcome_id)
        cols["ok"].append(e.ok)
        cols["xg"].append(round(e.xg, 4) if e.xg else 0)
        cols["rc"].append(e.recipient_id or 0)
        cols["fl"].append(e.flags)
        cols["ff"].append(1 if e.has_ff else 0)

    payload = {
        "v": SCHEMA_VERSION,
        "match_id": ctx.match_id,
        "n": len(ctx.events),
        "home_id": ctx.home_id,
        "away_id": ctx.away_id,
        "cols": cols,
    }
    path = write_json(f"match/{ctx.match_id}/events.json", payload)
    return {"events": len(ctx.events), "events_bytes": path.stat().st_size}
