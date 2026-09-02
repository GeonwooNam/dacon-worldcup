import { HEAT_NX, HEAT_NY, PITCH_X, PITCH_Y } from "@/lib/pitch";

/** 순차 램프는 단일 색상. '그 팀의 색'을 쓰고 7단으로 끊는다.
 *  (연속 알파는 단계가 안 읽힌다 — 램프는 읽히는 단위로 끊는 편이 낫다.)
 *
 *  값이 아니라 **분위수**로 단을 나눈다. 밀도장은 분포가 한쪽으로 심하게 쏠려 있어
 *  값 비례로 칠하면 대부분의 셀이 램프 최상단에 몰려 형태가 통째로 뭉갠다. */
const N_STEPS = 7;

/** 0이 아닌 값들의 분위수 경계. 각 셀은 자기가 속한 분위 단계로 칠해진다. */
function quantileBreaks(bins: number[], n = N_STEPS): number[] {
  const nz = bins.filter((v) => v > 0).sort((a, b) => a - b);
  if (!nz.length) return [];
  return Array.from({ length: n - 1 }, (_, i) =>
    nz[Math.min(nz.length - 1, Math.floor((nz.length * (i + 1)) / n))]);
}

function stepOf(v: number, breaks: number[]): number {
  let i = 0;
  while (i < breaks.length && v > breaks[i]) i++;
  return i;
}

/** 단계별 알파. 선형으로 올리면 분위수 특성상 셀의 1/7 이 최상단에 몰려 화면이 뭉갠다.
 *  하위 분위를 거의 투명하게 눌러야 '핵심 지역'의 형태가 드러난다. */
const ALPHA = [0.05, 0.09, 0.14, 0.21, 0.32, 0.46, 0.66];

export function HeatLayer({
  bins, color, nx = HEAT_NX, ny = HEAT_NY, scale = 1,
}: {
  bins: number[]; color: string;
  nx?: number; ny?: number; scale?: number;
}) {
  const breaks = quantileBreaks(bins);
  if (!breaks.length) return null;
  const cw = PITCH_X / nx;
  const ch = PITCH_Y / ny;
  return (
    <g aria-hidden>
      {bins.map((v, i) => {
        if (!v) return null;
        const alpha = ALPHA[stepOf(v, breaks)] * scale;
        return (
          <rect
            key={i}
            x={(i % nx) * cw} y={((i / nx) | 0) * ch}
            width={cw + 0.02} height={ch + 0.02}
            fill={color} opacity={alpha}
          />
        );
      })}
    </g>
  );
}

export function HeatLegend({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="eyebrow">{label}</span>
      <div className="flex" role="img" aria-label={`${label} 범례 — 왼쪽이 낮고 오른쪽이 높다`}>
        {Array.from({ length: N_STEPS }, (_, i) => (
          <span
            key={i}
            className="block h-2 w-4"
            style={{ background: color, opacity: ALPHA[i] }}
          />
        ))}
      </div>
      <span className="text-[12px] text-ink-3">낮음 → 높음 (분위수 7단)</span>
    </div>
  );
}
