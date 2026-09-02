"""타개책 2 — 앵커 제약 + 명단 배정, leave-one-out 평가.

실제 제품에서 우리가 쓸 수 있는 정보를 전부 쓴다:
    (a) 명단      그 순간 뛰는 11명 (Starting XI + 교체/퇴장)
    (b) 골키퍼    freeze_frame 의 keeper 플래그
    (c) 앵커      actor 검출의 신원 = 이벤트의 player.id  <- 이걸 하드 제약으로
    (d) 역할 위치 선수별 온볼 이벤트 평균 좌표
    (e) 시간 연속성

평가 프로토콜 (leave-one-out):
    앵커를 배정에 쓰면서도 정직하게 평가하려면, **평가할 프레임의 앵커만 가리고**
    나머지 앵커로 배정한 뒤 가린 자리를 맞히는지 본다. 실제 사용 조건과 같은 정보량이면서
    정답 누설이 없다.

    이 지표의 뜻은 명확하다: **화면의 점에 이름을 붙였을 때 그게 맞을 확률.**
    무작위 기대값 9.1%.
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

from common import OUT, T_STARTING_XI, load_match_index      # noqa: E402
from context import MatchContext                              # noqa: E402
import track_players as tp                                    # noqa: E402
from roster_assign import (                                   # noqa: E402
    LAMBDA_PRIOR, MAX_LINK_DIST, MAX_LINK_GAP, PRIOR_GATE,
    on_pitch_timeline, role_priors,
)

BIG = 1e6


def assign(ctx, frames, priors, on_pitch, keepers, anchors_by_frame,
           *, use_prior=True, use_prev=True):
    """anchors_by_frame[k] = {det_index: player_id} 하드 제약."""
    last_pos: dict[int, tuple[float, float]] = {}
    last_t: dict[int, float] = {}
    prev_pos: dict[int, tuple[float, float]] = {}
    out = []

    for k, (t, dets, ev, _a) in enumerate(frames):
        abs_t = ev.t
        pin = anchors_by_frame.get(k, {})
        assigned: dict[int, int] = {}

        for side in (0, 1):
            roster = sorted(on_pitch(abs_t, side))
            idxs = [i for i, d in enumerate(dets) if d["home"] == (side == 0)]
            if not roster or not idxs:
                continue
            keeper_pid = keepers.get(side)
            keeper_dets = {i for i in idxs if dets[i]["keeper"]}
            pins = {j: p for j, p in pin.items() if j in idxs}

            cost = np.full((len(roster), len(idxs)), BIG)
            for a, pid in enumerate(roster):
                pinned_det = next((j for j, p in pins.items() if p == pid), None)
                for b, j in enumerate(idxs):
                    # 하드 제약 1: 앵커
                    if j in pins:
                        cost[a, b] = 0.0 if pins[j] == pid else BIG
                        continue
                    if pinned_det is not None:
                        cost[a, b] = BIG
                        continue
                    # 하드 제약 2: 골키퍼 플래그
                    if keeper_dets:
                        if pid == keeper_pid:
                            cost[a, b] = 0.0 if j in keeper_dets else BIG
                            continue
                        if j in keeper_dets:
                            cost[a, b] = BIG
                            continue

                    dx, dy = dets[j]["x"], dets[j]["y"]
                    lp, pr = last_pos.get(pid), priors.get(pid)
                    fresh = use_prev and lp is not None and abs_t - last_t.get(pid, -1e9) <= MAX_LINK_GAP
                    c = 0.0
                    if fresh:
                        px, py = lp
                        pp = prev_pos.get(pid)
                        if pp is not None:
                            px += (lp[0] - pp[0]) * 0.5
                            py += (lp[1] - pp[1]) * 0.5
                        d = math.hypot(dx - px, dy - py)
                        if d > MAX_LINK_DIST:
                            continue
                        c += d
                        if use_prior and pr:
                            c += LAMBDA_PRIOR * math.hypot(dx - pr[0], dy - pr[1])
                    else:
                        if not (use_prior and pr):
                            continue
                        d = math.hypot(dx - pr[0], dy - pr[1])
                        if d > PRIOR_GATE:
                            continue
                        c += d
                    cost[a, b] = c

            rows, cols = linear_sum_assignment(cost)
            for a, b in zip(rows, cols):
                if cost[a, b] >= BIG:
                    continue
                pid, j = roster[a], idxs[b]
                assigned[j] = pid
                if pid in last_pos:
                    prev_pos[pid] = last_pos[pid]
                last_pos[pid] = (dets[j]["x"], dets[j]["y"])
                last_t[pid] = abs_t
        out.append(assigned)
    return out


def chain_anchors(frames):
    """프레임별 {det_index: player_id} — actor 검출의 확정 신원."""
    out: dict[int, dict[int, int]] = {}
    for k, (t, dets, ev, anchors) in enumerate(frames):
        pid = anchors[0].player_id if anchors else ev.player_id
        if not pid:
            continue
        for i, d in enumerate(dets):
            if d["actor"]:
                out.setdefault(k, {})[i] = pid
                break
    return out


def main() -> int:
    index = load_match_index()
    scenes = [s for s in json.loads((OUT / "scenes/index.json").read_text())["scenes"] if s["goal"]]
    by_match: dict[int, list[int]] = {}
    for s in scenes:
        by_match.setdefault(s["m"], []).append(int(s["id"].split("-")[1]))

    variants = {
        "앵커만 (역할·연속성 없음)": dict(use_prior=False, use_prev=False),
        "앵커 + 시간 연속성": dict(use_prior=False, use_prev=True),
        "앵커 + 역할 위치": dict(use_prior=True, use_prev=False),
        "앵커 + 역할 + 연속성 (제안)": dict(use_prior=True, use_prev=True),
    }
    agg = {k: Counter() for k in variants}
    dist_err: dict[str, list] = defaultdict(list)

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
            anchors = chain_anchors(frames)
            for hold, pins in anchors.items():
                held = {k: v for k, v in anchors.items() if k != hold}   # 평가 프레임만 가림
                for name, kw in variants.items():
                    asg = assign(ctx, frames, priors, on_pitch, keepers, held, **kw)
                    got = asg[hold]
                    c = agg[name]
                    for j, truth in pins.items():
                        c["tests"] += 1
                        g = got.get(j)
                        if g == truth:
                            c["hit"] += 1
                        elif g is None:
                            c["unassigned"] += 1
                        else:
                            c["wrong"] += 1
        print(f"  [{n:2d}/{len(by_match)}] {mid}", end="\r", flush=True)

    print("\n" + "=" * 74)
    print("앵커 제약 + 명단 배정 — leave-one-out (골 장면 149개)")
    print("  '화면의 점에 이름을 붙였을 때 맞을 확률'")
    print("=" * 74)
    print(f"{'방식':34s} {'정확도':>8} {'표본':>7} {'오배정':>8} {'미배정':>8}")
    print("-" * 74)
    for name, c in agg.items():
        acc = 100 * c["hit"] / c["tests"] if c["tests"] else 0
        print(f"{name:34s} {acc:7.1f}% {c['tests']:7d} {c['wrong']:8d} {c['unassigned']:8d}")
    print(f"\n  무작위 기대값 9.1%")
    (tp.OUT_DIR / "anchored.json").write_text(json.dumps(
        {k: dict(v) for k, v in agg.items()}, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
