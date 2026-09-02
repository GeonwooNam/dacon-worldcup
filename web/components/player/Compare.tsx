"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CompareView, B_COLOR } from "@/components/player/CompareView";
import { PlayerPicker } from "@/components/player/PlayerPicker";
import { fetchPlayer, fetchPlayersIndex } from "@/lib/fetch";
import type { Player, PlayerRow, PlayersMeta } from "@/lib/types";

/** 선수 페이지 안의 비교 섹션. 전 선수 검색을 지원하되
 *  기본 후보는 같은 포지션군 상위로 둔다 — 대개는 같은 역할끼리 보고 싶어 한다. */
export function Compare({ base, meta }: { base: Player; meta: PlayersMeta }) {
  const [pickedId, setPickedId] = useState<number | null>(null);
  /** 명단 681명(157KB)은 페이지에 박지 않고 여기서 한 번만 받는다.
   *  681개 선수 페이지 HTML 에 같은 배열을 복제하면 산출물이 200MB 넘게 불어난다. */
  const [roster, setRoster] = useState<PlayerRow[]>([]);
  const [other, setOther] = useState<Player | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const ac = new AbortController();
    fetchPlayersIndex(ac.signal).then((idx) => setRoster(idx.players)).catch(() => {});
    return () => ac.abort();
  }, []);

  useEffect(() => {
    if (pickedId === null) { setOther(null); return; }
    const ac = new AbortController();
    setLoading(true);
    fetchPlayer(pickedId, ac.signal)
      .then((p) => { setOther(p); setLoading(false); })
      .catch(() => setLoading(false));
    return () => ac.abort();
  }, [pickedId]);

  const samePos = roster
    .filter((p) => p.id !== base.id && p.grp === base.group && p.min >= meta.min_minutes)
    .sort((x, y) => (y.ov ?? 0) - (x.ov ?? 0));

  return (
    <section className="mt-10 border-t border-line pt-8" aria-label="선수 비교">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="display text-[22px]">선수 비교</h2>
        <Link href="/compare/" className="text-[14px] text-ink-3 hover:text-ink-2">
          두 선수 직접 고르기 →
        </Link>
      </div>
      <p className="mt-2 max-w-[58ch] text-[14px] leading-relaxed text-ink-2">
        추천은 같은 {meta.groups[base.group]} 중 관여 지수 상위다.
        팀·포지션으로 좁히거나 이름을 검색하면 포지션과 무관하게 누구든 고를 수 있다.
      </p>

      <div className="mt-4">
        <PlayerPicker players={roster} value={pickedId} onChange={setPickedId}
          label="비교 상대" color={B_COLOR} suggest={samePos.slice(0, 8)} />
      </div>

      {loading && <p className="eyebrow mt-6 animate-pulse">불러오는 중</p>}
      {other && <div className="mt-6"><CompareView a={base} b={other} meta={meta} /></div>}
    </section>
  );
}
