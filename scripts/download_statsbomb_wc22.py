"""StatsBomb open-data에서 2022 FIFA 월드컵(competition 43, season 106) 64경기만 선택 다운로드.

- matches/43/106.json → match_id 64개 추출 (64개가 아니면 중단)
- 각 match_id의 events / lineups / three-sixty JSON을 개별 다운로드
- 이미 받은 파일은 건너뜀 (이어받기), 실패 시 3회 재시도
- three-sixty는 일부 경기 누락 가능 → 에러가 아니라 누락 목록만 보고
"""

import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

BASE = "https://raw.githubusercontent.com/statsbomb/open-data/master/data"
ROOT = Path(__file__).resolve().parent.parent / "data" / "statsbomb"
RETRIES = 3


def download(url: str, dest: Path) -> str:
    """파일 다운로드. 반환값: 'ok' | 'skipped' | 'missing' | 'failed'"""
    if dest.exists() and dest.stat().st_size > 0:
        return "skipped"
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    for attempt in range(1, RETRIES + 1):
        try:
            with urllib.request.urlopen(url, timeout=60) as resp:
                tmp.write_bytes(resp.read())
            tmp.rename(dest)
            return "ok"
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return "missing"
            print(f"  HTTP {e.code} ({attempt}/{RETRIES}): {url}", file=sys.stderr)
        except Exception as e:
            print(f"  오류 ({attempt}/{RETRIES}): {url} — {e}", file=sys.stderr)
        time.sleep(2 * attempt)
    tmp.unlink(missing_ok=True)
    return "failed"


def main() -> None:
    matches_path = ROOT / "matches" / "106.json"
    status = download(f"{BASE}/matches/43/106.json", matches_path)
    if status in ("missing", "failed"):
        sys.exit(f"matches 파일 다운로드 실패: {status}")
    print(f"matches/43/106.json: {status}")

    matches = json.loads(matches_path.read_text(encoding="utf-8"))
    match_ids = sorted(m["match_id"] for m in matches)
    if len(match_ids) != 64:
        sys.exit(f"match_id가 64개가 아님: {len(match_ids)}개 — 중단")
    print(f"match_id {len(match_ids)}개 추출 완료")

    missing_360: list[int] = []
    failed: list[tuple[str, int]] = []
    counters = {"ok": 0, "skipped": 0}

    for i, mid in enumerate(match_ids, 1):
        for kind in ("events", "lineups", "three-sixty"):
            result = download(f"{BASE}/{kind}/{mid}.json", ROOT / kind / f"{mid}.json")
            if result == "missing":
                if kind == "three-sixty":
                    missing_360.append(mid)
                else:
                    failed.append((kind, mid))
            elif result == "failed":
                failed.append((kind, mid))
            else:
                counters[result] += 1
        print(f"[{i:2d}/64] match {mid} 완료")

    print("\n=== 요약 ===")
    print(f"다운로드 {counters['ok']}개, 건너뜀(기존) {counters['skipped']}개")
    if missing_360:
        print(f"three-sixty 누락 {len(missing_360)}경기: {missing_360}")
    if failed:
        print(f"실패: {failed}")
        sys.exit(1)


if __name__ == "__main__":
    main()
