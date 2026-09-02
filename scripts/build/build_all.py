"""전처리 오케스트레이터.

경기별 원본을 한 번만 읽고(MatchContext) 모든 빌더에 넘긴 뒤,
마지막에 전역 인덱스(matches / players / teams / scenes / enums)를 쓴다.

사용:
    python scripts/build/build_all.py            # 64경기 전체
    python scripts/build/build_all.py 3869685    # 특정 경기만
    python scripts/build/build_all.py --limit 3  # 앞 3경기만 (개발용)
"""
from __future__ import annotations

import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import build_360
import build_events
import build_players
import build_scenes
import build_summary
import build_teams
import build_timeline
from common import OUT, SCHEMA_VERSION, load_match_index, write_json
from context import MatchContext
from stats import player_rows, team_totals


def collect_enums(ctx: MatchContext, acc: dict[str, dict[int, str]]) -> None:
    for e in ctx.events:
        acc["type"][e.type_id] = e.type_name
        pp = e.raw.get("play_pattern")
        if pp:
            acc["pattern"][int(pp["id"])] = pp["name"]
        pos = e.raw.get("position")
        if pos:
            acc["position"][int(pos["id"])] = pos["name"]
        for key in ("pass", "shot", "duel", "dribble", "ball_receipt",
                    "interception", "goalkeeper", "50_50", "substitution"):
            node = e.raw.get(key)
            if isinstance(node, dict):
                oc = node.get("outcome")
                if oc:
                    acc["outcome"][int(oc["id"])] = oc["name"]


def fmt(n: int) -> str:
    if n < 1024:
        return f"{n}B"
    if n < 1024 ** 2:
        return f"{n/1024:.0f}KB"
    return f"{n/1024**2:.1f}MB"


def main(argv: list[str]) -> int:
    index = load_match_index()
    ids = sorted(index)
    limit = None
    explicit: list[int] = []
    skip = -1
    for i, a in enumerate(argv):
        if i == skip:
            continue
        if a == "--limit":
            limit = int(argv[i + 1])
            skip = i + 1
        elif a.isdigit():
            explicit.append(int(a))
    if explicit:
        ids = explicit
    elif limit:
        ids = ids[:limit]

    players = build_players.PlayerAccumulator()
    teams = build_teams.TeamAccumulator()
    enums: dict[str, dict[int, str]] = {k: {} for k in ("type", "pattern", "position", "outcome")}
    all_scenes: list[dict] = []
    match_rows: list[dict] = []
    sizes: Counter = Counter()
    t_start = time.time()

    for n, mid in enumerate(ids, 1):
        t0 = time.time()
        ctx = MatchContext(mid, index[mid])
        rows = player_rows(ctx)
        totals = team_totals(ctx, rows)

        sizes.update(build_events.build_match(ctx))
        sizes.update(build_360.build_match(ctx))
        sizes.update(build_timeline.build_match(ctx))
        s_stats, summary = build_summary.build_match(ctx, rows)
        sizes.update(s_stats)
        s_scene, light = build_scenes.build_match(ctx)
        sizes.update(s_scene)
        all_scenes.extend(light)

        players.add_match(ctx, rows)
        teams.add_match(ctx, totals)
        collect_enums(ctx, enums)

        meta = ctx.meta
        match_rows.append({
            "id": mid,
            "date": meta.get("match_date"),
            "stage": (meta.get("competition_stage") or {}).get("name"),
            "week": meta.get("match_week"),
            "home_id": ctx.home_id, "home": ctx.home_name,
            "away_id": ctx.away_id, "away": ctx.away_name,
            "score": [meta.get("home_score"), meta.get("away_score")],
            "shootout": summary["shootout"],
            "stadium": summary["stadium"],
            "end_min": summary["end_min"],
            "xg": [totals[0]["xg"], totals[1]["xg"]],
            "poss": [totals[0]["possession"], totals[1]["possession"]],
            "scenes": s_scene["scenes"],
            "goals": sum(1 for s in light if s["goal"]),
            "ff": round(sum(1 for e in ctx.events if e.has_ff) / max(1, len(ctx.events)), 3),
        })
        print(f"[{n:2d}/{len(ids)}] {mid} {ctx.home_name} {meta['home_score']}-{meta['away_score']} "
              f"{ctx.away_name:14s} {time.time()-t0:4.1f}s  scenes {s_scene['scenes']:3d}",
              flush=True)

    match_rows.sort(key=lambda r: (r["date"] or "", r["id"]))
    write_json("matches.json", {"v": SCHEMA_VERSION, "n": len(match_rows), "matches": match_rows})

    all_scenes.sort(key=lambda s: -s["score"])
    write_json("scenes/index.json", {"v": SCHEMA_VERSION, "n": len(all_scenes), "scenes": all_scenes})

    p_index, p_stats = players.finalize()
    t_index, t_stats = teams.finalize()
    sizes.update(p_stats)
    sizes.update(t_stats)

    write_json("enums.json", {"v": SCHEMA_VERSION,
                              **{k: {str(i): nm for i, nm in sorted(v.items())} for k, v in enums.items()}})

    total = sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file())
    write_json("meta.json", {
        "v": SCHEMA_VERSION,
        "matches": len(match_rows),
        "players": len(p_index),
        "teams": len(t_index),
        "scenes": len(all_scenes),
        "events": sizes["events"],
        "frames": sizes["frames"],
        "frame_players": sizes["frame_players"],
        "bytes": total,
        "source": "StatsBomb Open Data — FIFA World Cup 2022",
    })

    el = time.time() - t_start
    print(f"\n{'='*64}")
    print(f"경기 {len(match_rows)} · 선수 {len(p_index)} · 팀 {len(t_index)} · 장면 {len(all_scenes)}")
    print(f"이벤트 {sizes['events']:,} · 360 프레임 {sizes['frames']:,} "
          f"(선수 좌표 {sizes['frame_players']:,})")
    print(f"산출물 총 {fmt(total)}  |  events {fmt(sizes['events_bytes'])} · "
          f"frames {fmt(sizes['frames_bytes'])} · scenes {fmt(sizes['scenes_bytes'])} · "
          f"player {fmt(sizes['player_bytes'])} · team {fmt(sizes['team_bytes'])}")
    print(f"소요 {el:.1f}s ({el/max(1,len(ids)):.1f}s/경기) → {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
