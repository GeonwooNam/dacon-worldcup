"""경기 페이지 헤더/요약 — 메타, 스코어, 팀 집계, 라인업+선수별 경기 스탯."""
from __future__ import annotations

from collections import Counter

from common import SCHEMA_VERSION, T_BAD_BEHAVIOUR, T_FOUL_COMMITTED, T_SHOT, write_json
from context import MatchContext
from stats import SHOOTOUT_PERIOD, match_end, player_minutes, player_rows, team_totals


def _shootout(ctx: MatchContext) -> list[int] | None:
    pens = [e for e in ctx.events if e.period == SHOOTOUT_PERIOD and e.type_id == T_SHOT]
    if not pens:
        return None
    out = [0, 0]
    for e in pens:
        if e.ok == 1 and e.side in (0, 1):
            out[e.side] += 1
    return out


def build_match(ctx: MatchContext, rows: dict[int, dict] | None = None) -> tuple[dict, dict]:
    rows = rows if rows is not None else player_rows(ctx)
    totals = team_totals(ctx, rows)
    mins = player_minutes(ctx)
    meta = ctx.meta

    starters: set[int] = set()
    formation = {0: None, 1: None}
    for e in ctx.events:
        if e.type_id == 35 and e.side in (0, 1):        # Starting XI
            tac = e.raw.get("tactics") or {}
            formation[e.side] = tac.get("formation")
            for p in tac.get("lineup", []):
                starters.add(int(p["player"]["id"]))

    # 주 포지션은 라인업 문자열 대신 이벤트의 position 필드 최빈값으로 잡는다
    pos_hist: dict[int, Counter] = {}
    for e in ctx.events:
        if e.player_id and e.position_id:
            pos_hist.setdefault(e.player_id, Counter())[e.position_id] += 1

    # 카드도 라인업이 아니라 이벤트에서 뽑는다. 라인업의 cards[].time 은 신뢰할 수 없다
    # (네덜란드-아르헨티나 3869321 에서 승부차기 뒤 뒤메프리스의 퇴장이 '12:44' 로 기록됨).
    cards: dict[int, list[dict]] = {}
    for e in ctx.events:
        node = e.raw.get("bad_behaviour") if e.type_id == T_BAD_BEHAVIOUR else (
            e.raw.get("foul_committed") if e.type_id == T_FOUL_COMMITTED else None)
        card = (node or {}).get("card") if isinstance(node, dict) else None
        if card and e.player_id:
            cards.setdefault(e.player_id, []).append({
                "t": e.t, "m": e.t // 60, "p": e.period, "type": card["name"],
            })

    lineups = {0: [], 1: []}
    for pid, p in ctx.players.items():
        side = p["side"]
        if side not in (0, 1):
            continue
        secs = mins.get(pid, 0)
        row = rows.get(pid)
        hist = pos_hist.get(pid)
        lineups[side].append({
            "id": pid,
            "name": p["name"],
            "nick": p["nick"],
            "num": p["jersey"],
            "pos": hist.most_common(1)[0][0] if hist else None,
            "min": round(secs / 60, 1),
            "starter": pid in starters,
            "cards": cards.get(pid, []),
            "st": {k: v for k, v in row.items() if k not in ("team_id", "side")} if row else None,
        })
    for side in (0, 1):
        lineups[side].sort(key=lambda r: (not r["starter"], -(r["min"] or 0)))

    payload = {
        "v": SCHEMA_VERSION,
        "match_id": ctx.match_id,
        "date": meta.get("match_date"),
        "kick_off": meta.get("kick_off"),
        "stage": (meta.get("competition_stage") or {}).get("name"),
        "stadium": (meta.get("stadium") or {}).get("name"),
        "referee": (meta.get("referee") or {}).get("name"),
        "week": meta.get("match_week"),
        "end_min": match_end(ctx) // 60 + 1,
        "score": [meta.get("home_score"), meta.get("away_score")],
        "shootout": _shootout(ctx),
        "home": {
            "id": ctx.home_id, "name": ctx.home_name,
            "group": meta["home_team"].get("home_team_group"),
            "manager": (meta["home_team"].get("managers") or [{}])[0].get("name"),
            "formation": formation[0],
        },
        "away": {
            "id": ctx.away_id, "name": ctx.away_name,
            "group": meta["away_team"].get("away_team_group"),
            "manager": (meta["away_team"].get("managers") or [{}])[0].get("name"),
            "formation": formation[1],
        },
        "totals": {"0": totals[0], "1": totals[1]},
        "lineups": {"0": lineups[0], "1": lineups[1]},
    }
    path = write_json(f"match/{ctx.match_id}/summary.json", payload)
    return {"summary_bytes": path.stat().st_size}, payload
