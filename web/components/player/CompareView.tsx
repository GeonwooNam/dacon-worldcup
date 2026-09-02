"use client";

import Link from "next/link";
import { Radar } from "@/components/player/Radar";
import { Sonar } from "@/components/player/Sonar";
import { posAbbr } from "@/lib/positions";
import type { Player, PlayersMeta } from "@/lib/types";

export const A_COLOR = "var(--away)";
export const B_COLOR = "var(--home)";

/** 두 선수 비교 본문. 선수 페이지의 비교 섹션과 /compare 가 같이 쓴다. */
export function CompareView({
  a, b, meta,
}: {
  a: Player; b: Player; meta: PlayersMeta;
}) {
  const nameA = a.nick ?? a.name;
  const nameB = b.nick ?? b.name;
  const sameGroup = a.group === b.group;
  const hasGK = a.group === "GK" || b.group === "GK";

  // 포지션군이 다르면 군 백분위를 겹칠 수 없다 — 기준 집단이 서로 달라 비교가 성립하지 않는다.
  const pctA = sameGroup ? a.pct : a.pct_all;
  const pctB = sameGroup ? b.pct : b.pct_all;
  const refLabel = sameGroup
    ? `${meta.groups[a.group]} ${meta.group_n[a.group]}명`
    : `필드플레이어 ${meta.outfield_n}명`;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <PlayerName p={a} color={A_COLOR} />
        <span className="text-ink-3">대</span>
        <PlayerName p={b} color={B_COLOR} link />
      </header>

      {hasGK && !sameGroup && (
        <p className="rounded-sm bg-surface-1 px-3 py-2 text-[13px] leading-relaxed text-ink-2 ring-1 ring-line">
          한쪽이 골키퍼다. 필드플레이어와는 재는 행동 자체가 달라 백분위 비교는 뜻이 약하다.
          아래 기본 통계만 참고할 것.
        </p>
      )}

      {pctA && pctB ? (
        <>
          {!sameGroup && (
            <p className="text-[13px] leading-relaxed text-ink-3">
              포지션군이 달라({meta.groups[a.group]} · {meta.groups[b.group]})
              <b className="text-ink-2"> 필드플레이어 전체</b>를 기준으로 백분위를 다시 냈다.
              같은 군끼리 비교할 때와 값이 다르게 보이는 것은 기준 집단이 바뀌었기 때문이다.
            </p>
          )}
          <div className="grid gap-6 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
            <div className="rounded-sm bg-surface-1 p-3 ring-1 ring-line">
              <Radar axes={meta.radar} reference={refLabel}
                series={[
                  { name: nameA, pct: pctA, color: A_COLOR },
                  { name: nameB, pct: pctB, color: B_COLOR },
                ]} />
            </div>
            <div className="rounded-sm bg-surface-1 p-3 ring-1 ring-line">
              <DivergingBars a={a} b={b} pctA={pctA} pctB={pctB} axes={meta.radar}
                nameA={nameA} nameB={nameB} refLabel={refLabel} />
            </div>
          </div>
        </>
      ) : (
        <p className="text-[14px] text-ink-3">
          한쪽이 출전 {meta.min_minutes}분 미만이라 백분위를 낼 수 없다. 기본 통계만 비교한다.
        </p>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="rounded-sm bg-surface-1 p-4 ring-1 ring-line" aria-label="기본 통계">
          <h3 className="eyebrow mb-3">기본 통계 · 대회 누적</h3>
          <BasicStats a={a} b={b} nameA={nameA} nameB={nameB} />
        </section>

        <section aria-label="패스 소나">
          <h3 className="eyebrow mb-3">패스 소나</h3>
          <div className="grid grid-cols-2 gap-3">
            {[{ p: a, name: nameA, color: A_COLOR }, { p: b, name: nameB, color: B_COLOR }].map(
              ({ p, name, color }) => (
                <figure key={p.id} className="rounded-sm bg-surface-1 p-3 ring-1 ring-line">
                  <figcaption className="mb-1 truncate text-[14px]" style={{ color }}>{name}</figcaption>
                  {p.sonar.length
                    ? <Sonar cells={p.sonar} color={color} />
                    : <p className="py-10 text-center text-[13px] text-ink-3">패스 기록 없음</p>}
                </figure>
              ),
            )}
          </div>
          <p className="mt-2 text-[12px] leading-relaxed text-ink-3">
            겹치지 않고 나란히 둔다. 부채꼴이 포개지면 어느 방향이 누구 것인지 읽히지 않는다.
          </p>
        </section>
      </div>
    </div>
  );
}

function PlayerName({ p, color, link }: { p: Player; color: string; link?: boolean }) {
  const body = (
    <span>
      <span className="display text-[19px]" style={{ color }}>{p.nick ?? p.name}</span>
      <span className="num ml-2 text-[12px] text-ink-3">
        {p.team} · {posAbbr(p.pos[0]?.[0])} · {p.totals.minutes.toFixed(0)}분
      </span>
    </span>
  );
  return link ? <Link href={`/player/${p.id}/`}>{body}</Link> : body;
}

/** 중앙에서 양쪽으로 갈라지는 막대 — 어느 쪽이 얼마나 앞서는지가 한눈에 보인다. */
function DivergingBars({
  a, b, pctA, pctB, axes, nameA, nameB, refLabel,
}: {
  a: Player; b: Player;
  pctA: Record<string, number>; pctB: Record<string, number>;
  axes: { key: string; label: string }[];
  nameA: string; nameB: string; refLabel: string;
}) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between text-[13px]">
        <span style={{ color: A_COLOR }}>{nameA}</span>
        <span className="eyebrow">90분당 · 막대는 {refLabel} 백분위</span>
        <span style={{ color: B_COLOR }}>{nameB}</span>
      </div>
      <ul className="space-y-2.5">
        {axes.map((ax) => {
          const va = a.per90[ax.key] ?? 0;
          const vb = b.per90[ax.key] ?? 0;
          const pa = pctA[ax.key] ?? 0;
          const pb = pctB[ax.key] ?? 0;
          return (
            <li key={ax.key}
              className="grid items-center gap-x-2"
              style={{ gridTemplateColumns: "3.2rem minmax(0,1fr) 3.2rem" }}>
              <span className="num text-right text-[13px]" style={{ color: A_COLOR }}>
                {va.toFixed(1)}
              </span>
              <div>
                <p className="mb-1 text-center text-[12px] text-ink-3">{ax.label}</p>
                <div className="flex h-[7px] items-stretch gap-[2px]">
                  <div className="flex flex-1 justify-end">
                    <span className="block rounded-l-[2px]"
                      style={{ width: `${pa}%`, background: A_COLOR }} />
                  </div>
                  <div className="flex flex-1 justify-start">
                    <span className="block rounded-r-[2px]"
                      style={{ width: `${pb}%`, background: B_COLOR }} />
                  </div>
                </div>
              </div>
              <span className="num text-left text-[13px]" style={{ color: B_COLOR }}>
                {vb.toFixed(1)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const BASIC: { key: string; label: string; d?: number }[] = [
  { key: "goals", label: "골" },
  { key: "assists", label: "어시스트" },
  { key: "xg", label: "xG", d: 2 },
  { key: "np_xg", label: "논페널티 xG", d: 2 },
  { key: "shots", label: "슛" },
  { key: "shots_on", label: "유효슛" },
  { key: "key_passes", label: "키패스" },
  { key: "passes", label: "패스" },
  { key: "prog_passes", label: "전진 패스" },
  { key: "carries", label: "캐리" },
  { key: "prog_carries", label: "전진 캐리" },
  { key: "receptions_bl", label: "라인 사이 수신" },
  { key: "duels", label: "듀얼" },
  { key: "recoveries", label: "볼 회수" },
];

function BasicStats({
  a, b, nameA, nameB,
}: { a: Player; b: Player; nameA: string; nameB: string }) {
  const passPct = (p: Player) => (p.totals.passes
    ? (100 * p.totals.passes_ok) / p.totals.passes : null);

  const rows = [
    ...BASIC.map((s) => ({
      label: s.label,
      va: a.totals[s.key] ?? 0,
      vb: b.totals[s.key] ?? 0,
      fmt: (v: number) => v.toFixed(s.d ?? 0),
    })),
    {
      label: "패스 성공률",
      va: passPct(a) ?? 0, vb: passPct(b) ?? 0,
      fmt: (v: number) => `${v.toFixed(0)}%`,
    },
  ];
  const half = Math.ceil(rows.length / 2);

  return (
    <div>
      {/* 14행을 한 줄로 세우면 세로로만 길어져 옆 칸이 비어 보인다. 두 열로 접되,
          열마다 이름을 다시 적는다 — 헤더가 하나뿐이면 오른쪽 열의 왼쪽 숫자가 누구 것인지 모호해진다. */}
      <div className="grid gap-x-6 sm:grid-cols-2">
        {[rows.slice(0, half), rows.slice(half)].map((chunk, ci) => (
          <ul key={ci}>
            <li className="flex items-baseline justify-between gap-2 border-b border-line pb-1.5 text-[12px]">
              <span className="truncate" style={{ color: A_COLOR }}>{nameA}</span>
              <span className="truncate text-right" style={{ color: B_COLOR }}>{nameB}</span>
            </li>
            {chunk.map((r) => (
              <li key={r.label}
                className="grid items-baseline border-b border-line/60 py-[5px]"
                style={{ gridTemplateColumns: "3.4rem minmax(0,1fr) 3.4rem" }}>
                <span className="num text-right text-[13px]"
                  style={{ opacity: r.va >= r.vb ? 1 : 0.5 }}>
                  {r.fmt(r.va)}
                </span>
                <span className="truncate px-2 text-center text-[12px] text-ink-3">{r.label}</span>
                <span className="num text-left text-[13px]"
                  style={{ opacity: r.vb >= r.va ? 1 : 0.5 }}>
                  {r.fmt(r.vb)}
                </span>
              </li>
            ))}
          </ul>
        ))}
      </div>
      <p className="mt-2 text-[12px] text-ink-3">진한 쪽이 앞선 값</p>
    </div>
  );
}
