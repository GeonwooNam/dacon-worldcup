"""점유 체인(possession)을 '장면'으로 카탈로그화한다.

계획서 §5-4 장면 탐색기와 §0 '정적 장면 카드'의 데이터층.
카드 렌더에 필요한 볼 경로(path)와 22인 스틸을 뽑을 프레임 인덱스(still)를 함께 싣는다.
M1 에서 이 레코드에 360 전 프레임을 붙이면 그대로 애니메이션이 된다.
"""
from __future__ import annotations

from collections import Counter

from common import (
    BOX_X, BOX_Y0, BOX_Y1, FINAL_THIRD_X, PITCH_X, SCHEMA_VERSION,
    T_BALL_RECEIPT, T_BALL_RECOVERY, T_CARRY, T_INTERCEPTION, T_OWN_GOAL_FOR,
    T_PASS, T_SHOT, write_json,
)
from context import (
    F_INTO_BOX, F_PENALTY, F_SWITCH, F_THROUGH_BALL, MatchContext, NormEvent,
)
from stats import attack_x, play_events

PAT_CORNER, PAT_FREE_KICK, PAT_THROW_IN = 2, 3, 4
PAT_COUNTER, PAT_GOAL_KICK, PAT_KEEPER, PAT_KICK_OFF = 6, 7, 8, 9
SET_PIECE_PATTERNS = {PAT_CORNER, PAT_FREE_KICK}
GK_PATTERNS = {PAT_GOAL_KICK, PAT_KEEPER}

PATH_TYPES = (T_PASS, T_CARRY, T_SHOT, T_BALL_RECEIPT)


def _chain_tags(ctx: MatchContext, evs: list[NormEvent], meta: dict) -> list[str]:
    tags: list[str] = []
    pat = meta["pat"]
    if meta["goal"]:
        tags.append("goal")
    if meta["penalty"]:
        tags.append("penalty")
    if meta["shots"]:
        tags.append("shot")
    if meta["box"]:
        tags.append("box_entry")
    if meta["max_x"] >= FINAL_THIRD_X:
        tags.append("final_third")
    if pat == PAT_COUNTER:
        tags.append("counter")
    if pat in SET_PIECE_PATTERNS:
        tags.append("set_piece")
    if pat in GK_PATTERNS:
        tags.append("gk_buildup")
    if pat == PAT_THROW_IN:
        tags.append("throw_in")
    if meta["dur"] <= 8 and meta["prog"] >= 40:
        tags.append("fast_break")
    if meta["start_x"] <= 40:
        tags.append("deep_start")
    if meta["n"] >= 12:
        tags.append("long_chain")

    first = evs[0]
    if first.type_id in (T_BALL_RECOVERY, T_INTERCEPTION):
        ax = attack_x(first)
        if ax is not None and ax >= 60:
            tags.append("press_win")

    n_switch = n_through = n_break = n_between = 0
    for e in evs:
        if e.type_id == T_PASS:
            if e.flags & F_SWITCH:
                n_switch += 1
            if e.flags & F_THROUGH_BALL:
                n_through += 1
            # 라인 브레이킹: 패스 시점 상대 수비 라인을 패스 도착점이 넘어섬
            if e.ok == 1 and e.ff and e.ff.get("def_line") is not None and e.ex is not None:
                ex_att = e.ex if e.side == 0 else PITCH_X - e.ex
                sx_att = attack_x(e)
                if sx_att is not None and sx_att < e.ff["def_line"] <= ex_att:
                    n_break += 1
        elif e.type_id == T_BALL_RECEIPT and e.ff and e.ff.get("between_lines"):
            n_between += 1

    meta["n_switch"] = n_switch
    meta["n_through"] = n_through
    meta["n_break"] = n_break
    meta["n_between"] = n_between
    for count, name in ((n_switch, "switch"), (n_through, "through_ball"),
                        (n_break, "line_break"), (n_between, "between_lines")):
        if count:
            tags.append(name)
    return tags


def _score(meta: dict, tags: list[str]) -> float:
    s = 0.0
    s += 100.0 if meta["goal"] else 0.0
    s += 70.0 * meta["xg"]
    s += 12.0 * meta["box"]
    s += 6.0 * meta["shots"]
    s += 0.0 if meta["penalty"] else 0.25 * meta["prog"]
    s += 10.0 if "counter" in tags else 0.0
    s += 8.0 if "fast_break" in tags else 0.0
    s += 6.0 if "press_win" in tags else 0.0
    s += 4.0 if "line_break" in tags else 0.0
    s += 3.0 if "between_lines" in tags else 0.0
    s += 5.0 * meta["ff"]          # 360 커버리지가 높을수록 재생 품질이 좋다
    return round(s, 2)


def build_match(ctx: MatchContext) -> tuple[dict, list[dict]]:
    events = play_events(ctx)
    chains: dict[int, list[NormEvent]] = {}
    for e in events:
        if e.poss:
            chains.setdefault(e.poss, []).append(e)

    scenes: list[dict] = []
    for poss in sorted(chains):
        evs = chains[poss]
        # 장면의 주체는 원칙적으로 점유 팀이지만, 두 가지 예외를 둔다.
        #  1) 체인 안에서 골이 나면 '득점한 팀'이 주체다. 상대 점유 도중 볼을 끊어
        #     그대로 득점하는 경우(폴란드-사우디 81분 레반도프스키) StatsBomb 은
        #     possession_team 을 뺏긴 팀으로 유지하기 때문에, 점유 팀만 보면 골을 놓친다.
        #  2) 골이 없으면 온볼 이벤트가 더 많은 쪽을 주체로 본다.
        goal_evs = [e for e in evs
                    if (e.type_id == T_SHOT and e.ok == 1) or e.type_id == T_OWN_GOAL_FOR]
        if goal_evs:
            side = goal_evs[-1].side
        else:
            counts = Counter(e.side for e in evs if e.type_id in PATH_TYPES and e.side in (0, 1))
            side = counts.most_common(1)[0][0] if counts else ctx.side(evs[0].poss_team_id)
        if side not in (0, 1):
            continue
        own = [e for e in evs if e.side == side]
        if not own:
            continue

        locs = [(e.x, e.y) for e in evs if e.type_id in PATH_TYPES and e.x is not None]
        has_shot = any(e.type_id == T_SHOT for e in evs if e.side == side)
        # 페널티 킥은 체인이 'Shot + Goal Keeper' 뿐이라 좌표가 1개다. 골을 잃지 않도록 예외.
        if len(locs) < (1 if has_shot else 2):
            continue

        att_xs = [attack_x(e) for e in own if e.x is not None]
        att_xs = [v for v in att_xs if v is not None]
        if not att_xs:
            continue
        start_x, max_x = att_xs[0], max(att_xs)

        shots = [e for e in own if e.type_id == T_SHOT]
        goal = bool(goal_evs)
        ff_n = sum(1 for e in evs if e.has_ff)

        meta = {
            "n": len(evs),
            "dur": evs[-1].t - evs[0].t,
            "pat": evs[0].pattern_id,
            "goal": goal,
            "shots": len(shots),
            "penalty": any(e.flags & F_PENALTY for e in shots),
            "xg": round(sum(e.xg for e in shots), 4),
            "box": sum(1 for e in own if e.flags & F_INTO_BOX),
            "start_x": round(start_x, 1),
            "max_x": round(max_x, 1),
            "prog": round(max_x - start_x, 1),
            "ff": round(ff_n / len(evs), 3),
        }
        tags = _chain_tags(ctx, evs, meta)

        # 정적 장면 카드용: 볼 경로 + 22인 스틸을 뽑을 프레임
        path = []
        for x, y in locs:
            p = [round(x, 1), round(y, 1)]
            if not path or path[-1] != p:
                path.append(p)
        last_e = own[-1]
        still = None
        for e in reversed(evs):
            if e.has_ff:
                still = e.i
                break

        scenes.append({
            "id": f"{ctx.match_id}-{poss}",
            "m": ctx.match_id,
            "po": poss,
            "sd": side,
            "i0": evs[0].i, "i1": evs[-1].i,
            "t0": evs[0].t, "t1": evs[-1].t,
            "still": still,
            "path": path,
            "tags": tags,
            "score": _score(meta, tags),
            **meta,
        })

    scenes.sort(key=lambda s: -s["score"])
    payload = {"v": SCHEMA_VERSION, "match_id": ctx.match_id,
               "n": len(scenes), "scenes": scenes}
    path_out = write_json(f"match/{ctx.match_id}/scenes.json", payload)

    # 전역 탐색기용 경량 행 (path 제외)
    light = [{k: s[k] for k in
              ("id", "m", "sd", "t0", "dur", "n", "pat", "goal", "penalty", "shots", "xg",
               "box", "prog", "ff", "tags", "score", "still", "i0", "i1",
               "n_break", "n_between", "n_switch", "n_through")}
             for s in scenes]
    return ({"scenes": len(scenes), "scenes_bytes": path_out.stat().st_size}, light)
