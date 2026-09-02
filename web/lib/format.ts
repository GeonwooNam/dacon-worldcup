export const fmt1 = (v: number | null | undefined) =>
  v === null || v === undefined ? "—" : v.toFixed(1);
export const fmt2 = (v: number | null | undefined) =>
  v === null || v === undefined ? "—" : v.toFixed(2);
export const pct = (v: number | null | undefined) =>
  v === null || v === undefined ? "—" : `${v.toFixed(0)}%`;

/** 초 → 경기 시계 "45'+2" 표기 없이 단순 분:초 */
export function clock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function minuteLabel(min: number): string {
  return `${min}'`;
}

/** 4231 → "4-2-3-1" */
export function formation(f: number | null | undefined): string {
  if (!f) return "—";
  return String(f).split("").join("-");
}

export function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length === 1 ? parts[0] : parts[parts.length - 1];
}
