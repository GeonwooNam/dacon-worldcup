"""전처리 공통 유틸 — 경로, 로딩, 좌표 정규화, 출력.

좌표계 (실증 완료, 2026-08-31):
    StatsBomb 이벤트/360 좌표는 **행위 팀이 좌→우(x=120 방향)로 공격**하는 프레임으로
    이미 정규화되어 있다. 전·후반 구분 없이 동일하다.
    (검증: 결승 3869685에서 자기 GK 평균 x=11.6, 상대 GK 평균 x=111.7)

    본 파이프라인은 여기서 한 단계 더 나아가 **홈 팀이 항상 좌→우로 공격**하는
    '매치 프레임'으로 통일한다. 원정 팀이 행위 팀인 이벤트는 180° 회전한다.
        x' = 120 - x,  y' = 80 - y
    (검증: 정규화 후 홈 GK 평균 x=8.1, 원정 GK 평균 x=108.1)
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Iterable

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "statsbomb"
OUT = ROOT / "web" / "public" / "data"

SCHEMA_VERSION = 1

# 피치 상수 (StatsBomb 120 x 80)
PITCH_X = 120.0
PITCH_Y = 80.0
BOX_X = 102.0          # 페널티 박스 앞선
BOX_Y0, BOX_Y1 = 18.0, 62.0
FINAL_THIRD_X = 80.0
OWN_THIRD_X = 40.0
GOAL_Y = 40.0

# 히트맵 격자 (5m x 5m)
HEAT_NX, HEAT_NY = 24, 16

# StatsBomb type id 중 자주 쓰는 것
T_PASS, T_BALL_RECEIPT, T_CARRY, T_SHOT = 30, 42, 43, 16
T_PRESSURE, T_DUEL, T_INTERCEPTION, T_BALL_RECOVERY = 17, 4, 10, 2
T_MISCONTROL, T_DISPOSSESSED, T_CLEARANCE, T_BLOCK = 38, 3, 9, 6
T_DRIBBLE, T_FOUL_WON, T_FOUL_COMMITTED, T_GOALKEEPER = 14, 21, 22, 23
T_SUBSTITUTION, T_TACTICAL_SHIFT, T_STARTING_XI = 19, 36, 35
T_HALF_START, T_HALF_END, T_OWN_GOAL_AGAINST = 18, 34, 20
T_BAD_BEHAVIOUR, T_PLAYER_OFF, T_PLAYER_ON, T_OFFSIDE = 24, 27, 26, 8
T_50_50, T_SHIELD, T_ERROR, T_INJURY_STOPPAGE = 33, 28, 37, 40


# ---------------------------------------------------------------- 로딩

def load_json(path: Path) -> Any:
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def match_ids() -> list[int]:
    return sorted(int(p.stem) for p in (RAW / "events").glob("*.json"))


def load_match_index() -> dict[int, dict]:
    """matches/*.json 을 모두 읽어 match_id -> 경기 메타 딕셔너리."""
    out: dict[int, dict] = {}
    for path in sorted((RAW / "matches").glob("*.json")):
        for m in load_json(path):
            out[int(m["match_id"])] = m
    return out


def load_events(match_id: int) -> list[dict]:
    return load_json(RAW / "events" / f"{match_id}.json")


def load_lineups(match_id: int) -> list[dict]:
    return load_json(RAW / "lineups" / f"{match_id}.json")


def load_frames(match_id: int) -> dict[str, dict]:
    """event_uuid -> {visible_area, freeze_frame}. 360 파일이 없으면 빈 dict."""
    path = RAW / "three-sixty" / f"{match_id}.json"
    if not path.exists():
        return {}
    return {f["event_uuid"]: f for f in load_json(path)}


# ---------------------------------------------------------------- 좌표

def flip_xy(x: float, y: float) -> tuple[float, float]:
    return PITCH_X - x, PITCH_Y - y


def clamp(x: float, y: float) -> tuple[float, float]:
    return min(max(x, 0.0), PITCH_X), min(max(y, 0.0), PITCH_Y)


class MatchFrame:
    """이벤트/360 좌표를 '홈 팀이 좌→우 공격'하는 매치 프레임으로 변환."""

    def __init__(self, home_team_id: int):
        self.home_team_id = home_team_id

    def is_home(self, team_id: int | None) -> bool:
        return team_id == self.home_team_id

    def needs_flip(self, acting_team_id: int | None) -> bool:
        """행위 팀이 원정이면 180° 회전이 필요하다."""
        return acting_team_id is not None and acting_team_id != self.home_team_id

    def loc(self, loc: Iterable[float] | None, acting_team_id: int | None):
        if not loc:
            return None
        x, y = float(loc[0]), float(loc[1])
        if self.needs_flip(acting_team_id):
            x, y = flip_xy(x, y)
        return clamp(x, y)


# ---------------------------------------------------------------- 시계

def clock(ev: dict) -> int:
    """경기 시작부터의 절대 초. 연장·승부차기 포함 단조 증가."""
    return int(ev["minute"]) * 60 + int(ev["second"])


# ---------------------------------------------------------------- 출력

def r1(v: float | None) -> float | None:
    return None if v is None else round(float(v), 1)


def r2(v: float | None) -> float | None:
    return None if v is None else round(float(v), 2)


def r3(v: float | None) -> float | None:
    return None if v is None else round(float(v), 3)


def write_json(rel_path: str, payload: Any) -> Path:
    """OUT 아래 상대경로로 JSON 저장. 공백 없는 compact 형식."""
    path = OUT / rel_path
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))
    return path


def write_bytes(rel_path: str, blob: bytes) -> Path:
    path = OUT / rel_path
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "wb") as fh:
        fh.write(blob)
    return path


def human_size(n: int) -> str:
    for unit in ("B", "KB", "MB", "GB"):
        if n < 1024 or unit == "GB":
            return f"{n:.0f}{unit}" if unit == "B" else f"{n/1:.1f}{unit}"
        n /= 1024
    return f"{n}B"


def fmt_size(n: int) -> str:
    if n < 1024:
        return f"{n}B"
    if n < 1024 ** 2:
        return f"{n/1024:.1f}KB"
    return f"{n/1024**2:.2f}MB"

T_OWN_GOAL_AGAINST_ID = 20
T_OWN_GOAL_FOR = 25
