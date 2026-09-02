"""스파이크 파라미터 스윕 — 게이팅 상수가 추적 정확도에 미치는 영향.

정확도는 track_batch.py 와 같은 앵커 대조(반증 가능한 정답)로 측정한다.
앵커를 추적에 '이용'하지는 않는다 — 그러면 지표가 자기충족이 되어 무의미해진다.
따라서 여기 수치는 **보조 정보 없는 순수 매칭 성능의 하한**이다.
"""
from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "build"))

from common import OUT, load_match_index      # noqa: E402
from context import MatchContext              # noqa: E402
import track_players as tp                    # noqa: E402

CONFIGS = [
    # (MAX_LINK_DIST, MAX_LINK_GAP, GATE_SLACK, COAST_FRAMES)
    (999.0, 999.0, 1.5, 3),     # 게이팅 없음 (첫 시도)
    (20.0, 3.5, 1.5, 2),
    (14.0, 2.5, 1.5, 2),        # 현재값
    (11.0, 2.5, 1.0, 2),
    (9.0, 2.0, 1.0, 2),
    (7.0, 1.8, 0.8, 1),
    (5.0, 1.5, 0.8, 1),
]


def run(chains, cfg) -> dict:
    tp.MAX_LINK_DIST, tp.MAX_LINK_GAP, tp.GATE_SLACK, tp.COAST_FRAMES = cfg
    agg = Counter()
    for frames in chains:
        tracks, st = tp.track(frames)
        conf = sum(len(t.times) for t in tracks if t.player_id or len(t.times) >= 3)
        agg["det"] += st["detections"]
        agg["assigned"] += st["assigned"]
        agg["conf"] += conf
        agg["hits"] += st["anchor_hits"]
        agg["conf_err"] += st["anchor_conflicts"]
        agg["tracks"] += len(tracks)
    checks = agg["hits"] + agg["conf_err"]
    return {
        "max_link_dist": cfg[0], "max_link_gap": cfg[1],
        "gate_slack": cfg[2], "coast": cfg[3],
        "anchor_checks": checks,
        "accuracy_pct": round(100 * agg["hits"] / checks, 1) if checks else None,
        "continuity_pct": round(100 * agg["assigned"] / agg["det"], 1),
        "confident_pct": round(100 * agg["conf"] / agg["det"], 1),
        "tracks": agg["tracks"],
    }


def main() -> int:
    index = load_match_index()
    scenes = [s for s in json.loads((OUT / "scenes/index.json").read_text())["scenes"] if s["goal"]]
    by_match: dict[int, list[int]] = {}
    for s in scenes:
        by_match.setdefault(s["m"], []).append(int(s["id"].split("-")[1]))

    print("체인 로딩 중...", flush=True)
    chains = []
    for mid, poss_list in sorted(by_match.items()):
        ctx = MatchContext(mid, index[mid])
        for poss in poss_list:
            fr = tp.chain_frames(ctx, poss)
            if len(fr) >= 3:
                chains.append(fr)
    print(f"체인 {len(chains)}개\n")

    rows = []
    print(f"{'link_d':>7} {'link_gap':>9} {'slack':>6} {'coast':>6} | "
          f"{'정확도':>7} {'대조수':>7} {'연속성':>7} {'신뢰검출':>8} {'트랙수':>7}")
    print("-" * 78)
    for cfg in CONFIGS:
        r = run(chains, cfg)
        rows.append(r)
        print(f"{r['max_link_dist']:7.1f} {r['max_link_gap']:9.1f} {r['gate_slack']:6.1f} "
              f"{r['coast']:6d} | {r['accuracy_pct']:6.1f}% {r['anchor_checks']:7d} "
              f"{r['continuity_pct']:6.1f}% {r['confident_pct']:7.1f}% {r['tracks']:7d}")

    (tp.OUT_DIR / "sweep.json").write_text(json.dumps(rows, indent=2, ensure_ascii=False))
    best = max(rows, key=lambda r: (r["accuracy_pct"] or 0))
    print(f"\n최고 정확도: {best['accuracy_pct']}% "
          f"(link_dist {best['max_link_dist']}, gap {best['max_link_gap']}, slack {best['gate_slack']})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
