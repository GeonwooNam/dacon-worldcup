/** 크로스필터 검증 — 브라우저 없이 실제 데이터로 확인한다.
 *  실행:  npx esbuild scripts/verify-crossfilter.ts --bundle --platform=node --format=esm \
 *           --outfile=.tmp/verify.mjs && node .tmp/verify.mjs
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  indicesInRange, metricsForRange, passNetwork, shotsInRange, zoneFlow,
} from "../lib/analysis";
import { Frames } from "../lib/frames";
import { framesInTimeRange, observationCoverage, occupancy, shapeStats } from "../lib/shape";
import type { EventsFile, Summary } from "../lib/types";

const DATA = path.join(process.cwd(), "public", "data");
const MID = 3869685;

const ev = JSON.parse(readFileSync(path.join(DATA, `match/${MID}/events.json`), "utf8")) as EventsFile;
const summary = JSON.parse(readFileSync(path.join(DATA, `match/${MID}/summary.json`), "utf8")) as Summary;
const buf = readFileSync(path.join(DATA, `match/${MID}/frames.bin`));
const frames = new Frames(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);

const ranges: [string, { t0: number; t1: number }][] = [
  ["경기 전체", { t0: 0, t1: 130 * 60 }],
  ["전반 0-45", { t0: 0, t1: 45 * 60 + 59 }],
  ["30-40 디마리아 골", { t0: 30 * 60, t1: 40 * 60 + 59 }],
  ["70-85 프랑스 반격", { t0: 70 * 60, t1: 85 * 60 + 59 }],
];

console.log("[구간별 재계산] 브러시가 실제로 지표를 바꾸는지");
for (const [label, r] of ranges) {
  const idx = indicesInRange(ev, r);
  const [h, a] = metricsForRange(ev, idx);
  const list = framesInTimeRange(frames, ev, r);
  const sh = shapeStats(frames, list, 0);
  const sa = shapeStats(frames, list, 1);
  const occH = occupancy(frames, list, 0);
  console.log(
    `  ${label.padEnd(18)} 이벤트 ${String(idx.length).padStart(4)} · ` +
    `점유 ${h.possession.toFixed(1)}/${a.possession.toFixed(1)} · ` +
    `틸트 ${h.fieldTilt.toFixed(1)}/${a.fieldTilt.toFixed(1)} · ` +
    `xG ${h.xg.toFixed(2)}/${a.xg.toFixed(2)} · 슛 ${h.shots}/${a.shots} · ` +
    `라인 ${sh.lineHeight?.toFixed(1) ?? "—"}/${sa.lineHeight?.toFixed(1) ?? "—"}m · ` +
    `프레임 ${list.length} 가시 ${occH.visiblePerFrame.toFixed(1)}/11 · ` +
    `관측 ${(observationCoverage(frames, list) * 100).toFixed(0)}%`,
  );
}

const idxAll = indicesInRange(ev, { t0: 0, t1: 130 * 60 });
const [H, A] = metricsForRange(ev, idxAll);
const t0 = summary.totals["0"];
const t1 = summary.totals["1"];
const near = (x: number, y: number, tol: number) => Math.abs(x - y) <= tol;

console.log("\n[대조] 클라이언트 계산 vs 파이썬 전처리(summary.json)");
const checks: [string, boolean, string][] = [
  ["골", H.goals === t0.goals && A.goals === t1.goals, `${H.goals}/${A.goals} vs ${t0.goals}/${t1.goals}`],
  ["슛", H.shots === t0.shots && A.shots === t1.shots, `${H.shots}/${A.shots} vs ${t0.shots}/${t1.shots}`],
  ["xG", near(H.xg, t0.xg, 0.01) && near(A.xg, t1.xg, 0.01), `${H.xg}/${A.xg} vs ${t0.xg}/${t1.xg}`],
  ["점유율", near(H.possession, t0.possession, 0.2), `${H.possession.toFixed(1)} vs ${t0.possession}`],
  ["필드틸트", near(H.fieldTilt, t0.field_tilt, 0.2), `${H.fieldTilt.toFixed(1)} vs ${t0.field_tilt}`],
  ["패스", H.passes === t0.passes, `${H.passes} vs ${t0.passes}`],
  ["전진패스", H.progPasses === t0.prog_passes, `${H.progPasses} vs ${t0.prog_passes}`],
  ["박스진입", H.boxEntries === (t0.box_passes ?? 0) + ((t0.box_carries as number) ?? 0), `${H.boxEntries} vs ${t0.box_passes}(패스)+${t0.box_carries}(캐리)`],
];
let bad = 0;
for (const [n, ok, detail] of checks) {
  if (!ok) bad++;
  console.log(`  ${ok ? "일치  " : "불일치"} ${n.padEnd(8)} ${detail}`);
}

const net = passNetwork(ev, idxAll, 0);
console.log(`\n패스 네트워크 노드 ${net.nodes.length} · 엣지 ${net.edges.length} (최다 ${net.maxEdge}회)`);
console.log(`슛맵 ${shotsInRange(ev, idxAll).length}개 · 존 흐름 합 ${zoneFlow(ev, idxAll, 0).reduce((a, b) => a + b, 0)}`);
console.log(bad === 0 ? "\n==> 전부 일치" : `\n==> 불일치 ${bad}건`);
process.exit(bad === 0 ? 0 : 1);
