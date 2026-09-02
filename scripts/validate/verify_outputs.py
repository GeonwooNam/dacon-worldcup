"""M0 산출물 검증 — 원본/공식 기록과 대조한다.

'파이프라인이 돌았다'와 '결과가 맞다'는 다르다. 여기서 확인하는 것:
  1. 스코어      : 승부차기를 뺀 골 수가 공식 스코어와 일치하는가
  2. 이벤트      : events.json 행 수가 원본과 같은가
  3. 360 라운드트립: frames.bin 을 되읽어 원본 좌표와 일치하는가 (양자화 오차 이내)
  4. 출전시간    : 팀별 합이 11 x 경기시간과 맞는가
  5. 장면        : 모든 골이 장면 카탈로그에 정확히 1번 나타나는가
  6. 좌표 정규화 : 매치 프레임에서 홈 GK 는 좌측, 원정 GK 는 우측인가
  7. 용량        : 페이지별 전송량이 성능 예산 안인가
"""
from __future__ import annotations

import gzip
import json
import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "build"))

from common import OUT, PITCH_X, PITCH_Y, load_match_index, load_events, load_frames
import build_360

QUANT_TOLERANCE = 0.011      # uint16 1/100 양자화 + 부동소수 오차
random.seed(20221218)

fails: list[str] = []
warns: list[str] = []


def check(cond: bool, msg: str) -> bool:
    if not cond:
        fails.append(msg)
    return cond


def gz(path: Path) -> int:
    return len(gzip.compress(path.read_bytes(), 6))


def main() -> int:
    index = load_match_index()
    matches = json.loads((OUT / "matches.json").read_text())["matches"]
    check(len(matches) == 64, f"matches.json 경기 수 {len(matches)} != 64")

    score_ok = ev_ok = min_ok = scene_ok = frame_ok = norm_ok = 0
    sample_ids = random.sample(sorted(index), 8)

    for row in matches:
        mid = row["id"]
        meta = index[mid]
        summary = json.loads((OUT / f"match/{mid}/summary.json").read_text())
        scenes = json.loads((OUT / f"match/{mid}/scenes.json").read_text())["scenes"]
        events = json.loads((OUT / f"match/{mid}/events.json").read_text())

        # 1. 스코어
        goals = [summary["totals"]["0"]["goals"], summary["totals"]["1"]["goals"]]
        official = [meta["home_score"], meta["away_score"]]
        # 자책골은 득점 팀 기록에 잡히지 않으므로 장면의 own goal 로 보정
        og = [0, 0]
        for e in load_events(mid):
            if e["type"]["name"] == "Own Goal For":
                og[0 if e["team"]["id"] == summary["home"]["id"] else 1] += 1
        if check([goals[0] + og[0], goals[1] + og[1]] == official,
                 f"{mid} 스코어 불일치: 계산 {goals}+자책{og} vs 공식 {official}"):
            score_ok += 1

        # 2. 이벤트 수
        raw_n = len(load_events(mid))
        if check(events["n"] == raw_n, f"{mid} 이벤트 수 {events['n']} != {raw_n}"):
            ev_ok += 1

        # 4. 출전시간 — 퇴장으로 줄어든 인원수를 기대값에서 뺀다
        for side in ("0", "1"):
            tot = sum(p["min"] for p in summary["lineups"][side])
            deficit = 0.0
            for p in summary["lineups"][side]:
                for c in p["cards"]:
                    # 승부차기(period 5) 퇴장은 경기 시간에 영향이 없다
                    if c["type"] in ("Red Card", "Second Yellow") and c["p"] < 5:
                        deficit += max(0, summary["end_min"] - c["m"])
            expect = 11 * summary["end_min"] - deficit
            if abs(tot - expect) > 12:
                warns.append(f"{mid} side{side} 출전시간 합 {tot:.0f} vs 기대 {expect:.0f}")
        min_ok += 1

        # 5. 골 -> 장면
        n_goal_scenes = sum(1 for s in scenes if s["goal"])
        total_goals = official[0] + official[1]
        if check(n_goal_scenes == total_goals,
                 f"{mid} 골 장면 {n_goal_scenes} != 실제 골 {total_goals}"):
            scene_ok += 1

        # 6. 좌표 정규화 (매치 프레임에서 홈 GK 가 좌측)
        frames = build_360.read_back(OUT / f"match/{mid}/frames.bin")["frames"]
        hx = [p[0] for f in frames for p in f["players"] if (p[2] & 4) and (p[2] & 1)]
        ax = [p[0] for f in frames for p in f["players"] if (p[2] & 4) and not (p[2] & 1)]
        if hx and ax:
            if check(sum(hx) / len(hx) < 40 < sum(ax) / len(ax),
                     f"{mid} 정규화 실패: 홈GK {sum(hx)/len(hx):.1f} 원정GK {sum(ax)/len(ax):.1f}"):
                norm_ok += 1

        # 3. 360 라운드트립 (표본 경기만 원본과 대조)
        if mid in sample_ids:
            raw_frames = load_frames(mid)
            raw_events = load_events(mid)
            uuid_by_index = {i: e["id"] for i, e in enumerate(raw_events)}
            worst = 0.0
            checked = 0
            for f in random.sample(frames, min(120, len(frames))):
                uuid = uuid_by_index[f["event_index"]]
                raw = raw_frames.get(uuid)
                if not raw:
                    continue
                ev = raw_events[f["event_index"]]
                flip = ev["team"]["id"] != summary["home"]["id"]
                if len(raw["freeze_frame"]) != len(f["players"]):
                    fails.append(f"{mid} 프레임 인원 불일치 @{f['event_index']}")
                    continue
                for p, q in zip(raw["freeze_frame"], f["players"]):
                    ox, oy = p["location"]
                    if flip:
                        ox, oy = PITCH_X - ox, PITCH_Y - oy
                    worst = max(worst, math.hypot(ox - q[0], oy - q[1]))
                    checked += 1
            if check(worst <= QUANT_TOLERANCE,
                     f"{mid} 360 좌표 오차 {worst:.4f}m > 허용 {QUANT_TOLERANCE}"):
                frame_ok += 1

    # 7. 용량 예산
    print("\n[전송 용량] gzip 기준")
    budget_fail = []
    m = matches[-1]["id"]
    page_match = {n: gz(OUT / f"match/{m}/{n}") for n in
                  ("summary.json", "timeline.json", "events.json", "scenes.json", "frames.bin")}
    for n, b in page_match.items():
        print(f"  match/{n:15s} {b/1024:7.1f}KB")
    core = sum(v for k, v in page_match.items() if k != "frames.bin")
    print(f"  -> 매치 페이지 초기 {core/1024:.0f}KB (+ 장면 재생 시 frames.bin {page_match['frames.bin']/1024:.0f}KB)")
    if core > 900 * 1024:
        budget_fail.append("매치 페이지 초기 로드가 900KB 예산 초과")

    idx_sizes = {n: gz(OUT / n) for n in ("matches.json", "players/index.json",
                                          "teams/index.json", "scenes/index.json", "enums.json")}
    for n, b in idx_sizes.items():
        print(f"  {n:24s} {b/1024:7.1f}KB")
    if idx_sizes["scenes/index.json"] > 1200 * 1024:
        warns.append("scenes/index.json 이 1.2MB 초과 — /explore 는 분할 로딩 필요")

    p_files = sorted((OUT / "player").glob("*.json"), key=lambda f: -f.stat().st_size)
    print(f"  player/*.json 최대 {gz(p_files[0])/1024:.0f}KB ({p_files[0].stem}), "
          f"중앙값 {gz(p_files[len(p_files)//2])/1024:.0f}KB, n={len(p_files)}")

    total = sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file())
    print(f"  전체 산출물 {total/1024**2:.1f}MB")

    print(f"\n[검증] 스코어 {score_ok}/64 · 이벤트 {ev_ok}/64 · 골→장면 {scene_ok}/64 "
          f"· 좌표정규화 {norm_ok}/64 · 360 라운드트립 {frame_ok}/{len(sample_ids)}")
    for w in warns[:10]:
        print(f"  ! {w}")
    if len(warns) > 10:
        print(f"  ! ... 외 {len(warns)-10}건")
    for f in fails:
        print(f"  X {f}")
    for f in budget_fail:
        print(f"  X {f}")
    ok = not fails and not budget_fail
    print("\n" + ("모든 검증 통과" if ok else f"실패 {len(fails)+len(budget_fail)}건"))
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
