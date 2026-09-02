/** web/public/data 스키마 타입 — docs/데이터_스키마.md 와 1:1 대응. */

export type Side = 0 | 1;

export interface MatchRow {
  id: number;
  date: string;
  stage: string;
  week: number;
  home_id: number;
  home: string;
  away_id: number;
  away: string;
  score: [number, number];
  shootout: [number, number] | null;
  stadium: string | null;
  end_min: number;
  xg: [number, number];
  poss: [number, number];
  scenes: number;
  goals: number;
  ff: number;
}

export interface MatchesFile { v: number; n: number; matches: MatchRow[] }

export interface TeamTotals {
  possession: number;
  field_tilt: number;
  ppda: number | null;
  line_height: number | null;
  line_height_n: number;
  pass_pct: number | null;
  passes: number;
  passes_ok: number;
  prog_passes: number;
  final_third_passes: number;
  box_passes: number;
  key_passes: number;
  shots: number;
  shots_on: number;
  goals: number;
  xg: number;
  np_xg: number;
  touches: number;
  touches_att_third: number;
  touches_box: number;
  carries: number;
  prog_carries: number;
  duels: number;
  duels_won: number;
  pressures: number;
  counterpressures: number;
  interceptions: number;
  recoveries: number;
  receptions_bl: number;
  receptions_press: number;
  [k: string]: number | null;
}

export interface LineupPlayer {
  id: number;
  name: string;
  nick: string | null;
  num: number | null;
  pos: number | null;
  min: number;
  starter: boolean;
  cards: { t: number; m: number; p: number; type: string }[];
  st: Record<string, number> | null;
}

export interface Summary {
  v: number;
  match_id: number;
  date: string;
  kick_off: string | null;
  stage: string;
  stadium: string | null;
  referee: string | null;
  week: number;
  end_min: number;
  score: [number, number];
  shootout: [number, number] | null;
  home: { id: number; name: string; group: string | null; manager: string | null; formation: number | null };
  away: { id: number; name: string; group: string | null; manager: string | null; formation: number | null };
  totals: { "0": TeamTotals; "1": TeamTotals };
  lineups: { "0": LineupPlayer[]; "1": LineupPlayer[] };
}

export type MarkerKind = "goal" | "own_goal" | "sub" | "shift" | "card";

export interface Marker {
  i: number;
  t: number;
  m: number;
  s: Side | -1;
  k: MarkerKind;
  pl: number | null;
  d: Record<string, unknown>;
}

export interface Formation {
  t: number;
  s: Side | -1;
  formation: number | null;
  xi: { pl: number; pos: number; num: number | null }[];
  start: boolean;
}

export interface Timeline {
  v: number;
  match_id: number;
  end_min: number;
  window: number;
  periods: { p: number; start: number; end: number }[];
  series: {
    xg_h: number[]; xg_a: number[];
    shots_h: number[]; shots_a: number[];
    box_h: number[]; box_a: number[];
    tilt: (number | null)[];
    ppda_h: (number | null)[]; ppda_a: (number | null)[];
    line_h: (number | null)[]; line_a: (number | null)[];
    mom: number[];
  };
  markers: Marker[];
  formations: Formation[];
}

export interface EventsFile {
  v: number;
  match_id: number;
  n: number;
  home_id: number;
  away_id: number;
  cols: {
    pe: number[]; t: number[]; ty: number[]; sd: number[]; pl: number[];
    x: (number | null)[]; y: (number | null)[];
    ex: (number | null)[]; ey: (number | null)[];
    po: number[]; pt: number[]; oc: number[]; ok: number[];
    xg: number[]; rc: number[]; fl: number[]; ff: number[];
  };
}

export interface Scene {
  id: string;
  m: number;
  po: number;
  sd: Side;
  i0: number; i1: number;
  t0: number; t1: number;
  dur: number;
  n: number;
  pat: number;
  goal: boolean;
  penalty: boolean;
  shots: number;
  xg: number;
  box: number;
  start_x: number;
  max_x: number;
  prog: number;
  ff: number;
  still: number | null;
  path: [number, number][];
  tags: string[];
  score: number;
  n_break: number; n_between: number; n_switch: number; n_through: number;
}

export interface ScenesFile { v: number; match_id: number; n: number; scenes: Scene[] }

export type PosGroup = "GK" | "DF" | "MF" | "AM" | "FW";

export interface PlayerRow {
  id: number;
  name: string;
  nick: string | null;
  team_id: number;
  team: string;
  country: string | null;
  num: number | null;
  pos: number | null;
  grp: PosGroup;
  min: number;
  mp: number;
  g: number; a: number; xg: number; sh: number;
  pa: number; tc: number; rbl: number; prg: number;
  /** 관여 지수 — 포지션군 내 8개 백분위의 평균. 표본 미달이면 null */
  ov: number | null;
}

/** 명단을 뺀 선수 인덱스. 선수 페이지 681 개가 각자 명단 전체(157KB)를 HTML 에
 *  박고 있어서 정적 산출물이 272MB 로 불었다 — 명단이 필요한 곳만 따로 받는다. */
export interface PlayersMeta {
  v: number;
  n: number;
  groups: Record<PosGroup, string>;
  /** 포지션군별 백분위 모집단 크기(출전 min_minutes 이상) */
  group_n: Record<PosGroup, number>;
  radar: { key: string; label: string }[];
  min_minutes: number;
  outfield_n: number;
}

export interface PlayersIndex extends PlayersMeta {
  players: PlayerRow[];
}

export interface PlayerMatch {
  m: number;
  opp: string;
  opp_id: number;
  side: Side;
  date: string;
  stage: string;
  st: Record<string, number>;
}

export interface Player {
  v: number;
  id: number;
  name: string;
  nick: string | null;
  team_id: number;
  team: string;
  country: string | null;
  num: number | null;
  /** [position_id, 이벤트 수] 상위 3 */
  pos: [number, number][];
  group: PosGroup;
  ranked: boolean;
  matches: PlayerMatch[];
  totals: Record<string, number>;
  per90: Record<string, number>;
  /** 터치 원본 `[x, y, 국면비트, matches[] 인덱스, 분]`.
   *  국면비트 — bit0: 우리 팀 점유 중, bit1: 점유 전환 5초 이내.
   *  격자를 미리 만들지 않는 이유: 경기·국면·시간대 조합이 무한해서 전부 담을 수 없다.
   *  좌표는 그 선수의 팀이 좌→우 공격하는 프레임. */
  touches: [number, number, number, number, number][];
  sonar: { dir: number; d: number; n: number; ok: number }[];
  /** [x, y, endX, endY, 거리, matches[] 인덱스] */
  carries: [number, number, number, number, number, number][];
  /** [x, y, 3m 내 상대 수(-1=360 없음), 라인 사이 여부, matches[] 인덱스, 이벤트 인덱스, 분] */
  receptions: [number, number, number, number, number, number, number][];
  /** 같은 포지션군 내 백분위 */
  pct: Record<string, number> | null;
  /** 필드플레이어 전체 기준 백분위. 포지션이 다른 두 선수를 비교할 때 쓴다. GK 는 null */
  pct_all: Record<string, number> | null;
  overall: number | null;
  similar: { id: number; name: string; team: string; score: number }[] | null;
}

export interface TeamRow {
  id: number;
  name: string;
  group: string | null;
  manager: string | null;
  mp: number;
  gf: number; ga: number;
  xg: number; shots: number; passes: number;
  line: number | null;
}

export interface TeamsIndex { v: number; n: number; teams: TeamRow[] }

export interface TeamMatch {
  m: number;
  side: Side;
  opp_id: number;
  opp: string;
  date: string;
  stage: string;
  gf: number; ga: number;
  poss: number; tilt: number;
  ppda: number | null;
  line: number | null;
  xg: number; shots: number; passes: number;
}

export interface Team {
  v: number;
  id: number;
  name: string;
  group: string | null;
  manager: string | null;
  matches: TeamMatch[];
  totals: Record<string, number>;
  /** [[포메이션, 횟수], …] */
  formations: [number, number][];
  line_height: number | null;
  /** 24 x 16 격자. 그 팀이 좌→우 공격하는 프레임. */
  pressure: number[];
  recovery: number[];
  /** 상대에게 내준 패스 도착 위치 — 우리 수비 관점 */
  conceded: number[];
  /** 18 x 18 존 전이 행렬 */
  flow: number[];
}

export interface Enums {
  v: number;
  type: Record<string, string>;
  pattern: Record<string, string>;
  position: Record<string, string>;
  outcome: Record<string, string>;
}
