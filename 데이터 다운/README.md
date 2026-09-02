# 2022 카타르 월드컵 데이터 다운로드

[StatsBomb](https://github.com/statsbomb/open-data)이 무료로 공개한 **2022 FIFA 월드컵 전체 64경기 데이터**를 자동으로 내려받는 프로젝트입니다.
아래 순서대로 따라 하면 코딩을 몰라도 데이터를 받을 수 있어요.

## 1. Python 설치 (이미 있다면 건너뛰기)

1. https://www.python.org/downloads/ 에 접속해 노란색 **Download Python** 버튼을 누릅니다.
2. 받은 설치 파일을 실행합니다.
   - **Windows**: 설치 첫 화면에서 **"Add python.exe to PATH"** 체크박스를 꼭 체크하고 Install을 누르세요.
   - **Mac**: 그냥 계속 다음을 누르면 됩니다.

## 2. 이 프로젝트 내려받기

1. 이 페이지 오른쪽 위의 초록색 **`<> Code`** 버튼을 누릅니다.
2. **Download ZIP**을 선택합니다.
3. 받은 ZIP 파일의 압축을 풀고, 폴더를 바탕화면 등 기억하기 쉬운 곳에 둡니다.

## 3. 데이터 다운로드 실행

### Windows

1. 압축 푼 폴더를 엽니다.
2. 폴더 안 빈 공간에서 **Shift + 마우스 오른쪽 클릭** → **"여기에 PowerShell 창 열기"** (또는 "터미널에서 열기")를 선택합니다.
3. 열린 창에 아래를 입력하고 Enter:

```
python scripts/download_statsbomb_wc22.py
```

### Mac

1. **터미널** 앱을 엽니다 (Spotlight에서 "터미널" 검색).
2. `cd ` (씨디 한 칸 띄고)를 입력한 뒤, 압축 푼 폴더를 터미널 창으로 드래그하고 Enter.
3. 아래를 입력하고 Enter:

```
python3 scripts/download_statsbomb_wc22.py
```

## 4. 기다리기

- `[ 1/64] match ... 완료` 같은 진행 상황이 한 줄씩 출력됩니다.
- 전체 용량이 **약 630MB**라서 인터넷 속도에 따라 수 분~수십 분 걸릴 수 있어요.
- 중간에 끊겨도 괜찮습니다. **같은 명령을 다시 실행하면 받은 파일은 건너뛰고 이어서** 받습니다.
- 끝나면 `=== 요약 ===`과 함께 결과가 출력됩니다.

## 받은 데이터는 어디에?

`data/statsbomb/` 폴더 안에 경기별 JSON 파일로 저장됩니다.

| 폴더 | 내용 |
|---|---|
| `matches/` | 64경기 목록 (경기 일정, 스코어, 팀 정보) |
| `events/` | 경기별 이벤트 (패스, 슛, 태클 등 모든 플레이 기록) |
| `lineups/` | 경기별 출전 명단 |
| `three-sixty/` | 이벤트 순간의 선수 위치 데이터 (일부 경기는 제공 안 될 수 있음) |

데이터 항목별 자세한 설명은 StatsBomb 저장소의 [doc 폴더](https://github.com/statsbomb/open-data/tree/master/doc)에 있습니다.

## 문제가 생기면

- **`python`을 찾을 수 없다는 오류 (Windows)**: Python 설치 시 "Add python.exe to PATH"를 체크하지 않은 경우입니다. Python을 다시 설치하면서 체크해 주세요.
- **일부 파일 실패**: 인터넷이 잠시 끊긴 것일 수 있으니 같은 명령을 한 번 더 실행해 보세요.
