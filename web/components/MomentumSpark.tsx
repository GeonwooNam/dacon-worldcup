/** 경기 목록의 미니 모멘텀 — 발산 면적, 축 없음. */
export function MomentumSpark({ mom }: { mom: number[] }) {
  const W = 100, H = 20, mid = H / 2;
  const build = (sign: 1 | -1) => {
    let d = `M 0 ${mid}`;
    mom.forEach((v, i) => {
      const c = sign > 0 ? Math.max(0, v) : Math.min(0, v);
      d += ` L ${((i / (mom.length - 1)) * W).toFixed(1)} ${(mid - c * (mid - 1)).toFixed(1)}`;
    });
    return d + ` L ${W} ${mid} Z`;
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden className="shrink-0">
      <path d={build(1)} fill="var(--home)" opacity={0.7} />
      <path d={build(-1)} fill="var(--away)" opacity={0.7} />
      <line x1={0} x2={W} y1={mid} y2={mid} stroke="var(--line-strong)" strokeWidth={0.5} />
    </svg>
  );
}
