/** StatsBomb type id — 원본 id 를 그대로 쓴다. 이름은 public/data/enums.json. */
export const T = {
  BALL_RECOVERY: 2, DISPOSSESSED: 3, DUEL: 4, BLOCK: 6, OFFSIDE: 8,
  CLEARANCE: 9, INTERCEPTION: 10, DRIBBLE: 14, SHOT: 16, PRESSURE: 17,
  SUBSTITUTION: 19, OWN_GOAL_AGAINST: 20, FOUL_WON: 21, FOUL_COMMITTED: 22,
  GOALKEEPER: 23, BAD_BEHAVIOUR: 24, OWN_GOAL_FOR: 25, SHIELD: 28,
  PASS: 30, FIFTY_FIFTY: 33, TACTICAL_SHIFT: 36, MISCONTROL: 38,
  BALL_RECEIPT: 42, CARRY: 43,
} as const;

/** 이벤트 플래그 비트 — scripts/build/context.py 와 동일. */
export const F = {
  THROUGH_BALL: 1 << 0,
  SWITCH: 1 << 1,
  CROSS: 1 << 2,
  CUT_BACK: 1 << 3,
  SHOT_ASSIST: 1 << 4,
  GOAL_ASSIST: 1 << 5,
  AERIAL_WON: 1 << 6,
  COUNTERPRESS: 1 << 7,
  UNDER_PRESSURE: 1 << 8,
  PROGRESSIVE: 1 << 9,
  INTO_BOX: 1 << 10,
  SET_PIECE: 1 << 11,
  PENALTY: 1 << 12,
} as const;

export const ON_BALL = new Set<number>([T.PASS, T.CARRY, T.SHOT, T.DRIBBLE]);
export const TOUCH = new Set<number>([T.PASS, T.CARRY, T.SHOT, T.BALL_RECEIPT, T.DRIBBLE, T.CLEARANCE]);
export const DEF_ACTION = new Set<number>([
  T.PRESSURE, T.DUEL, T.INTERCEPTION, T.FOUL_COMMITTED, T.BLOCK, T.FIFTY_FIFTY,
]);
export const RECOVERY = new Set<number>([T.BALL_RECOVERY, T.INTERCEPTION]);

export const SHOT_ON_TARGET = new Set<number>([97, 100, 96]);
export const OUTCOME_GOAL = 97;

export const PATTERN_KO: Record<number, string> = {
  1: "정규 플레이", 2: "코너", 3: "프리킥", 4: "스로인", 5: "기타",
  6: "역습", 7: "골킥", 8: "골키퍼", 9: "킥오프",
};

export const TAG_KO: Record<string, string> = {
  goal: "골", penalty: "PK", shot: "슛", box_entry: "박스 진입", final_third: "파이널서드",
  counter: "역습", set_piece: "세트피스", gk_buildup: "골키퍼 빌드업",
  throw_in: "스로인", fast_break: "속공", deep_start: "딥 스타트",
  long_chain: "롱 체인", press_win: "전방 탈취", switch: "스위치",
  through_ball: "스루패스", line_break: "라인 브레이킹", between_lines: "라인 사이 수신",
};
