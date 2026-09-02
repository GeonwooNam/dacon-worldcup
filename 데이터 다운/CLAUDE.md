# StatsBomb 2022 월드컵 데이터 선택 다운로드

## 목적
StatsBomb open-data 저장소에서 **2022 FIFA 월드컵 64경기 데이터만** 골라 받는다.
저장소 전체에는 다른 대회 데이터가 수 GB 포함되어 있으므로 **절대 `git clone` 하지 않는다.**
raw URL로 필요한 파일만 개별 다운로드한다.

## 대상
- competition_id: `43`, season_id: `106` (FIFA World Cup 2022)
- base URL: `https://raw.githubusercontent.com/statsbomb/open-data/master/data`

## 절차
1. `{base}/matches/43/106.json` 을 받아 `data/statsbomb/matches/` 에 저장한다.
2. 이 파일에서 `match_id` 64개를 추출한다. 64개가 아니면 중단하고 보고한다.
3. 각 match_id에 대해 아래 파일을 받는다.
   - `{base}/events/{match_id}.json` → `data/statsbomb/events/`
   - `{base}/lineups/{match_id}.json` → `data/statsbomb/lineups/`
   - `{base}/three-sixty/{match_id}.json` → `data/statsbomb/three-sixty/`
4. 다운로드는 Python(`urllib` 또는 `requests`)으로 스크립트를 작성해 실행하고,
   스크립트는 `scripts/download_statsbomb_wc22.py` 로 남긴다.

## 검증
- events, lineups 각 64개, three-sixty 파일 개수 확인 (360은 일부 경기 누락 가능 — 누락 시 에러가 아니라 목록만 보고).
- 각 폴더에서 파일 1개씩 `json.load` 로 파싱해 깨지지 않았는지 확인.
- 완료 후 폴더별 파일 수와 총 용량을 요약 보고한다. (예상: events 약 200MB, 360 약 440MB)

## 주의
- 인증/API 키 불필요. 실패한 파일은 3회까지 재시도, 계속 실패하면 match_id를 보고.
- 이미 받은 파일은 건너뛴다 (재실행 시 이어받기 가능하게).
- 이벤트 데이터 스키마 문서는 저장소 `doc/` 폴더에 있음. 분석 시 참조.
