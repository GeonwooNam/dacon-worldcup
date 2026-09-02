"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { TooltipProvider } from "@/components/Tooltip";
import { CompareView, A_COLOR, B_COLOR } from "@/components/player/CompareView";
import { PlayerPicker } from "@/components/player/PlayerPicker";
import { fetchPlayer } from "@/lib/fetch";
import type { Player, PlayersIndex } from "@/lib/types";

/** 자주 볼 만한 조합 — 첫 화면에서 한 번에 들어갈 수 있게. */
const PAIRS: [number, number][] = [
  [5503, 3009],     // 메시 · 음바페
  [5463, 5469],     // 모드리치 · 브로조비치
  [30714, 5463],    // 벨링엄 · 모드리치
  [33018, 3090],    // 그바르디올 · 오타멘디
];

/** 두 선수를 직접 골라 비교하는 독립 화면. 포지션 제한 없음. */
export function CompareClient({ meta }: { meta: PlayersIndex }) {
  const [idA, setIdA] = useState<number | null>(null);
  const [idB, setIdB] = useState<number | null>(null);
  const [a, setA] = useState<Player | null>(null);
  const [b, setB] = useState<Player | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const x = Number(q.get("a"));
    const y = Number(q.get("b"));
    if (Number.isFinite(x) && x) setIdA(x);
    if (Number.isFinite(y) && y) setIdB(y);
  }, []);

  useEffect(() => {
    const q = new URLSearchParams();
    if (idA) q.set("a", String(idA));
    if (idB) q.set("b", String(idB));
    const theme = document.documentElement.dataset.theme;
    if (theme) q.set("theme", theme);
    const s = q.toString();
    window.history.replaceState(null, "", s ? `?${s}` : window.location.pathname);
  }, [idA, idB]);

  useEffect(() => { load(idA, setA); }, [idA]);
  useEffect(() => { load(idB, setB); }, [idB]);

  const ranked = meta.players.filter((p) => p.min >= meta.min_minutes);
  // 두 선택기에 같은 목록을 두 번 띄우지 않는다. 각각 다른 추천을 준다.
  const suggestA = ranked.filter((p) => p.grp === "MF" || p.grp === "AM")
    .sort((x, y) => (y.ov ?? 0) - (x.ov ?? 0)).slice(0, 6);
  const suggestB = ranked.filter((p) => p.grp === "FW" || p.grp === "DF")
    .sort((x, y) => (y.ov ?? 0) - (x.ov ?? 0)).slice(0, 6);

  return (
    <TooltipProvider>
      <main className="mx-auto max-w-[1400px] px-4 pb-24 pt-8 sm:px-6">
        <Link href="/players/" className="eyebrow hover:text-ink-2">← 선수 {meta.n}명</Link>
        <h1 className="display mt-2 text-[clamp(1.9rem,4vw,2.75rem)] leading-none">선수 비교</h1>
        <p className="mt-3 max-w-[54ch] text-[15px] leading-relaxed text-ink-2">
          두 선수를 골라 역할과 기록을 나란히 본다. 포지션이 달라도 비교할 수 있고,
          그때는 <b className="text-ink-1">필드플레이어 전체</b>를 기준으로 백분위를 다시 낸다.
        </p>

        <div className="mt-6 grid items-start gap-4 sm:grid-cols-2">
          <PlayerPicker players={meta.players} value={idA} onChange={setIdA}
            label="선수 1" color={A_COLOR} suggest={suggestA} />
          <PlayerPicker players={meta.players} value={idB} onChange={setIdB}
            label="선수 2" color={B_COLOR} suggest={suggestB} />
        </div>

        {!a && !b && PAIRS.length > 0 && (
          <div className="mt-5">
            <p className="eyebrow mb-2">예시 비교</p>
            <ul className="flex flex-wrap gap-2">
              {PAIRS.map(([x, y]) => {
                const px = meta.players.find((p) => p.id === x);
                const py = meta.players.find((p) => p.id === y);
                if (!px || !py) return null;
                return (
                  <li key={`${x}-${y}`}>
                    <button onClick={() => { setIdA(x); setIdB(y); }}
                      className="rounded-sm px-2.5 py-1.5 text-[14px] text-ink-2 ring-1 ring-line transition-colors hover:bg-surface-1 hover:text-ink-1">
                      {px.nick ?? px.name} <span className="text-ink-3">대</span> {py.nick ?? py.name}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className="mt-8">
          {a && b ? (
            <CompareView a={a} b={b} meta={meta} />
          ) : (
            <p className="rounded-sm bg-surface-1 px-4 py-10 text-center text-[14px] text-ink-3 ring-1 ring-line">
              {(!a && !b) ? "두 선수를 고르면 비교가 나온다."
                : "나머지 한 명을 마저 고르면 된다."}
            </p>
          )}
        </div>
      </main>
    </TooltipProvider>
  );
}

function load(id: number | null, set: (p: Player | null) => void) {
  if (id === null) { set(null); return; }
  const ac = new AbortController();
  fetchPlayer(id, ac.signal).then(set).catch(() => {});
  return () => ac.abort();
}
