#!/usr/bin/env python3
"""Build compact formation-matchup profiles from StatsBomb WC22 events."""

import json
from collections import defaultdict
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
EVENTS_DIR = ROOT / "data" / "statsbomb" / "events"
OUTPUT = ROOT / "src" / "data" / "wc22_matchup_profiles.json"


def formation_name(value):
    digits = str(value)
    return "-".join(digits)


def empty_metrics():
    return {
        "matches": 0,
        "passes": 0,
        "completed_passes": 0,
        "crosses": 0,
        "switches": 0,
        "through_balls": 0,
        "shots": 0,
        "xg": 0.0,
        "pressures": 0,
        "counterpressures": 0,
    }


def main():
    profiles = defaultdict(empty_metrics)
    formation_starts = defaultdict(int)

    for event_path in sorted(EVENTS_DIR.glob("*.json")):
        with event_path.open(encoding="utf-8") as handle:
            events = json.load(handle)

        starting = [event for event in events if event.get("type", {}).get("name") == "Starting XI"]
        if len(starting) != 2:
            continue

        formations = {
            event["team"]["id"]: formation_name(event["tactics"]["formation"])
            for event in starting
        }
        for formation in formations.values():
            formation_starts[formation] += 1

        team_ids = list(formations)
        for team_id in team_ids:
            opponent_id = next(item for item in team_ids if item != team_id)
            key = f"{formations[team_id]}__vs__{formations[opponent_id]}"
            profiles[key]["matches"] += 1

        for event in events:
            if event.get("period", 1) > 2:
                continue
            team_id = event.get("team", {}).get("id")
            if team_id not in formations:
                continue
            opponent_id = next(item for item in team_ids if item != team_id)
            key = f"{formations[team_id]}__vs__{formations[opponent_id]}"
            metrics = profiles[key]
            event_type = event.get("type", {}).get("name")

            if event_type == "Pass":
                pass_data = event.get("pass", {})
                metrics["passes"] += 1
                if "outcome" not in pass_data:
                    metrics["completed_passes"] += 1
                metrics["crosses"] += int(bool(pass_data.get("cross")))
                metrics["switches"] += int(bool(pass_data.get("switch")))
                metrics["through_balls"] += int(bool(pass_data.get("through_ball")))
            elif event_type == "Shot":
                metrics["shots"] += 1
                metrics["xg"] += event.get("shot", {}).get("statsbomb_xg", 0)
            elif event_type == "Pressure":
                metrics["pressures"] += 1
                metrics["counterpressures"] += int(bool(event.get("counterpress")))

    output_profiles = {}
    for key, totals in sorted(profiles.items()):
        matches = totals["matches"]
        output_profiles[key] = {
            "matches": matches,
            "passes": round(totals["passes"] / matches, 1),
            "completion": round(totals["completed_passes"] / max(1, totals["passes"]) * 100, 1),
            "shots": round(totals["shots"] / matches, 1),
            "xg": round(totals["xg"] / matches, 2),
            "crosses": round(totals["crosses"] / matches, 1),
            "switches": round(totals["switches"] / matches, 1),
            "throughBalls": round(totals["through_balls"] / matches, 1),
            "pressures": round(totals["pressures"] / matches, 1),
            "counterpressShare": round(totals["counterpressures"] / max(1, totals["pressures"]) * 100, 1),
        }

    artifact = {
        "source": "StatsBomb Open Data, FIFA World Cup 2022, regulation time",
        "matchCount": len(list(EVENTS_DIR.glob("*.json"))),
        "formationStarts": dict(sorted(formation_starts.items(), key=lambda item: (-item[1], item[0]))),
        "profiles": output_profiles,
    }
    OUTPUT.write_text(json.dumps(artifact, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {len(output_profiles)} directed matchup profiles to {OUTPUT}")


if __name__ == "__main__":
    main()
