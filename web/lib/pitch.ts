/** 피치 기하 — StatsBomb 120 x 80, 원점 좌상단, y 는 아래로 증가. */

export const PITCH_X = 120;
export const PITCH_Y = 80;
export const BOX_X = 102;
export const BOX_Y0 = 18;
export const BOX_Y1 = 62;
export const SIX_X = 114;
export const SIX_Y0 = 30;
export const SIX_Y1 = 50;
export const GOAL_Y0 = 36;
export const GOAL_Y1 = 44;
export const CENTER = { x: 60, y: 40 };
export const CIRCLE_R = 10;
export const SPOT_X = 108;

/** 히트맵 격자 — 전처리(HEAT_NX x HEAT_NY)와 동일해야 한다. */
export const HEAT_NX = 24;
export const HEAT_NY = 16;

export function heatBin(x: number, y: number): number {
  const cx = Math.min((x / PITCH_X * HEAT_NX) | 0, HEAT_NX - 1);
  const cy = Math.min((y / PITCH_Y * HEAT_NY) | 0, HEAT_NY - 1);
  return cy * HEAT_NX + cx;
}

/** 매치 프레임(홈이 좌→우) 좌표를 '행위 팀이 좌→우'인 공격 프레임으로. */
export function attackX(x: number, side: number): number {
  return side === 0 ? x : PITCH_X - x;
}
export function attackY(y: number, side: number): number {
  return side === 0 ? y : PITCH_Y - y;
}

/** 존 — 가로 6밴드(각 20m) x 세로 3레인(좌/중/우) = 18존. build_teams.py 와 동일.
 *  3분면(40m)은 너무 굵어서 '수비 후방에서 나가는 패스'와 '수비 전방'이 뭉쳐 보였다. */
export const ZONE_COLS = 6;
export const ZONE_ROWS = 3;
export const ZONES = ZONE_COLS * ZONE_ROWS;

export function zoneOf(x: number, y: number): number {
  const col = Math.min(((x / PITCH_X) * ZONE_COLS) | 0, ZONE_COLS - 1);
  const lane = Math.min(((y / PITCH_Y) * ZONE_ROWS) | 0, ZONE_ROWS - 1);
  return col * ZONE_ROWS + lane;
}

/** 가로 밴드 이름. 숫자가 커질수록 상대 골문에 가깝다.
 *  'high/low attacking third' 류의 긴 이름 대신 번호를 쓰고 방향 축을 따로 표시한다. */
export const ZONE_COL_LABEL = ["수비 1", "수비 2", "중원 1", "중원 2", "공격 1", "공격 2"];
export const ZONE_ROW_LABEL = ["좌", "중", "우"];

export const ZONE_LABEL: string[] = ZONE_COL_LABEL.flatMap((c) =>
  ZONE_ROW_LABEL.map((r) => `${c} ${r}`));
