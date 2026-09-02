"""경기 1건에서 팀·선수 집계를 계산한다.

build_summary(경기 페이지)와 build_players(선수 페이지)가 같은 수치를 써야 하므로
계산은 여기 한 곳에만 둔다.
"""
from __future__ import annotations

from collections import defaultdict
from typing import Any

from common import (
    BOX_X, BOX_Y0, BOX_Y1, FINAL_THIRD_X, PITCH_X,
    T_50_50, T_BAD_BEHAVIOUR, T_BALL_RECEIPT, T_BALL_RECOVERY, T_BLOCK,
    T_CARRY, T_CLEARANCE, T_DISPOSSESSED, T_DRIBBLE, T_DUEL, T_FOUL_COMMITTED,
    T_FOUL_WON, T_INTERCEPTION, T_MISCONTROL, T_OFFSIDE, T_PASS, T_PRESSURE,
    T_SHOT, T_STARTING_XI, T_SUBSTITUTION,
)
from context import (
    F_COUNTERPRESS, F_CROSS, F_GOAL_ASSIST, F_INTO_BOX, F_PROGRESSIVE,
    F_SET_PIECE, F_SHOT_ASSIST, F_THROUGH_BALL, F_UNDER_PRESSURE,
    MatchContext, NormEvent,
)

DUEL_WON = {4, 16, 17}
DRIBBLE_COMPLETE = 8
SHOT_ON_TARGET = {97, 100, 96}     # Goal, Saved, Saved To Post


def attack_x(e: NormEvent) -> float | None:
    """매치 프레임 좌표를 '행위 팀이 좌→우'인 이벤트 프레임으로 되돌린다."""
    if e.x is None:
        return None
    return e.x if e.side == 0 else PITCH_X - e.x


SHOOTOUT_PERIOD = 5
RED_CARDS = {"Red Card", "Second Yellow"}


def play_events(ctx: MatchContext) -> list[NormEvent]:
    """정규시간+연장만. 승부차기(period 5)는 경기 지표에서 제외한다.

    승부차기 슛은 xG 0.78짜리 Shot 이벤트로 들어와 있어서, 걸러내지 않으면
    결승 스코어가 3-3이 아니라 7-5로 집계된다.
    """
    return [e for e in ctx.events if e.period < SHOOTOUT_PERIOD]


def match_end(ctx: MatchContext) -> int:
    return max((e.t for e in ctx.events if e.period < SHOOTOUT_PERIOD), default=0)


def player_minutes(ctx: MatchContext) -> dict[int, int]:
    """출전 시간(초)을 이벤트에서 직접 계산한다.

    라인업 JSON 의 positions[].from/to 문자열은 신뢰할 수 없다. 실제로 결승에서
    메시의 구간이 `from_period 4 -> to_period 1` 로 깨져 있어 합산하면 213분이 나온다.
    Starting XI / Substitution / 퇴장 이벤트만 쓰면 이런 왜곡이 없다.
    """
    end = match_end(ctx)
    on: dict[int, int] = {}
    mins: dict[int, int] = {}

    def close(pid: int, t: int) -> None:
        if pid in on:
            mins[pid] = mins.get(pid, 0) + max(0, t - on.pop(pid))

    for e in ctx.events:
        if e.period >= SHOOTOUT_PERIOD:
            continue
        if e.type_id == T_STARTING_XI:
            for p in (e.raw.get("tactics") or {}).get("lineup", []):
                on[int(p["player"]["id"])] = 0
        elif e.type_id == T_SUBSTITUTION:
            if e.player_id:
                close(e.player_id, e.t)
            rep = (e.raw.get("substitution") or {}).get("replacement")
            if rep:
                on[int(rep["id"])] = e.t
        elif e.type_id == T_BAD_BEHAVIOUR:
            card = ((e.raw.get("bad_behaviour") or {}).get("card") or {}).get("name")
            if card in RED_CARDS and e.player_id:
                close(e.player_id, e.t)

    for pid in list(on):
        close(pid, end)
    return mins


STAT_KEYS = (
    "touches passes passes_ok pass_dist prog_passes final_third_passes box_passes "
    "key_passes assists crosses crosses_ok through_balls long_passes "
    "carries carry_dist prog_carries box_carries "
    "dribbles dribbles_ok shots shots_on goals xg np_xg "
    "receptions receptions_bl receptions_press "
    "pressures counterpressures duels duels_won aerials aerials_won "
    "interceptions recoveries clearances blocks fouls fouled "
    "dispossessed miscontrols offsides "
    "under_pressure_events touches_att_third touches_box"
).split()


def blank_row() -> dict[str, Any]:
    return {k: 0 for k in STAT_KEYS}


def player_rows(ctx: MatchContext) -> dict[int, dict[str, Any]]:
    rows: dict[int, dict[str, Any]] = defaultdict(blank_row)
    mins = player_minutes(ctx)
    # 이벤트가 하나도 없는 교체 투입 선수도 행을 갖도록 먼저 채운다
    for pid, secs in mins.items():
        if secs > 0:
            rows[pid]
    touch_types = (T_PASS, T_CARRY, T_SHOT, T_BALL_RECEIPT, T_DRIBBLE, T_CLEARANCE)

    for e in play_events(ctx):
        pid = e.player_id
        if not pid:
            continue
        r = rows[pid]
        ax = attack_x(e)

        if e.type_id in touch_types and e.x is not None:
            r["touches"] += 1
            if ax is not None and ax >= FINAL_THIRD_X:
                r["touches_att_third"] += 1
            if ax is not None and ax >= BOX_X and BOX_Y0 <= (e.y or 40) <= BOX_Y1:
                r["touches_box"] += 1
        if e.flags & F_UNDER_PRESSURE:
            r["under_pressure_events"] += 1

        if e.type_id == T_PASS:
            r["passes"] += 1
            r["passes_ok"] += 1 if e.ok == 1 else 0
            if e.x is not None and e.ex is not None:
                d = ((e.ex - e.x) ** 2 + (e.ey - e.y) ** 2) ** 0.5
                r["pass_dist"] += d
                if d >= 30:
                    r["long_passes"] += 1
            if e.flags & F_PROGRESSIVE:
                r["prog_passes"] += 1
            ex_att = None if e.ex is None else (e.ex if e.side == 0 else PITCH_X - e.ex)
            if ex_att is not None and ex_att >= FINAL_THIRD_X and e.ok == 1:
                r["final_third_passes"] += 1
            if (e.flags & F_INTO_BOX) and e.ok == 1:
                r["box_passes"] += 1
            if e.flags & F_SHOT_ASSIST:
                r["key_passes"] += 1
            if e.flags & F_GOAL_ASSIST:
                r["assists"] += 1
            if e.flags & F_CROSS:
                r["crosses"] += 1
                r["crosses_ok"] += 1 if e.ok == 1 else 0
            if e.flags & F_THROUGH_BALL:
                r["through_balls"] += 1

        elif e.type_id == T_CARRY:
            if e.x is not None and e.ex is not None:
                d = ((e.ex - e.x) ** 2 + (e.ey - e.y) ** 2) ** 0.5
                if d >= 1.0:
                    r["carries"] += 1
                    r["carry_dist"] += d
                    if e.flags & F_PROGRESSIVE:
                        r["prog_carries"] += 1
                    if e.flags & F_INTO_BOX:
                        r["box_carries"] += 1

        elif e.type_id == T_SHOT:
            r["shots"] += 1
            r["xg"] += e.xg
            if not (e.flags & F_SET_PIECE):
                r["np_xg"] += e.xg
            if e.outcome_id in SHOT_ON_TARGET:
                r["shots_on"] += 1
            if e.ok == 1:
                r["goals"] += 1

        elif e.type_id == T_BALL_RECEIPT:
            if e.outcome_id == 0:
                r["receptions"] += 1
                if e.ff:
                    if e.ff.get("between_lines"):
                        r["receptions_bl"] += 1
                    if (e.ff.get("opp_3m") or 0) >= 1:
                        r["receptions_press"] += 1

        elif e.type_id == T_PRESSURE:
            r["pressures"] += 1
            if e.flags & F_COUNTERPRESS:
                r["counterpressures"] += 1
        elif e.type_id == T_DUEL:
            r["duels"] += 1
            if e.outcome_id in DUEL_WON:
                r["duels_won"] += 1
        elif e.type_id == T_INTERCEPTION:
            r["interceptions"] += 1
        elif e.type_id == T_BALL_RECOVERY:
            r["recoveries"] += 1
        elif e.type_id == T_CLEARANCE:
            r["clearances"] += 1
        elif e.type_id == T_BLOCK:
            r["blocks"] += 1
        elif e.type_id == T_FOUL_COMMITTED:
            r["fouls"] += 1
        elif e.type_id == T_FOUL_WON:
            r["fouled"] += 1
        elif e.type_id == T_DISPOSSESSED:
            r["dispossessed"] += 1
        elif e.type_id == T_MISCONTROL:
            r["miscontrols"] += 1
        elif e.type_id == T_OFFSIDE:
            r["offsides"] += 1
        elif e.type_id == T_DRIBBLE:
            r["dribbles"] += 1
            if e.outcome_id == DRIBBLE_COMPLETE:
                r["dribbles_ok"] += 1

        for node in ("pass", "clearance", "miscontrol", "shot"):
            n = e.raw.get(node)
            if isinstance(n, dict) and "aerial_won" in n:
                r["aerials"] += 1
                r["aerials_won"] += 1 if n["aerial_won"] else 0
                break

    for pid, r in rows.items():
        p = ctx.players.get(pid, {})
        r["minutes"] = round(mins.get(pid, 0) / 60, 1)
        r["pass_dist"] = round(r["pass_dist"], 1)
        r["carry_dist"] = round(r["carry_dist"], 1)
        r["xg"] = round(r["xg"], 4)
        r["np_xg"] = round(r["np_xg"], 4)
        r["team_id"] = p.get("team_id")
        r["side"] = p.get("side", -1)
    return dict(rows)


def team_totals(ctx: MatchContext, rows: dict[int, dict] | None = None) -> dict[int, dict[str, Any]]:
    """side(0/1) -> 팀 집계."""
    rows = rows if rows is not None else player_rows(ctx)
    tot: dict[int, dict[str, Any]] = {}
    for s in (0, 1):
        tot[s] = blank_row()
        tot[s].update(poss_events=0, def_actions_high=0, opp_passes_high=0)

    for r in rows.values():
        s = r["side"]
        if s not in (0, 1):
            continue
        for k in STAT_KEYS:
            tot[s][k] += r[k]

    line_samples: dict[int, list[float]] = {0: [], 1: []}
    for e in play_events(ctx):
        if e.side in (0, 1) and e.type_id in (T_PASS, T_CARRY, T_SHOT, T_DRIBBLE):
            tot[e.side]["poss_events"] += 1
        ax = attack_x(e)
        if ax is not None and e.side in (0, 1):
            if e.type_id in (T_PRESSURE, T_DUEL, T_INTERCEPTION, T_FOUL_COMMITTED, T_BLOCK, T_50_50) and ax >= 48:
                tot[e.side]["def_actions_high"] += 1
            if e.type_id == T_PASS and ax <= 72:
                tot[1 - e.side]["opp_passes_high"] += 1
        if e.ff and e.ff.get("def_line") is not None and e.side in (0, 1):
            # 행위 팀의 상대(=1-side)가 세운 수비 라인. 자기 골문 기준 높이로 환산.
            line_samples[1 - e.side].append(PITCH_X - e.ff["def_line"])

    total_poss = (tot[0]["poss_events"] + tot[1]["poss_events"]) or 1
    for s in (0, 1):
        t = tot[s]
        t["possession"] = round(100 * t["poss_events"] / total_poss, 1)
        t["ppda"] = round(t["opp_passes_high"] / t["def_actions_high"], 2) if t["def_actions_high"] else None
        sm = line_samples[s]
        t["line_height"] = round(sum(sm) / len(sm), 1) if sm else None
        t["line_height_n"] = len(sm)
        t["pass_pct"] = round(100 * t["passes_ok"] / t["passes"], 1) if t["passes"] else None
        t["xg"] = round(t["xg"], 3)
        t["np_xg"] = round(t["np_xg"], 3)
        t["pass_dist"] = round(t["pass_dist"], 1)
        t["carry_dist"] = round(t["carry_dist"], 1)

    denom = (tot[0]["touches_att_third"] + tot[1]["touches_att_third"]) or 1
    tot[0]["field_tilt"] = round(100 * tot[0]["touches_att_third"] / denom, 1)
    tot[1]["field_tilt"] = round(100 * tot[1]["touches_att_third"] / denom, 1)
    return tot
