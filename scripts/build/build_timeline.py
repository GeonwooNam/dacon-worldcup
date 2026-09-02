"""분 단위 흐름 시계열 + 이벤트 마커 (계획서 V7 모멘텀 타임라인의 데이터층).

프론트의 브러시 크로스필터는 events.json 을 직접 필터링하므로, 여기서는
'한눈에 보는 곡선'에 필요한 사전 집계만 만든다.
"""
from __future__ import annotations

from common import (
    PITCH_X, SCHEMA_VERSION, T_50_50, T_BAD_BEHAVIOUR, T_BLOCK, T_CARRY,
    T_DRIBBLE, T_DUEL, T_FOUL_COMMITTED, T_INTERCEPTION, T_OWN_GOAL_FOR,
    T_PASS, T_PRESSURE, T_SHOT, T_STARTING_XI, T_SUBSTITUTION,
    T_TACTICAL_SHIFT, write_json,
)
from context import MatchContext
from stats import FINAL_THIRD_X, attack_x, match_end, play_events

WINDOW = 5          # 롤링 윈도우(분), 중앙 정렬


def _rolling(values: list[float], window: int) -> list[float]:
    """중앙 정렬 이동합."""
    n = len(values)
    half = window // 2
    out = []
    for i in range(n):
        a, b = max(0, i - half), min(n, i + half + 1)
        out.append(sum(values[a:b]))
    return out


def build_match(ctx: MatchContext) -> dict:
    events = play_events(ctx)
    end_min = match_end(ctx) // 60 + 1
    n = end_min + 1

    zeros = lambda: [0.0] * n
    xg = {0: zeros(), 1: zeros()}
    shots = {0: zeros(), 1: zeros()}
    third = {0: zeros(), 1: zeros()}
    def_hi = {0: zeros(), 1: zeros()}
    opp_pass = {0: zeros(), 1: zeros()}
    line_sum = {0: zeros(), 1: zeros()}
    line_cnt = {0: zeros(), 1: zeros()}
    box = {0: zeros(), 1: zeros()}

    for e in events:
        m = min(e.t // 60, n - 1)
        s = e.side
        if s not in (0, 1):
            continue
        ax = attack_x(e)
        if e.type_id == T_SHOT:
            xg[s][m] += e.xg
            shots[s][m] += 1
        if ax is not None:
            if e.type_id in (T_PASS, T_CARRY, T_SHOT, T_DRIBBLE) and ax >= FINAL_THIRD_X:
                third[s][m] += 1
            if e.type_id in (T_PRESSURE, T_DUEL, T_INTERCEPTION, T_FOUL_COMMITTED, T_BLOCK, T_50_50) and ax >= 48:
                def_hi[s][m] += 1
            if e.type_id == T_PASS and ax <= 72:
                opp_pass[1 - s][m] += 1
        if e.flags & (1 << 10):        # F_INTO_BOX
            box[s][m] += 1
        if e.ff and e.ff.get("def_line") is not None:
            line_sum[1 - s][m] += PITCH_X - e.ff["def_line"]
            line_cnt[1 - s][m] += 1

    # 누적 xG
    cum = {}
    for s in (0, 1):
        acc, out = 0.0, []
        for v in xg[s]:
            acc += v
            out.append(round(acc, 3))
        cum[s] = out

    roll_third = {s: _rolling(third[s], WINDOW) for s in (0, 1)}
    roll_def = {s: _rolling(def_hi[s], WINDOW) for s in (0, 1)}
    roll_opp = {s: _rolling(opp_pass[s], WINDOW) for s in (0, 1)}
    roll_xg = {s: _rolling(xg[s], WINDOW) for s in (0, 1)}
    roll_ls = {s: _rolling(line_sum[s], WINDOW) for s in (0, 1)}
    roll_lc = {s: _rolling(line_cnt[s], WINDOW) for s in (0, 1)}

    tilt, ppda_h, ppda_a, line_h, line_a, mom = [], [], [], [], [], []
    for i in range(n):
        d = roll_third[0][i] + roll_third[1][i]
        t = roll_third[0][i] / d if d >= 4 else None      # 표본 4 미만이면 표시하지 않음
        tilt.append(None if t is None else round(100 * t, 1))
        for s, dst in ((0, ppda_h), (1, ppda_a)):
            dst.append(round(roll_opp[s][i] / roll_def[s][i], 2) if roll_def[s][i] >= 3 else None)
        for s, dst in ((0, line_h), (1, line_a)):
            dst.append(round(roll_ls[s][i] / roll_lc[s][i], 1) if roll_lc[s][i] >= 5 else None)
        base = 0.0 if t is None else (2 * t - 1)
        dxg = roll_xg[0][i] - roll_xg[1][i]
        mom.append(round(0.6 * base + 0.4 * max(-1.0, min(1.0, dxg * 2)), 3))

    markers = []
    for e in events:
        kind = detail = None
        if e.type_id == T_SHOT and e.ok == 1:
            kind, detail = "goal", {"xg": round(e.xg, 3), "pattern": e.pattern_id,
                                    "penalty": bool(e.flags & (1 << 11))}
        elif e.type_id == T_OWN_GOAL_FOR:
            kind, detail = "own_goal", {}
        elif e.type_id == T_SUBSTITUTION:
            rep = (e.raw.get("substitution") or {}).get("replacement") or {}
            kind, detail = "sub", {"in": rep.get("id"), "in_name": rep.get("name"),
                                   "reason": (e.raw["substitution"].get("outcome") or {}).get("name")}
        elif e.type_id == T_TACTICAL_SHIFT:
            kind, detail = "shift", {"formation": (e.raw.get("tactics") or {}).get("formation")}
        elif e.type_id == T_BAD_BEHAVIOUR:
            card = ((e.raw.get("bad_behaviour") or {}).get("card") or {}).get("name")
            if card:
                kind, detail = "card", {"card": card}
        elif e.type_id == T_FOUL_COMMITTED:
            card = ((e.raw.get("foul_committed") or {}).get("card") or {}).get("name")
            if card:
                kind, detail = "card", {"card": card}
        if kind:
            markers.append({
                "i": e.i, "t": e.t, "m": e.t // 60, "s": e.side,
                "k": kind, "pl": e.player_id, "d": detail,
            })

    formations = []
    for e in ctx.events:
        if e.type_id in (T_STARTING_XI, T_TACTICAL_SHIFT):
            tac = e.raw.get("tactics") or {}
            formations.append({
                "t": e.t, "s": e.side, "formation": tac.get("formation"),
                "xi": [{"pl": int(p["player"]["id"]), "pos": int(p["position"]["id"]),
                        "num": p.get("jersey_number")} for p in tac.get("lineup", [])],
                "start": e.type_id == T_STARTING_XI,
            })

    periods = {}
    for e in ctx.events:
        p = periods.setdefault(e.period, {"p": e.period, "start": e.t, "end": e.t})
        p["start"] = min(p["start"], e.t)
        p["end"] = max(p["end"], e.t)

    payload = {
        "v": SCHEMA_VERSION,
        "match_id": ctx.match_id,
        "end_min": end_min,
        "window": WINDOW,
        "periods": [periods[k] for k in sorted(periods)],
        "series": {
            "xg_h": cum[0], "xg_a": cum[1],
            "shots_h": [int(v) for v in shots[0]], "shots_a": [int(v) for v in shots[1]],
            "box_h": [int(v) for v in box[0]], "box_a": [int(v) for v in box[1]],
            "tilt": tilt, "ppda_h": ppda_h, "ppda_a": ppda_a,
            "line_h": line_h, "line_a": line_a, "mom": mom,
        },
        "markers": markers,
        "formations": formations,
    }
    path = write_json(f"match/{ctx.match_id}/timeline.json", payload)
    return {"timeline_bytes": path.stat().st_size, "markers": len(markers)}
