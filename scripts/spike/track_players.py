"""M0 스파이크 — 360 프리즈프레임에서 선수 동일성을 추적할 수 있는가? (계획서 §6-3)

이 스크립트는 제품 코드가 아니다. M1(장면 리플레이어)에 5주를 쓰기 전에
"22명이 자연스럽게 움직이는 것처럼 보이는가"만 1일 안에 판정하기 위한 것이다.

문제: StatsBomb 360 프리즈프레임에는 **선수 ID가 없다.** teammate/actor/keeper
플래그와 좌표뿐이라, 프레임 사이의 동일성은 우리가 추정해야 한다.

접근
    1. 앵커      actor=True 인 검출은 이벤트의 player.id 로 신원 확정.
                 keeper=True 는 팀별로 유일하므로 역시 확정.
    2. 게이팅    같은 팀 + 같은 keeper 여부 안에서만 매칭한다.
                 사람이 낼 수 없는 속도(> MAX_SPEED)는 아예 후보에서 제외.
    3. 할당      등속 예측 위치와의 거리를 비용으로 헝가리안 알고리즘(최적 이분매칭).
    4. 소실      매칭 안 된 트랙은 즉시 버리지 않고 잠깐 유지(카메라 밖으로 나간 것일 수 있음).

판정 기준 (아래 REPORT 에 출력)
    - 순간이동(속도 초과) 할당 0건인가
    - 검출의 대부분이 기존 트랙에 이어지는가 (연속성)
    - 체인 전체를 살아남는 트랙이 충분한가
"""
from __future__ import annotations

import json
import math
import sys
from dataclasses import dataclass, field
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
matplotlib.rcParams["font.family"] = "AppleGothic"
matplotlib.rcParams["axes.unicode_minus"] = False
import numpy as np
from mplsoccer import Pitch
from scipy.optimize import linear_sum_assignment

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "build"))
from common import PITCH_X, PITCH_Y, load_match_index          # noqa: E402
from context import MatchContext                                # noqa: E402

OUT_DIR = Path(__file__).resolve().parents[2] / "outputs" / "spike"

MAX_SPEED = 9.5          # m/s — 단거리 최고 속도 상한 (음바페 ~10.3 m/s)
GATE_SLACK = 1.0         # m — 좌표 노이즈 여유
COAST_FRAMES = 2         # 검출이 끊겨도 트랙을 유지할 프레임 수
MAX_LINK_DIST = 11.0     # m — 한 번에 이을 수 있는 최대 거리(절대 상한)
MAX_LINK_GAP = 2.5       # s — 이보다 오래 끊기면 동일인이라 주장하지 않는다

# MAX_LINK_DIST / MAX_LINK_GAP 이 필요한 이유:
#   프레임 간격 중앙값이 1.28초라 MAX_SPEED * dt 만으로 게이팅하면 12m 이상이 열린다.
#   3초 간격에서는 28m 짜리 후보까지 허용되는데, 그 거리의 '가장 가까운 검출'은
#   대개 같은 선수가 아니라 **다른 선수**다. 실제로 첫 시도에서 피치를 가로지르는
#   궤적이 다수 생겼다. 사람의 최고속도가 아니라 '오매칭 확률'로 상한을 잡아야 한다.
#
#   값은 track_sweep.py 로 골 장면 149개에서 측정해 골랐다 (앵커 대조 기준):
#       게이팅 없음  정확도 55.3% / 연속성 88.0%
#       20m          82.0% / 78.6%
#       14m          88.1% / 72.8%
#       11m          91.2% / 70.9%   <- 채택
#        9m          92.2% / 63.4%
#        5m          95.8% / 42.6%
#   정확도와 연속성은 맞바꾸는 관계다. 11m 는 '틀리게 이을 바에는 끊는다'와
#   '너무 자주 끊어서 애니메이션이 깜빡인다' 사이의 절충점.


@dataclass
class Track:
    tid: int
    is_home: bool
    keeper: bool
    times: list[float] = field(default_factory=list)
    xs: list[float] = field(default_factory=list)
    ys: list[float] = field(default_factory=list)
    player_id: int | None = None
    player_name: str | None = None
    misses: int = 0
    anchor_hits: int = 0        # 같은 선수로 재확인된 횟수
    anchor_conflicts: int = 0   # 다른 선수로 충돌한 횟수

    @property
    def last(self) -> tuple[float, float, float]:
        return self.times[-1], self.xs[-1], self.ys[-1]

    def predict(self, t: float) -> tuple[float, float]:
        """등속 예측. 표본이 1개면 정지로 본다."""
        if len(self.times) < 2:
            return self.xs[-1], self.ys[-1]
        dt = self.times[-1] - self.times[-2]
        if dt <= 0:
            return self.xs[-1], self.ys[-1]
        vx = (self.xs[-1] - self.xs[-2]) / dt
        vy = (self.ys[-1] - self.ys[-2]) / dt
        sp = math.hypot(vx, vy)
        if sp > MAX_SPEED:                       # 예측이 튀지 않도록 속도 제한
            vx, vy = vx * MAX_SPEED / sp, vy * MAX_SPEED / sp
        h = t - self.times[-1]
        return self.xs[-1] + vx * h, self.ys[-1] + vy * h

    def add(self, t: float, x: float, y: float) -> None:
        self.times.append(t)
        self.xs.append(x)
        self.ys.append(y)
        self.misses = 0


def parse_ts(ts: str) -> float:
    h, m, s = ts.split(":")
    return int(h) * 3600 + int(m) * 60 + float(s)


SAME_INSTANT = 0.15      # s — 이보다 가까운 이벤트는 같은 순간으로 본다


def chain_frames(ctx: MatchContext, poss: int):
    """점유 체인의 (시각, 검출목록, 이벤트, 앵커) 리스트. 좌표는 매치 프레임.

    한 순간에 여러 이벤트가 붙는다(캐리+패스, 패스+수신). 그대로 프레임으로 쓰면
    dt=0 인 쌍이 생겨 속도가 무한대로 튄다. 같은 순간은 하나로 합치고,
    합쳐진 이벤트들의 actor 신원은 앵커로 함께 보존한다.
    """
    out = []
    evs = [e for e in ctx.events if e.poss == poss]
    t0 = parse_ts(evs[0].raw["timestamp"])
    for e in evs:
        raw = ctx.frames.get(e.uuid)
        if not raw or not raw.get("freeze_frame"):
            continue
        flip = ctx.mf.needs_flip(e.team_id)
        dets = []
        for p in raw["freeze_frame"]:
            x, y = float(p["location"][0]), float(p["location"][1])
            if flip:
                x, y = PITCH_X - x, PITCH_Y - y
            dets.append({
                "x": x, "y": y,
                "home": p.get("teammate") != flip,
                "actor": bool(p.get("actor")),
                "keeper": bool(p.get("keeper")),
            })
        out.append((parse_ts(e.raw["timestamp"]) - t0, dets, e))

    merged: list[list] = []
    for t, dets, e in out:
        if merged and t - merged[-1][0] < SAME_INSTANT:
            slot = merged[-1]
            if e.player_id:
                slot[3].append(e)
            if len(dets) > len(slot[1]):          # 검출이 더 많은 프레임을 대표로
                slot[1], slot[2] = dets, e
        else:
            merged.append([t, dets, e, [e] if e.player_id else []])
    return [tuple(m) for m in merged]


def track(frames) -> tuple[list[Track], dict]:
    tracks: list[Track] = []
    alive: list[Track] = []
    next_id = 0
    stats = {"detections": 0, "assigned": 0, "new": 0, "gated_out": 0,
             "speeds": [], "frames": len(frames),
             "anchor_hits": 0, "anchor_conflicts": 0, "anchor_first": 0}

    for t, dets, ev, anchors in frames:
        stats["detections"] += len(dets)
        # 같은 팀 + 같은 keeper 여부끼리만 매칭한다 (강한 제약 = 오매칭 감소)
        groups: dict[tuple[bool, bool], list[int]] = {}
        for i, d in enumerate(dets):
            groups.setdefault((d["home"], d["keeper"]), []).append(i)

        used: set[int] = set()
        for key, idxs in groups.items():
            cands = [tr for tr in alive if (tr.is_home, tr.keeper) == key]
            if not cands:
                continue
            cost = np.full((len(cands), len(idxs)), 1e6)
            for a, tr in enumerate(cands):
                px, py = tr.predict(t)
                dt = max(1e-3, t - tr.times[-1])
                budget = MAX_SPEED * dt + GATE_SLACK
                for b, j in enumerate(idxs):
                    d = math.hypot(dets[j]["x"] - px, dets[j]["y"] - py)
                    moved = math.hypot(dets[j]["x"] - tr.xs[-1], dets[j]["y"] - tr.ys[-1])
                    if moved > budget or moved > MAX_LINK_DIST or dt > MAX_LINK_GAP:
                        stats["gated_out"] += 1
                        continue                      # 오매칭 위험 구간 → 후보 제외
                    cost[a, b] = d
            rows, cols = linear_sum_assignment(cost)
            for a, b in zip(rows, cols):
                if cost[a, b] >= 1e6:
                    continue
                tr, j = cands[a], idxs[b]
                dt = max(1e-3, t - tr.times[-1])
                if dt >= SAME_INSTANT:
                    stats["speeds"].append(
                        math.hypot(dets[j]["x"] - tr.xs[-1], dets[j]["y"] - tr.ys[-1]) / dt)
                tr.add(t, dets[j]["x"], dets[j]["y"])
                used.add(j)
                stats["assigned"] += 1

        for i, d in enumerate(dets):
            if i in used:
                continue
            tr = Track(next_id, d["home"], d["keeper"])
            tr.add(t, d["x"], d["y"])
            tracks.append(tr)
            alive.append(tr)
            next_id += 1
            stats["new"] += 1

        # 앵커: actor 검출은 이벤트의 선수로 신원이 확정된다.
        # 이미 신원이 붙은 트랙에 두 번째 앵커가 들어오면 그것이 곧 정답 대조다.
        anchor_list = anchors or ([ev] if ev.player_id else [])
        for d in dets:
            if not d["actor"] or not anchor_list:
                continue
            pid = anchor_list[0].player_id
            for tr in alive:
                if tr.times[-1] == t and abs(tr.xs[-1] - d["x"]) < 1e-6:
                    if tr.player_id is None:
                        tr.player_id = pid
                        stats["anchor_first"] += 1
                    elif tr.player_id == pid:
                        tr.anchor_hits += 1
                        stats["anchor_hits"] += 1
                    else:
                        tr.anchor_conflicts += 1
                        stats["anchor_conflicts"] += 1
                    break

        keep = []
        for tr in alive:
            if tr.times[-1] < t:
                tr.misses += 1
            if tr.misses <= COAST_FRAMES:
                keep.append(tr)
        alive = keep

    return tracks, stats


def sample(tracks: list[Track], t: float):
    """시각 t 에서 각 트랙의 보간 위치. 관측 구간 밖이면 None."""
    out = []
    for tr in tracks:
        if not tr.times or t < tr.times[0] or t > tr.times[-1]:
            continue
        k = np.searchsorted(tr.times, t)
        if k == 0:
            out.append((tr, tr.xs[0], tr.ys[0]))
            continue
        t0, t1 = tr.times[k - 1], tr.times[min(k, len(tr.times) - 1)]
        if t1 == t0:
            out.append((tr, tr.xs[k - 1], tr.ys[k - 1]))
            continue
        a = (t - t0) / (t1 - t0)
        out.append((tr, tr.xs[k - 1] + a * (tr.xs[k] - tr.xs[k - 1]),
                    tr.ys[k - 1] + a * (tr.ys[k] - tr.ys[k - 1])))
    return out


def ball_path(frames):
    pts = []
    for t, _dets, e, _a in frames:
        if e.x is not None:
            pts.append((t, e.x, e.y))
        if e.ex is not None:
            pts.append((t + max(0.05, e.duration), e.ex, e.ey))
    pts.sort(key=lambda p: p[0])
    return pts


def ball_at(pts, t):
    if not pts:
        return None
    if t <= pts[0][0]:
        return pts[0][1], pts[0][2]
    for (t0, x0, y0), (t1, x1, y1) in zip(pts, pts[1:]):
        if t0 <= t <= t1:
            a = 0 if t1 == t0 else (t - t0) / (t1 - t0)
            return x0 + a * (x1 - x0), y0 + a * (y1 - y0)
    return pts[-1][1], pts[-1][2]


HOME_C, AWAY_C = "#4CC9F0", "#F72585"


def nearest_frame(frames, t):
    """시각 t 에 가장 가까운 원본 프레임. 추적이 끊긴 구간을 메우는 하위 레이어."""
    return min(frames, key=lambda f: abs(f[0] - t))


def render(ctx, frames, tracks, times, path_out: Path, title: str):
    pitch = Pitch(pitch_type="statsbomb", pitch_color="#12161f",
                  line_color="#3a4256", linewidth=1)
    fig, axes = pitch.draw(nrows=2, ncols=2, figsize=(15, 11))
    fig.set_facecolor("#0c0f16")
    bp = ball_path(frames)
    for ax, t in zip(np.array(axes).ravel(), times):
        # 하위 레이어: 가장 가까운 원본 360 프레임의 모든 검출 (신원 없음)
        ft, fdets, _fe, _fa = nearest_frame(frames, t)
        stale = abs(ft - t) > 0.4
        for d in fdets:
            ax.scatter([d["x"]], [d["y"]], s=120,
                       facecolors="none" if stale else "#39405266",
                       edgecolors="#5b6478", linewidths=1.0, zorder=1)
        # 상위 레이어: 신원이 이어진 트랙
        for tr, x, y in sample(tracks, t):
            c = HOME_C if tr.is_home else AWAY_C
            hist = [(tx, ty) for tt, tx, ty in zip(tr.times, tr.xs, tr.ys) if t - 2.0 <= tt <= t]
            if len(hist) > 1:
                ax.plot([p[0] for p in hist], [p[1] for p in hist],
                        color=c, alpha=0.35, lw=1.6, zorder=2)
            ax.scatter([x], [y], s=210 if tr.keeper else 170, c=c,
                       edgecolors="#0c0f16", linewidths=1.4, zorder=3)
            label = (tr.player_name.split()[-1][:8] if tr.player_name else str(tr.tid))
            ax.text(x, y, label, ha="center", va="center", fontsize=6.2,
                    color="#0c0f16", zorder=4, fontweight="bold")
        b = ball_at(bp, t)
        if b:
            ax.scatter([b[0]], [b[1]], s=90, c="#ffd166", edgecolors="#0c0f16",
                       linewidths=1.2, zorder=6, marker="o")
        n_tracked = len(sample(tracks, t))
        ax.set_title(f"t = {t:.1f}s   검출 {len(fdets)}명(회색, Δ{abs(ft-t):.1f}s) · "
                     f"추적 {n_tracked}명(컬러)", color="#c9d1e0", fontsize=9.5)
    fig.suptitle(title, color="#e8eef7", fontsize=13, y=1.02)
    fig.savefig(path_out, dpi=140, facecolor=fig.get_facecolor(), bbox_inches="tight")
    plt.close(fig)


def render_trails(ctx, frames, tracks, path_out: Path, title: str):
    pitch = Pitch(pitch_type="statsbomb", pitch_color="#12161f",
                  line_color="#3a4256", linewidth=1)
    fig, ax = pitch.draw(figsize=(13, 8.5))
    fig.set_facecolor("#0c0f16")
    for tr in tracks:
        if len(tr.times) < 2:
            continue
        conf = tr.player_id is not None or len(tr.times) >= 3
        c = HOME_C if tr.is_home else AWAY_C
        if not conf:
            # 신뢰도가 낮은 트랙은 이름 없이 흐리게 (계획서 §6-3 정직성 원칙)
            ax.plot(tr.xs, tr.ys, color="#7a8296", alpha=0.35, lw=1.2, ls=":", zorder=1)
            ax.scatter([tr.xs[-1]], [tr.ys[-1]], s=60, c="#7a8296", alpha=0.5, zorder=2)
            continue
        ax.plot(tr.xs, tr.ys, color=c, alpha=0.75, lw=2.0, zorder=2)
        ax.scatter([tr.xs[0]], [tr.ys[0]], s=28, c=c, alpha=0.5, zorder=3)
        ax.scatter([tr.xs[-1]], [tr.ys[-1]], s=120, c=c,
                   edgecolors="#0c0f16", linewidths=1.3, zorder=4)
        label = tr.player_name.split()[-1][:9] if tr.player_name else f"#{tr.tid}"
        ax.text(tr.xs[-1], tr.ys[-1] - 2.0, label, ha="center", fontsize=6.5,
                color="#c9d1e0", zorder=5)
    bp = ball_path(frames)
    ax.plot([p[1] for p in bp], [p[2] for p in bp], color="#ffd166",
            lw=2.2, ls="--", zorder=6, alpha=0.9)
    fig.suptitle(title, color="#e8eef7", fontsize=13, y=0.95)
    fig.savefig(path_out, dpi=150, facecolor=fig.get_facecolor(), bbox_inches="tight")
    plt.close(fig)


def main() -> int:
    match_id, poss = 3869685, 52          # 결승 35분 디마리아 역습골
    if len(sys.argv) > 2:
        match_id, poss = int(sys.argv[1]), int(sys.argv[2])

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    idx = load_match_index()
    ctx = MatchContext(match_id, idx[match_id])
    frames = chain_frames(ctx, poss)
    if not frames:
        print("360 프레임이 없는 체인입니다.")
        return 1

    tracks, st = track(frames)
    for tr in tracks:
        if tr.player_id:
            tr.player_name = ctx.players.get(tr.player_id, {}).get("name")

    span = frames[-1][0]
    dts = [b[0] - a[0] for a, b in zip(frames, frames[1:])]
    speeds = np.array(st["speeds"]) if st["speeds"] else np.array([0.0])
    long_tracks = [t for t in tracks if len(t.times) >= max(3, len(frames) * 0.6)]
    full_tracks = [t for t in tracks if len(t.times) == len(frames)]
    named = [t for t in tracks if t.player_id]
    confident = [t for t in tracks if t.player_id or len(t.times) >= 3]
    conf_det = sum(len(t.times) for t in confident)

    report = {
        "match_id": match_id, "possession": poss,
        "chain_seconds": round(span, 2),
        "frames": st["frames"],
        "frame_gap_s": {"min": round(min(dts), 2), "median": round(float(np.median(dts)), 2),
                        "max": round(max(dts), 2)},
        "detections": st["detections"],
        "detections_per_frame": round(st["detections"] / st["frames"], 1),
        "assigned_to_existing": st["assigned"],
        "continuity_pct": round(100 * st["assigned"] / st["detections"], 1),
        "tracks_created": st["new"],
        "tracks_covering_60pct": len(long_tracks),
        "tracks_covering_all": len(full_tracks),
        "tracks_named_by_anchor": len(named),
        "gated_out_pairs": st["gated_out"],
        "speed_mps": {"median": round(float(np.median(speeds)), 2),
                      "p95": round(float(np.percentile(speeds, 95)), 2),
                      "max": round(float(speeds.max()), 2)},
        "teleports_over_max_speed": int((speeds > MAX_SPEED + 0.01).sum()),
        "visible_ceiling": round(st["detections"] / st["frames"], 1),
        "confident_tracks": len(confident),
        "confident_detection_pct": round(100 * conf_det / st["detections"], 1),
    }

    title = (f"{ctx.home_name} vs {ctx.away_name} — {frames[0][2].t//60}' "
             f"possession {poss} · 360 추적 스파이크")
    times = [span * f for f in (0.0, 0.33, 0.66, 1.0)]
    render(ctx, frames, tracks, times, OUT_DIR / "track_snapshots.png",
           title + "  (스냅샷)")
    render_trails(ctx, frames, tracks, OUT_DIR / "track_trails.png",
                  title + "  (전체 궤적, 노란 점선 = 볼)")
    (OUT_DIR / "report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False))

    print("=" * 64)
    print(f"추적 스파이크 — {ctx.home_name} vs {ctx.away_name}, possession {poss}")
    print("=" * 64)
    for k, v in report.items():
        print(f"  {k:26s} {v}")
    print("\n  (단일 장면은 표본이 작다. 판정은 track_batch.py 의 앵커 대조로 한다.)")
    print(f"\n  → {OUT_DIR}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
