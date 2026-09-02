"""스파이크 배치 — 추적 정확도를 전체 장면에서 측정한다.

정답 대조 방법:
    한 체인 안에서 같은 선수가 두 번 이상 볼을 만지면, 그 두 순간의 actor 검출은
    신원이 확정된 **앵커**다. 추적기가 첫 앵커가 붙은 트랙을 두 번째 앵커까지
    올바르게 이어붙였다면 두 신원이 일치한다. 어긋나면 그것은 증명된 오추적이다.

    즉 anchor_hits / (anchor_hits + anchor_conflicts) 가 검증 가능한 추적 정확도다.
    이 값은 사람 눈으로 "그럴듯해 보인다"와 달리 반증 가능하다.
"""
from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "build"))

from common import OUT, load_match_index                    # noqa: E402
from context import MatchContext                            # noqa: E402
from track_players import OUT_DIR, chain_frames, track      # noqa: E402


def main() -> int:
    only_goals = "--goals" in sys.argv
    index = load_match_index()
    scenes = json.loads((OUT / "scenes/index.json").read_text())["scenes"]
    if only_goals:
        scenes = [s for s in scenes if s["goal"]]
    else:
        scenes = [s for s in scenes if s["score"] >= 30][:1200]

    by_match: dict[int, list[int]] = {}
    for s in scenes:
        by_match.setdefault(s["m"], []).append(int(s["id"].split("-")[1]))

    agg = Counter()
    per_chain = []
    speeds: list[float] = []
    for n, (mid, poss_list) in enumerate(sorted(by_match.items()), 1):
        ctx = MatchContext(mid, index[mid])
        for poss in poss_list:
            frames = chain_frames(ctx, poss)
            if len(frames) < 3:
                agg["skipped_short"] += 1
                continue
            tracks, st = track(frames)
            confident = [t for t in tracks if t.player_id or len(t.times) >= 3]
            conf_det = sum(len(t.times) for t in confident)
            agg["chains"] += 1
            agg["frames"] += st["frames"]
            agg["detections"] += st["detections"]
            agg["assigned"] += st["assigned"]
            agg["anchor_first"] += st["anchor_first"]
            agg["anchor_hits"] += st["anchor_hits"]
            agg["anchor_conflicts"] += st["anchor_conflicts"]
            agg["conf_det"] += conf_det
            agg["tracks"] += len(tracks)
            speeds.extend(st["speeds"])
            per_chain.append({
                "id": f"{mid}-{poss}",
                "frames": st["frames"],
                "det_per_frame": round(st["detections"] / st["frames"], 1),
                "conf_pct": round(100 * conf_det / max(1, st["detections"]), 1),
                "hits": st["anchor_hits"], "conflicts": st["anchor_conflicts"],
            })
        print(f"  [{n:2d}/{len(by_match)}] {mid} 누적 체인 {agg['chains']}", end="\r", flush=True)

    sp = np.array(speeds) if speeds else np.array([0.0])
    checks = agg["anchor_hits"] + agg["anchor_conflicts"]
    report = {
        "mode": "goals" if only_goals else "top_scenes",
        "chains": agg["chains"],
        "frames": agg["frames"],
        "detections": agg["detections"],
        "detections_per_frame": round(agg["detections"] / max(1, agg["frames"]), 2),
        "continuity_pct": round(100 * agg["assigned"] / max(1, agg["detections"]), 1),
        "confident_detection_pct": round(100 * agg["conf_det"] / max(1, agg["detections"]), 1),
        "tracks_per_chain": round(agg["tracks"] / max(1, agg["chains"]), 1),
        "anchor_checks": checks,
        "anchor_hits": agg["anchor_hits"],
        "anchor_conflicts": agg["anchor_conflicts"],
        "tracking_accuracy_pct": round(100 * agg["anchor_hits"] / checks, 1) if checks else None,
        "speed_mps": {"median": round(float(np.median(sp)), 2),
                      "p95": round(float(np.percentile(sp, 95)), 2),
                      "max": round(float(sp.max()), 2)},
        "skipped_short_chains": agg["skipped_short"],
    }
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    name = "batch_goals.json" if only_goals else "batch_scenes.json"
    (OUT_DIR / name).write_text(json.dumps(
        {"summary": report, "chains": per_chain}, indent=2, ensure_ascii=False))

    print("\n" + "=" * 64)
    print(f"추적 정확도 배치 — {report['mode']} ({report['chains']}개 체인)")
    print("=" * 64)
    for k, v in report.items():
        print(f"  {k:26s} {v}")
    print(f"\n  → {OUT_DIR / name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
