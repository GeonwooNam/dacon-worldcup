"""타개책 검증 — '익명 추적' 대신 '명단 대조 배정'.

기존 접근(track_players.py)의 문제:
    프레임 사이의 익명 점들을 이어붙이는 multi-object tracking 으로 풀었다.
    그 결과 체인 하나에서 트랙을 74개나 만든다. 실제로 피치 위에 있는 사람은 22명인데.

이 스크립트의 접근:
    우리는 **누가 뛰고 있는지 정확히 안다** (Starting XI + 교체/퇴장 이벤트).
    그리고 **각자 어디쯤 있어야 하는지도 안다** (자기 이벤트 위치의 평균 = 역할 위치).
    그러면 문제는 "점들을 잇기"가 아니라 **"명단 11명을 검출 N개에 배정하기"** 가 된다.
    정체 수가 11개로 고정되므로 오배정끼리 경쟁해야 하고, 역할 사전이 후보를 좁힌다.

평가 (반증 가능, 앵커를 배정에 쓰지 않음):
    모든 actor 검출은 신원이 확정된 정답이다. 배정기가 그 검출에 누구를 배정했는지
    정답과 대조한다. 프레임마다 정답이 하나씩 생기므로 표본이 기존보다 훨씬 크다.
    무작위 기대값은 1/11 = 9.1%.
"""
from __future__ import annotations

import json
import math
import sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
from scipy.optimize import linear_sum_assignment

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "build"))

from common import (                                          # noqa: E402
    OUT, PITCH_X, PITCH_Y, T_BAD_BEHAVIOUR, T_STARTING_XI,
    T_SUBSTITUTION, load_match_index,
)
from context import MatchContext                              # noqa: E402
from stats import SHOOTOUT_PERIOD                             # noqa: E402
import track_players as tp                                    # noqa: E402

MAX_LINK_DIST = 11.0      # m — 직전 관측에서 이을 수 있는 최대 거리
MAX_LINK_GAP = 2.5        # s — 이보다 오래 끊기면 직전 위치 대신 역할 위치를 기준으로
PRIOR_GATE = 32.0         # m — 역할 위치에서 이만큼 벗어난 검출은 후보에서 제외
LAMBDA_PRIOR = 0.35       # 항상 더해지는 역할 위치 페널티 가중
PRIOR_WINDOW = 900        # s — 역할 위치를 계산할 시간창 (±15분)
PRIOR_MIN_N = 6           # 표본이 이보다 적으면 경기 전체로 확장
RED_CARDS = {"Red Card", "Second Yellow"}

ON_BALL = (30, 43, 16, 42, 14, 9)      # Pass, Carry, Shot, Ball Receipt, Dribble, Clearance


def on_pitch_timeline(ctx: MatchContext):
    """(시각, side) -> 그 순간 뛰고 있는 선수 집합. 교체·퇴장 반영."""
    events = []
    xi: dict[int, set[int]] = {0: set(), 1: set()}
    for e in ctx.events:
        if e.period >= SHOOTOUT_PERIOD:
            continue
        if e.type_id == T_STARTING_XI and e.side in (0, 1):
            xi[e.side] = {int(p["player"]["id"]) for p in (e.raw.get("tactics") or {}).get("lineup", [])}
        elif e.type_id == T_SUBSTITUTION and e.side in (0, 1):
            rep = (e.raw.get("substitution") or {}).get("replacement")
            if rep:
                events.append((e.t, e.side, e.player_id, int(rep["id"])))
        elif e.type_id == T_BAD_BEHAVIOUR and e.side in (0, 1):
            card = ((e.raw.get("bad_behaviour") or {}).get("card") or {}).get("name")
            if card in RED_CARDS and e.player_id:
                events.append((e.t, e.side, e.player_id, None))
    events.sort()

    def at(t: int, side: int) -> set[int]:
        cur = set(xi[side])
        for et, es, off, on in events:
            if et > t or es != side:
                continue
            cur.discard(off)
            if on:
                cur.add(on)
        return cur

    return at


def role_priors(ctx: MatchContext, center_t: int, exclude_poss: int) -> dict[int, tuple[float, float, int]]:
    """선수별 '역할 위치' — 매치 프레임에서의 온볼 이벤트 평균 좌표.

    평가 대상 체인은 제외한다(정답 누설 방지). 시간창 표본이 부족하면 경기 전체로 넓힌다.
    """
    win: dict[int, list] = defaultdict(list)
    allm: dict[int, list] = defaultdict(list)
    for e in ctx.events:
        if (e.period >= SHOOTOUT_PERIOD or not e.player_id or e.x is None
                or e.type_id not in ON_BALL or e.poss == exclude_poss):
            continue
        allm[e.player_id].append((e.x, e.y))
        if abs(e.t - center_t) <= PRIOR_WINDOW:
            win[e.player_id].append((e.x, e.y))

    out: dict[int, tuple[float, float, int]] = {}
    for pid in allm:
        pts = win[pid] if len(win[pid]) >= PRIOR_MIN_N else allm[pid]
        if not pts:
            continue
        out[pid] = (sum(p[0] for p in pts) / len(pts),
                    sum(p[1] for p in pts) / len(pts), len(pts))
    return out


def assign_chain(ctx, frames, priors, on_pitch, keepers, *,
                 use_prev=True, use_prior=True):
    """프레임마다 명단 -> 검출 배정. 반환: [{det_index: player_id}, ...]"""
    last_pos: dict[int, tuple[float, float]] = {}
    last_t: dict[int, float] = {}
    prev_pos: dict[int, tuple[float, float]] = {}
    out = []

    for t, dets, ev, _anchors in frames:
        abs_t = ev.t
        assigned: dict[int, int] = {}
        for side in (0, 1):
            roster = [p for p in on_pitch(abs_t, side) if p in priors or p in keepers.values()]
            idxs = [i for i, d in enumerate(dets) if d["home"] == (side == 0)]
            if not roster or not idxs:
                continue

            keeper_pid = keepers.get(side)
            keeper_dets = [i for i in idxs if dets[i]["keeper"]]

            cost = np.full((len(roster), len(idxs)), 1e6)
            for a, pid in enumerate(roster):
                # 골키퍼는 플래그로 확정 (정답 앵커가 아니라 데이터에 이미 있는 정보)
                if keeper_dets:
                    if pid == keeper_pid:
                        for b, j in enumerate(idxs):
                            cost[a, b] = 0.0 if j in keeper_dets else 1e6
                        continue
                    for b, j in enumerate(idxs):
                        if j in keeper_dets:
                            cost[a, b] = 1e6

                pr = priors.get(pid)
                lp = last_pos.get(pid)
                fresh = use_prev and lp is not None and abs_t - last_t.get(pid, -1e9) <= MAX_LINK_GAP
                for b, j in enumerate(idxs):
                    if cost[a, b] == 1e6 and keeper_dets and (j in keeper_dets or pid == keeper_pid):
                        continue
                    dx, dy = dets[j]["x"], dets[j]["y"]
                    c = 0.0
                    if fresh:
                        # 등속 예측
                        px, py = lp
                        pp = prev_pos.get(pid)
                        if pp is not None:
                            px += (lp[0] - pp[0]) * 0.5
                            py += (lp[1] - pp[1]) * 0.5
                        d = math.hypot(dx - px, dy - py)
                        if d > MAX_LINK_DIST:
                            continue                      # INF 유지
                        c += d
                    elif not use_prior:
                        c += 0.0                          # 기준 없음 → 거리 정보 없음
                    if use_prior and pr:
                        dp = math.hypot(dx - pr[0], dy - pr[1])
                        if not fresh and dp > PRIOR_GATE:
                            continue
                        c += (LAMBDA_PRIOR if fresh else 1.0) * dp
                    elif not fresh and not use_prior:
                        c += 0.0
                    cost[a, b] = c

            rows, cols = linear_sum_assignment(cost)
            for a, b in zip(rows, cols):
                if cost[a, b] >= 1e6:
                    continue
                pid, j = roster[a], idxs[b]
                assigned[j] = pid
                if pid in last_pos:
                    prev_pos[pid] = last_pos[pid]
                last_pos[pid] = (dets[j]["x"], dets[j]["y"])
                last_t[pid] = abs_t
        out.append(assigned)
    return out


def evaluate(ctx, frames, assignments) -> Counter:
    """actor 검출 = 정답. 배정 결과와 대조."""
    c = Counter()
    for (t, dets, ev, anchors), asg in zip(frames, assignments):
        truth = (anchors[0].player_id if anchors else ev.player_id)
        if not truth:
            continue
        for i, d in enumerate(dets):
            if not d["actor"]:
                continue
            c["tests"] += 1
            got = asg.get(i)
            if got == truth:
                c["hit"] += 1
            elif got is None:
                c["unassigned"] += 1
            else:
                c["wrong"] += 1
        c["frames"] += 1
    return c


def main() -> int:
    index = load_match_index()
    scenes = [s for s in json.loads((OUT / "scenes/index.json").read_text())["scenes"] if s["goal"]]
    by_match: dict[int, list[int]] = {}
    for s in scenes:
        by_match.setdefault(s["m"], []).append(int(s["id"].split("-")[1]))

    variants = {
        "역할 위치만 (시간 연속성 없음)": dict(use_prev=False, use_prior=True),
        "시간 연속성만 (역할 위치 없음)": dict(use_prev=True, use_prior=False),
        "둘 다 (제안)": dict(use_prev=True, use_prior=True),
    }
    agg = {k: Counter() for k in variants}

    for n, (mid, poss_list) in enumerate(sorted(by_match.items()), 1):
        ctx = MatchContext(mid, index[mid])
        on_pitch = on_pitch_timeline(ctx)
        keepers: dict[int, int] = {}
        for e in ctx.events:
            if e.type_id == T_STARTING_XI and e.side in (0, 1):
                for p in (e.raw.get("tactics") or {}).get("lineup", []):
                    if int(p["position"]["id"]) == 1:
                        keepers[e.side] = int(p["player"]["id"])
        for poss in poss_list:
            frames = tp.chain_frames(ctx, poss)
            if len(frames) < 3:
                continue
            priors = role_priors(ctx, frames[0][2].t, poss)
            for name, kw in variants.items():
                asg = assign_chain(ctx, frames, priors, on_pitch, keepers, **kw)
                agg[name].update(evaluate(ctx, frames, asg))
        print(f"  [{n:2d}/{len(by_match)}] {mid}", end="\r", flush=True)

    print("\n" + "=" * 72)
    print("명단 대조 배정 — actor 검출 정답 대조 (골 장면 149개)")
    print("=" * 72)
    print(f"{'방식':32s} {'정확도':>8} {'정답수':>8} {'오배정':>8} {'미배정':>8}")
    print("-" * 72)
    for name, c in agg.items():
        acc = 100 * c["hit"] / c["tests"] if c["tests"] else 0
        print(f"{name:32s} {acc:7.1f}% {c['tests']:8d} {c['wrong']:8d} {c['unassigned']:8d}")
    print(f"\n  참고: 무작위 배정 기대값 9.1% (11명 중 1명)")
    print(f"        기존 익명 추적 방식 91.2% (앵커 대조 697건, 표본이 훨씬 작음)")
    (tp.OUT_DIR / "roster.json").write_text(json.dumps(
        {k: dict(v) for k, v in agg.items()}, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
