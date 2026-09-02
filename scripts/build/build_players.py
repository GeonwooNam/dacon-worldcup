"""선수 페이지 데이터 — 경기별로 누적한 뒤 마지막에 한 번에 쓴다 (계획서 V14~V21).

좌표는 모두 '해당 선수의 팀이 좌→우로 공격하는' 프레임으로 통일한다.
그래야 681명의 히트맵을 서로 비교할 수 있다.
"""
from __future__ import annotations

from collections import Counter, defaultdict
from typing import Any

from common import (
    PITCH_X, PITCH_Y, SCHEMA_VERSION,
    T_BALL_RECEIPT, T_CARRY, T_PASS, T_SHOT, write_json,
)
from context import MatchContext
from stats import STAT_KEYS, play_events

TRANSITION_SEC = 5

# 국면 비트 — bit0: 우리 팀 점유 중, bit1: 점유 전환 5초 이내
PHASE_IN_POSS = 1
PHASE_TRANSITION = 2
SONAR_DIRS = 12
SONAR_DIST = (15.0, 30.0)
MAX_CARRIES = 400
MAX_RECEPTIONS = 500

# 백분위·유사도 계산에 넣을 최소 출전 시간. 90분 미만은 per90 이 요동친다.
MIN_MINUTES = 180

# 포지션군 — 백분위는 같은 군 안에서만 매긴다. 센터백과 윙어를 같은 자로 재면 의미가 없다.
POS_GROUPS = {
    "GK": {1},
    "DF": {2, 3, 4, 5, 6, 7, 8},
    "MF": {9, 10, 11, 12, 13, 15, 16},
    "AM": {17, 18, 19, 20, 21},
    "FW": {22, 23, 24},
}
GROUP_LABEL = {"GK": "골키퍼", "DF": "수비수", "MF": "미드필더", "AM": "2선", "FW": "공격수"}

# 역할 지문 — 레이더 축. 360 이 있어야만 나오는 '라인 사이 수신'을 포함한다.
RADAR_KEYS = [
    ("passes", "패스량"),
    ("prog_passes", "전진 패스"),
    ("receptions_bl", "라인 사이 수신"),
    ("prog_carries", "전진 캐리"),
    ("key_passes", "키패스"),
    ("np_xg", "슈팅 위협"),
    ("pressures", "압박"),
    ("recoveries", "볼 회수"),
]

# 유사도 벡터 — 레이더보다 넓게 잡아 역할을 더 촘촘히 구분한다.
SIM_KEYS = [k for k, _ in RADAR_KEYS] + [
    "touches", "carries", "shots", "receptions", "duels", "interceptions",
]


OUTFIELD_N = {"n": 0}


def _group_of(pos_id: int | None) -> str:
    for g, ids in POS_GROUPS.items():
        if pos_id in ids:
            return g
    return "MF"


class PlayerAccumulator:
    def __init__(self) -> None:
        self.info: dict[int, dict] = {}
        self.totals: dict[int, dict] = defaultdict(lambda: {k: 0 for k in STAT_KEYS} | {"minutes": 0.0})
        self.matches: dict[int, list] = defaultdict(list)
        # 격자 대신 터치 원본을 보관한다. 경기·국면·시간대 어느 조합으로도 필터할 수 있고,
        # 실제로는 미리 만든 격자(384 x 4 + 384 x 6)보다 작다.
        self.touches: dict[int, list] = defaultdict(list)
        self.sonar: dict[int, dict[tuple[int, int], list[int]]] = defaultdict(lambda: defaultdict(lambda: [0, 0]))
        self.carries: dict[int, list] = defaultdict(list)
        self.receptions: dict[int, list] = defaultdict(list)
        self.positions: dict[int, Counter] = defaultdict(Counter)

    def add_match(self, ctx: MatchContext, rows: dict[int, dict]) -> None:
        events = play_events(ctx)
        poss_start: dict[int, int] = {}
        for e in events:
            if e.poss and e.poss not in poss_start:
                poss_start[e.poss] = e.t

        for pid, r in rows.items():
            p = ctx.players.get(pid)
            if not p or p["side"] not in (0, 1):
                continue
            self.info.setdefault(pid, {
                "id": pid, "name": p["name"], "nick": p["nick"],
                "team_id": p["team_id"],
                "team": ctx.home_name if p["side"] == 0 else ctx.away_name,
                "country": p["country"], "num": p["jersey"],
            })
            tot = self.totals[pid]
            for k in STAT_KEYS:
                tot[k] += r[k]
            tot["minutes"] += r["minutes"]
            self.matches[pid].append({
                "m": ctx.match_id,
                "opp": ctx.away_name if p["side"] == 0 else ctx.home_name,
                "opp_id": ctx.away_id if p["side"] == 0 else ctx.home_id,
                "side": p["side"],
                "date": ctx.meta.get("match_date"),
                "stage": (ctx.meta.get("competition_stage") or {}).get("name"),
                "st": {k: r[k] for k in STAT_KEYS} | {"minutes": r["minutes"]},
            })

        for e in events:
            pid = e.player_id
            if not pid or pid not in self.info or e.x is None:
                continue
            side = ctx.side(e.team_id)
            if side not in (0, 1):
                continue
            # 팀이 좌→우 공격하는 프레임으로 통일
            ax = e.x if side == 0 else PITCH_X - e.x
            ay = e.y if side == 0 else PITCH_Y - e.y

            if e.position_id:
                self.positions[pid][e.position_id] += 1

            if e.type_id in (T_PASS, T_CARRY, T_SHOT, T_BALL_RECEIPT):
                phase = PHASE_IN_POSS if e.poss_team_id == e.team_id else 0
                if e.poss and e.t - poss_start.get(e.poss, e.t) <= TRANSITION_SEC:
                    phase |= PHASE_TRANSITION
                self.touches[pid].append(
                    [round(ax, 1), round(ay, 1), phase, ctx.match_id, e.t // 60])

            if e.type_id == T_PASS:
                p_raw = e.raw.get("pass") or {}
                length = float(p_raw.get("length") or 0.0)
                angle = float(p_raw.get("angle") or 0.0)
                d = 0 if length < SONAR_DIST[0] else (1 if length < SONAR_DIST[1] else 2)
                sector = int(((angle + 3.14159265) / (2 * 3.14159265)) * SONAR_DIRS) % SONAR_DIRS
                cell = self.sonar[pid][(sector, d)]
                cell[0] += 1
                cell[1] += 1 if e.ok == 1 else 0

            elif e.type_id == T_CARRY and e.ex is not None:
                ex = e.ex if side == 0 else PITCH_X - e.ex
                ey = e.ey if side == 0 else PITCH_Y - e.ey
                dist = ((ex - ax) ** 2 + (ey - ay) ** 2) ** 0.5
                if dist >= 3.0:
                    self.carries[pid].append([round(ax, 1), round(ay, 1),
                                              round(ex, 1), round(ey, 1), round(dist, 1),
                                              ctx.match_id])

            elif e.type_id == T_BALL_RECEIPT and e.outcome_id == 0:
                opp3 = (e.ff or {}).get("opp_3m", -1)
                bl = 1 if (e.ff or {}).get("between_lines") else 0
                # e.i 를 함께 싣는다 — 클릭했을 때 그 순간 360 프레임을 찾아가기 위한 열쇠다.
                self.receptions[pid].append(
                    [round(ax, 1), round(ay, 1), opp3, bl, ctx.match_id, e.i, e.t // 60])

    def finalize(self) -> tuple[list[dict], dict]:
        rows = self._assemble()
        self._add_percentiles_and_similar(rows)

        index = []
        total_bytes = 0
        for pid, payload in rows.items():
            path = write_json(f"player/{pid}.json", payload)
            total_bytes += path.stat().st_size
            tot = payload["totals"]
            index.append({
                "id": pid, "name": payload["name"], "nick": payload["nick"],
                "team_id": payload["team_id"], "team": payload["team"],
                "country": payload["country"], "num": payload["num"],
                "pos": payload["pos"][0][0] if payload["pos"] else None,
                "grp": payload["group"],
                "min": round(tot["minutes"], 1),
                "mp": len(payload["matches"]),
                "g": tot["goals"], "a": tot["assists"],
                "xg": round(tot["xg"], 3), "sh": tot["shots"],
                "pa": tot["passes"], "tc": tot["touches"],
                "rbl": tot["receptions_bl"],
                "prg": tot["prog_passes"] + tot["prog_carries"],
                "ov": payload.get("overall"),
            })
        index.sort(key=lambda r: (-r["min"], r["name"]))
        # 포지션군별 백분위 모집단 크기. 프런트에서 players 배열을 세지 않아도 되게
        # 미리 넣어 둔다 — 선수 페이지가 명단 전체를 들고 있을 이유가 없다.
        group_n = {g: 0 for g in GROUP_LABEL}
        for r in index:
            if r["min"] >= MIN_MINUTES:
                group_n[r["grp"]] += 1
        write_json("players/index.json", {
            "v": SCHEMA_VERSION, "n": len(index),
            "groups": GROUP_LABEL,
            "group_n": group_n,
            "radar": [{"key": k, "label": lab} for k, lab in RADAR_KEYS],
            "min_minutes": MIN_MINUTES,
            "outfield_n": OUTFIELD_N["n"],
            "players": index,
        })
        return index, {"players": len(index), "player_bytes": total_bytes}

    # ------------------------------------------------------------ 내부

    def _assemble(self) -> dict[int, dict]:
        out: dict[int, dict] = {}
        for pid, info in self.info.items():
            tot = self.totals[pid]
            mins = tot["minutes"] or 1
            per90 = {k: round(tot[k] * 90 / mins, 2) for k in
                     ("touches", "passes", "prog_passes", "carries", "prog_carries",
                      "shots", "xg", "np_xg", "key_passes", "receptions", "receptions_bl",
                      "receptions_press", "pressures", "duels", "interceptions", "recoveries")}
            matches = sorted(self.matches[pid], key=lambda r: r["date"] or "")
            mi = {m["m"]: i for i, m in enumerate(matches)}   # match_id -> matches[] 인덱스
            carries = sorted(self.carries[pid], key=lambda c: -c[4])[:MAX_CARRIES]
            carries = [[c[0], c[1], c[2], c[3], c[4], mi.get(c[5], 0)] for c in carries]
            receptions = [[r[0], r[1], r[2], r[3], mi.get(r[4], 0), r[5], r[6]]
                          for r in self.receptions[pid][:MAX_RECEPTIONS]]
            touches = [[t[0], t[1], t[2], mi.get(t[3], 0), t[4]] for t in self.touches[pid]]
            sonar = [{"dir": k[0], "d": k[1], "n": v[0], "ok": v[1]}
                     for k, v in sorted(self.sonar[pid].items())]
            pos = self.positions[pid].most_common(3)
            out[pid] = {
                "v": SCHEMA_VERSION,
                **info,
                "pos": pos,
                "group": _group_of(pos[0][0] if pos else None),
                "matches": matches,
                "totals": {k: (round(v, 3) if isinstance(v, float) else v) for k, v in tot.items()},
                "per90": per90,
                "touches": touches,
                "sonar": sonar,
                "carries": carries,
                "receptions": receptions,
            }
        return out

    def _add_percentiles_and_similar(self, rows: dict[int, dict]) -> None:
        """포지션군 내 백분위와 유사 선수 5명.

        681명 전체를 봐야 나오는 값이라 클라이언트에서 계산할 수 없다.
        표본은 출전 MIN_MINUTES 분 이상으로 제한한다 — 20분 뛴 선수의 per90 은
        분모가 작아 극단값이 되고, 그 값이 백분위 전체를 왜곡한다.
        """
        by_group: dict[str, list[int]] = defaultdict(list)
        for pid, p in rows.items():
            if p["totals"]["minutes"] >= MIN_MINUTES:
                by_group[p["group"]].append(pid)

        # 필드플레이어 전체 기준 백분위 — 포지션이 다른 두 선수를 비교할 때 쓴다.
        # 포지션군 백분위끼리 겹치면 기준 집단이 서로 달라 비교가 성립하지 않는다.
        outfield = [q for g, ids in by_group.items() if g != "GK" for q in ids]
        for key, _label in RADAR_KEYS:
            vals = sorted(rows[q]["per90"][key] for q in outfield)
            n = len(vals) or 1
            for q in outfield:
                v = rows[q]["per90"][key]
                below = sum(1 for x in vals if x < v)
                same = sum(1 for x in vals if x == v)
                rows[q].setdefault("pct_all", {})[key] = round(100 * (below + same / 2) / n, 1)
        for q in by_group.get("GK", []):
            rows[q]["pct_all"] = None
        OUTFIELD_N["n"] = len(outfield)

        for group, pids in by_group.items():
            # 1) 백분위 (레이더 축)
            for key, _label in RADAR_KEYS:
                vals = sorted(rows[q]["per90"][key] for q in pids)
                n = len(vals)
                for q in pids:
                    v = rows[q]["per90"][key]
                    below = sum(1 for x in vals if x < v)
                    same = sum(1 for x in vals if x == v)
                    rows[q].setdefault("pct", {})[key] = round(
                        100 * (below + same / 2) / n, 1)

            # 1-b) 관여 지수 — 레이더 8축 백분위의 평균.
            #      '평점'이 아니다. 얼마나 잘했는지가 아니라 얼마나 많은 국면에
            #      관여했는지를 요약한 값이고, 골 같은 결과는 들어 있지 않다.
            for q in pids:
                pv = rows[q]["pct"]
                rows[q]["overall"] = round(sum(pv[k] for k, _ in RADAR_KEYS) / len(RADAR_KEYS), 1)

            # 2) 유사도 — 표준화 후 코사인
            stats = {}
            for key in SIM_KEYS:
                vals = [rows[q]["per90"][key] for q in pids]
                mu = sum(vals) / len(vals)
                var = sum((v - mu) ** 2 for v in vals) / len(vals)
                stats[key] = (mu, var ** 0.5 or 1.0)
            vecs = {q: [(rows[q]["per90"][k] - stats[k][0]) / stats[k][1] for k in SIM_KEYS]
                    for q in pids}
            for q in pids:
                a = vecs[q]
                na = sum(x * x for x in a) ** 0.5 or 1.0
                scored = []
                for r in pids:
                    if r == q:
                        continue
                    b = vecs[r]
                    nb = sum(x * x for x in b) ** 0.5 or 1.0
                    dot = sum(x * y for x, y in zip(a, b))
                    scored.append((dot / (na * nb), r))
                scored.sort(reverse=True)
                rows[q]["similar"] = [
                    {"id": r, "name": rows[r]["nick"] or rows[r]["name"],
                     "team": rows[r]["team"], "score": round(sc, 3)}
                    for sc, r in scored[:5]
                ]

        # 표본 미달 선수는 명시적으로 비워 둔다 (없는 값과 0을 구분)
        for p in rows.values():
            p.setdefault("pct", None)
            p.setdefault("pct_all", None)
            p.setdefault("overall", None)
            p.setdefault("similar", None)
            p["ranked"] = p["totals"]["minutes"] >= MIN_MINUTES
