"""경기 1건의 원본을 한 번만 읽어 모든 빌더가 공유하는 정규화 테이블로 만든다.

360 파일이 총 439MB라 빌더마다 다시 읽으면 전처리가 몇 배 느려진다.
따라서 `MatchContext` 가 경기당 1회 로딩 + 1회 정규화 + 1회 360 파생지표 계산을 맡고,
build_*.py 는 이 결과만 소비한다.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any

from common import (
    BOX_X, BOX_Y0, BOX_Y1, FINAL_THIRD_X, GOAL_Y, PITCH_X,
    MatchFrame, T_CARRY, T_PASS, T_SHOT, clock, flip_xy,
    load_events, load_frames, load_lineups,
)

# 패스/이벤트 플래그 비트
F_THROUGH_BALL = 1 << 0
F_SWITCH = 1 << 1
F_CROSS = 1 << 2
F_CUT_BACK = 1 << 3
F_SHOT_ASSIST = 1 << 4
F_GOAL_ASSIST = 1 << 5
F_AERIAL_WON = 1 << 6
F_COUNTERPRESS = 1 << 7
F_UNDER_PRESSURE = 1 << 8
F_PROGRESSIVE = 1 << 9
F_INTO_BOX = 1 << 10
F_SET_PIECE = 1 << 11
F_PENALTY = 1 << 12

# 패스 실패로 간주하는 outcome id (StatsBomb: 성공 시 outcome 자체가 없음)
PASS_FAIL_OUTCOMES = {9, 74, 75, 76, 77}


def _dist(ax: float, ay: float, bx: float, by: float) -> float:
    return math.hypot(ax - bx, ay - by)


def _goal_dist(x: float, y: float) -> float:
    """공격 방향 골(x=120, y=40)까지의 거리."""
    return math.hypot(PITCH_X - x, GOAL_Y - y)


@dataclass
class NormEvent:
    """매치 프레임(홈이 좌→우)으로 정규화된 이벤트 1건."""
    i: int                       # 경기 내 순번 (0-based)
    uuid: str
    period: int
    t: int                       # 경기 시작 기준 절대 초
    type_id: int
    type_name: str
    team_id: int | None
    side: int                    # 0=home, 1=away, -1=팀 없음
    player_id: int | None
    position_id: int | None
    x: float | None
    y: float | None
    ex: float | None
    ey: float | None
    poss: int
    poss_team_id: int | None
    pattern_id: int
    outcome_id: int
    ok: int                      # 1 성공 / 0 실패 / -1 해당없음
    xg: float
    recipient_id: int | None
    duration: float
    flags: int
    has_ff: bool
    raw: dict = field(repr=False, default_factory=dict)

    # 360 파생 (프레임 없으면 None)
    ff: dict | None = None


class MatchContext:
    def __init__(self, match_id: int, meta: dict, *, with_360: bool = True):
        self.match_id = match_id
        self.meta = meta
        self.home_id = int(meta["home_team"]["home_team_id"])
        self.away_id = int(meta["away_team"]["away_team_id"])
        self.home_name = meta["home_team"]["home_team_name"]
        self.away_name = meta["away_team"]["away_team_name"]
        self.mf = MatchFrame(self.home_id)

        self.raw_events = load_events(match_id)
        self.lineups = load_lineups(match_id)
        self.frames = load_frames(match_id) if with_360 else {}

        self.players = self._build_player_registry()
        self.events = self._normalize_events()
        if self.frames:
            self._derive_360()

    # ------------------------------------------------------------ 기본

    def side(self, team_id: int | None) -> int:
        if team_id is None:
            return -1
        return 0 if team_id == self.home_id else 1

    def team_id_of(self, side: int) -> int:
        return self.home_id if side == 0 else self.away_id

    def _build_player_registry(self) -> dict[int, dict]:
        reg: dict[int, dict] = {}
        for team in self.lineups:
            tid = int(team["team_id"])
            for p in team["lineup"]:
                reg[int(p["player_id"])] = {
                    "id": int(p["player_id"]),
                    "name": p["player_name"],
                    "nick": p.get("player_nickname"),
                    "jersey": p.get("jersey_number"),
                    "team_id": tid,
                    "side": self.side(tid),
                    "country": (p.get("country") or {}).get("name"),
                    "positions": p.get("positions") or [],
                    "cards": p.get("cards") or [],
                }
        return reg

    # ------------------------------------------------------------ 정규화

    def _normalize_events(self) -> list[NormEvent]:
        out: list[NormEvent] = []
        for i, ev in enumerate(self.raw_events):
            team = ev.get("team") or {}
            tid = int(team["id"]) if team else None
            mf = self.mf

            loc = mf.loc(ev.get("location"), tid)
            x, y = (loc if loc else (None, None))

            type_id = int(ev["type"]["id"])
            type_name = ev["type"]["name"]
            flags = 0
            ex = ey = None
            outcome_id = 0
            ok = -1
            xg = 0.0
            recipient = None

            if ev.get("under_pressure"):
                flags |= F_UNDER_PRESSURE
            if ev.get("counterpress"):
                flags |= F_COUNTERPRESS

            if type_id == T_PASS:
                p = ev["pass"]
                end = mf.loc(p.get("end_location"), tid)
                if end:
                    ex, ey = end
                outcome_id = int((p.get("outcome") or {}).get("id", 0))
                ok = 0 if outcome_id in PASS_FAIL_OUTCOMES else 1
                recipient = int(p["recipient"]["id"]) if p.get("recipient") else None
                if p.get("through_ball"):
                    flags |= F_THROUGH_BALL
                if p.get("switch"):
                    flags |= F_SWITCH
                if p.get("cross"):
                    flags |= F_CROSS
                if p.get("cut_back"):
                    flags |= F_CUT_BACK
                if p.get("shot_assist"):
                    flags |= F_SHOT_ASSIST
                if p.get("goal_assist"):
                    flags |= F_GOAL_ASSIST
                if p.get("aerial_won"):
                    flags |= F_AERIAL_WON
                if p.get("type"):
                    flags |= F_SET_PIECE

            elif type_id == T_CARRY:
                end = mf.loc(ev["carry"].get("end_location"), tid)
                if end:
                    ex, ey = end
                ok = 1

            elif type_id == T_SHOT:
                s = ev["shot"]
                end = s.get("end_location")
                if end:
                    e2 = mf.loc(end[:2], tid)
                    if e2:
                        ex, ey = e2
                outcome_id = int((s.get("outcome") or {}).get("id", 0))
                ok = 1 if outcome_id == 97 else 0        # 97 = Goal
                xg = float(s.get("statsbomb_xg") or 0.0)
                shot_type = int((s.get("type") or {}).get("id", 87))
                if shot_type != 87:                # 87 = Open Play
                    flags |= F_SET_PIECE
                if shot_type == 88:                # 88 = Penalty
                    flags |= F_PENALTY

            else:
                for key in ("duel", "dribble", "ball_receipt", "interception",
                            "50_50", "substitution", "goalkeeper", "clearance"):
                    node = ev.get(key)
                    if isinstance(node, dict) and node.get("outcome"):
                        outcome_id = int(node["outcome"]["id"])
                        break

            # 전진성 판정 (패스/캐리 공통)
            if x is not None and ex is not None:
                # 매치 프레임 기준이므로 원정팀은 방향이 반대 → 이벤트 프레임으로 되돌려 계산
                sx, sy, tx, ty = (x, y, ex, ey)
                if mf.needs_flip(tid):
                    sx, sy = flip_xy(sx, sy)
                    tx, ty = flip_xy(tx, ty)
                if _goal_dist(tx, ty) < _goal_dist(sx, sy) - 5.0 and tx > sx:
                    flags |= F_PROGRESSIVE
                in_box_before = sx >= BOX_X and BOX_Y0 <= sy <= BOX_Y1
                in_box_after = tx >= BOX_X and BOX_Y0 <= ty <= BOX_Y1
                if in_box_after and not in_box_before:
                    flags |= F_INTO_BOX

            out.append(NormEvent(
                i=i,
                uuid=ev["id"],
                period=int(ev["period"]),
                t=clock(ev),
                type_id=type_id,
                type_name=type_name,
                team_id=tid,
                side=self.side(tid),
                player_id=int(ev["player"]["id"]) if ev.get("player") else None,
                position_id=int(ev["position"]["id"]) if ev.get("position") else None,
                x=x, y=y, ex=ex, ey=ey,
                poss=int(ev.get("possession") or 0),
                poss_team_id=int(ev["possession_team"]["id"]) if ev.get("possession_team") else None,
                pattern_id=int(ev["play_pattern"]["id"]) if ev.get("play_pattern") else 0,
                outcome_id=outcome_id,
                ok=ok,
                xg=xg,
                recipient_id=recipient,
                duration=float(ev.get("duration") or 0.0),
                flags=flags,
                has_ff=ev["id"] in self.frames,
                raw=ev,
            ))
        return out

    # ------------------------------------------------------------ 360 파생

    def _derive_360(self) -> None:
        """이벤트 프레임(행위 팀이 좌→우) 기준으로 구조 지표를 계산한다.

        방향에 의존하지 않는 값(라인 x, 근접 상대 수)만 뽑기 때문에
        매치 프레임으로 되돌릴 필요가 없다. `n_opp` 를 함께 실어 신뢰도를 표시한다.
        """
        for ne in self.events:
            raw_frame = self.frames.get(ne.uuid)
            if not raw_frame:
                continue
            ff = raw_frame["freeze_frame"]
            if not ff:
                continue

            actor = None
            mates: list[tuple[float, float]] = []
            opps: list[tuple[float, float]] = []
            opp_keeper_x = None
            own_keeper_x = None
            for p in ff:
                px, py = float(p["location"][0]), float(p["location"][1])
                if p.get("actor"):
                    actor = (px, py)
                if p.get("keeper"):
                    if p.get("teammate"):
                        own_keeper_x = px
                    else:
                        opp_keeper_x = px
                    continue
                (mates if p.get("teammate") else opps).append((px, py))

            n_opp = len(opps)
            opp_sorted = sorted(opps, key=lambda q: -q[0])     # 상대 골(x=120)에 가까운 순
            def_line = (sum(q[0] for q in opp_sorted[:4]) / min(4, n_opp)) if n_opp else None
            mid_line = None
            if n_opp >= 6:
                band = opp_sorted[4:8]
                mid_line = sum(q[0] for q in band) / len(band)

            info: dict[str, Any] = {
                "n": len(ff),
                "n_mate": len(mates),
                "n_opp": n_opp,
                "def_line": def_line,
                "mid_line": mid_line,
                "opp_keeper_x": opp_keeper_x,
                "own_keeper_x": own_keeper_x,
            }

            if actor:
                ax, ay = actor
                dists = sorted(_dist(ax, ay, q[0], q[1]) for q in opps) if opps else []
                info["press_dist"] = dists[0] if dists else None
                info["opp_3m"] = sum(1 for d in dists if d <= 3.0)
                info["opp_5m"] = sum(1 for d in dists if d <= 5.0)
                info["actor_x"] = ax
                # 라인 사이 수신: 상대 수비-미드 라인 사이 + 3m 내 상대 없음
                if def_line is not None and mid_line is not None:
                    info["between_lines"] = bool(
                        mid_line < ax < def_line and info["opp_3m"] == 0
                    )
                # 볼보다 뒤에 있는 상대 수 (= 남은 수비 인원)
                info["opp_ahead"] = sum(1 for q in opps if q[0] > ax)
                info["mate_ahead"] = sum(1 for q in mates if q[0] > ax)

            ne.ff = info


def load_context(match_id: int, match_index: dict[int, dict], *, with_360: bool = True) -> MatchContext:
    return MatchContext(match_id, match_index[match_id], with_360=with_360)
