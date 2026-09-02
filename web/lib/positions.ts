/** StatsBomb position id → 짧은 약어. 패스 네트워크 라벨처럼 폭이 좁은 곳에 쓴다. */
export const POS_ABBR: Record<number, string> = {
  0: "SUB", 1: "GK",
  2: "RB", 3: "RCB", 4: "CB", 5: "LCB", 6: "LB",
  7: "RWB", 8: "LWB",
  9: "RDM", 10: "CDM", 11: "LDM",
  12: "RM", 13: "RCM", 15: "LCM", 16: "LM",
  17: "RW", 18: "RAM", 19: "CAM", 20: "LAM", 21: "LW",
  22: "RCF", 23: "CF", 24: "LCF",
};

export const posAbbr = (id: number | null | undefined) =>
  id == null ? "" : POS_ABBR[id] ?? "";

/** 라인 순서 정렬용 — 골키퍼 0, 수비 1, 미드 2, 공격 3. */
export function posLine(id: number | null | undefined): number {
  if (id == null) return 4;
  if (id === 1) return 0;
  if (id <= 8) return 1;
  if (id <= 16) return 2;
  return 3;
}
