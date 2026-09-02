"""팀 페이지 데이터 — 압박 지도, 회복 위치, 존 흐름, 대회 누적 (계획서 V11·V12)."""
from __future__ import annotations

from collections import Counter, defaultdict

from common import (
    HEAT_NX, HEAT_NY, PITCH_X, PITCH_Y, SCHEMA_VERSION,
    T_BALL_RECOVERY, T_INTERCEPTION, T_PASS, T_PRESSURE, T_STARTING_XI,
    T_TACTICAL_SHIFT, write_json,
)
from context import MatchContext
from stats import STAT_KEYS, play_events

ZONE_COLS, ZONE_ROWS = 6, 3     # 가로 6밴드(각 20m) x 세로 3레인 — 프론트 lib/pitch.ts 와 동일
ZONES = ZONE_COLS * ZONE_ROWS


def _bin(x: float, y: float) -> int:
    cx = min(int(x / PITCH_X * HEAT_NX), HEAT_NX - 1)
    cy = min(int(y / PITCH_Y * HEAT_NY), HEAT_NY - 1)
    return cy * HEAT_NX + cx


def _zone(x: float, y: float) -> int:
    col = min(int(x / PITCH_X * ZONE_COLS), ZONE_COLS - 1)
    lane = min(int(y / PITCH_Y * ZONE_ROWS), ZONE_ROWS - 1)
    return col * ZONE_ROWS + lane


class TeamAccumulator:
    def __init__(self) -> None:
        self.info: dict[int, dict] = {}
        self.totals: dict[int, dict] = defaultdict(lambda: {k: 0 for k in STAT_KEYS})
        self.matches: dict[int, list] = defaultdict(list)
        self.pressure: dict[int, list[int]] = defaultdict(lambda: [0] * (HEAT_NX * HEAT_NY))
        self.recovery: dict[int, list[int]] = defaultdict(lambda: [0] * (HEAT_NX * HEAT_NY))
        self.conceded_touch: dict[int, list[int]] = defaultdict(lambda: [0] * (HEAT_NX * HEAT_NY))
        self.flow: dict[int, list[int]] = defaultdict(lambda: [0] * (ZONES * ZONES))
        self.formations: dict[int, Counter] = defaultdict(Counter)
        self.line_samples: dict[int, list[float]] = defaultdict(list)

    def add_match(self, ctx: MatchContext, totals: dict[int, dict]) -> None:
        for side in (0, 1):
            tid = ctx.team_id_of(side)
            meta = ctx.meta["home_team" if side == 0 else "away_team"]
            self.info.setdefault(tid, {
                "id": tid,
                "name": ctx.home_name if side == 0 else ctx.away_name,
                "group": meta.get("home_team_group" if side == 0 else "away_team_group"),
                "manager": (meta.get("managers") or [{}])[0].get("name"),
            })
            t = totals[side]
            for k in STAT_KEYS:
                self.totals[tid][k] += t[k]
            self.matches[tid].append({
                "m": ctx.match_id,
                "side": side,
                "opp_id": ctx.team_id_of(1 - side),
                "opp": ctx.away_name if side == 0 else ctx.home_name,
                "date": ctx.meta.get("match_date"),
                "stage": (ctx.meta.get("competition_stage") or {}).get("name"),
                "gf": ctx.meta["home_score" if side == 0 else "away_score"],
                "ga": ctx.meta["away_score" if side == 0 else "home_score"],
                "poss": t["possession"], "tilt": t["field_tilt"],
                "ppda": t["ppda"], "line": t["line_height"],
                "xg": t["xg"], "shots": t["shots"], "passes": t["passes"],
            })
            if t["line_height"] is not None:
                self.line_samples[tid].append(t["line_height"])

        for e in ctx.events:
            if e.type_id in (T_STARTING_XI, T_TACTICAL_SHIFT) and e.side in (0, 1):
                f = (e.raw.get("tactics") or {}).get("formation")
                if f:
                    self.formations[ctx.team_id_of(e.side)][f] += 1

        for e in play_events(ctx):
            if e.side not in (0, 1) or e.x is None:
                continue
            tid = ctx.team_id_of(e.side)
            ax = e.x if e.side == 0 else PITCH_X - e.x
            ay = e.y if e.side == 0 else PITCH_Y - e.y
            idx = _bin(ax, ay)
            if e.type_id == T_PRESSURE:
                self.pressure[tid][idx] += 1
            elif e.type_id in (T_BALL_RECOVERY, T_INTERCEPTION):
                self.recovery[tid][idx] += 1
            elif e.type_id == T_PASS and e.ok == 1 and e.ex is not None:
                ex = e.ex if e.side == 0 else PITCH_X - e.ex
                ey = e.ey if e.side == 0 else PITCH_Y - e.ey
                self.flow[tid][_zone(ax, ay) * ZONES + _zone(ex, ey)] += 1
            # 상대 진영 침투 허용 위치(우리 수비 기준): 상대 터치를 우리 프레임으로 뒤집어 기록
            opp_tid = ctx.team_id_of(1 - e.side)
            if e.type_id in (T_PASS,) and e.ok == 1 and e.ex is not None:
                rx = PITCH_X - (e.ex if e.side == 0 else PITCH_X - e.ex)
                ry = PITCH_Y - (e.ey if e.side == 0 else PITCH_Y - e.ey)
                self.conceded_touch[opp_tid][_bin(rx, ry)] += 1

    def finalize(self) -> tuple[list[dict], dict]:
        index = []
        total_bytes = 0
        for tid, info in self.info.items():
            tot = self.totals[tid]
            logs = sorted(self.matches[tid], key=lambda r: r["date"] or "")
            lines = self.line_samples[tid]
            payload = {
                "v": SCHEMA_VERSION,
                **info,
                "matches": logs,
                "totals": {k: (round(v, 3) if isinstance(v, float) else v) for k, v in tot.items()},
                "formations": self.formations[tid].most_common(),
                "line_height": round(sum(lines) / len(lines), 1) if lines else None,
                "pressure": self.pressure[tid],
                "recovery": self.recovery[tid],
                "conceded": self.conceded_touch[tid],
                "flow": self.flow[tid],
            }
            path = write_json(f"team/{tid}.json", payload)
            total_bytes += path.stat().st_size
            index.append({
                "id": tid, "name": info["name"], "group": info["group"],
                "manager": info["manager"], "mp": len(logs),
                "gf": sum(r["gf"] for r in logs), "ga": sum(r["ga"] for r in logs),
                "xg": round(tot["xg"], 2), "shots": tot["shots"],
                "passes": tot["passes"],
                "line": round(sum(lines) / len(lines), 1) if lines else None,
            })
        index.sort(key=lambda r: r["name"])
        write_json("teams/index.json", {"v": SCHEMA_VERSION, "n": len(index), "teams": index})
        return index, {"teams": len(index), "team_bytes": total_bytes}
