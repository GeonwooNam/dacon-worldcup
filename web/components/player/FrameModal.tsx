"use client";

import { useEffect, useRef, useState } from "react";
import { AttackArrow, PitchLines } from "@/components/Pitch";
import { Frames, loadFrames } from "@/lib/frames";
import { PITCH_X, PITCH_Y } from "@/lib/pitch";
import { STAGE_KO } from "@/lib/labels";
import type { PlayerMatch } from "@/lib/types";

export interface FramePick {
  /** matches[] 인덱스 */
  mi: number;
  /** events.json 행 번호 */
  eventIndex: number;
  /** 그 선수가 서 있던 자리 (매치 프레임) */
  minute: number;
  between: boolean;
  opp3m: number;
}

/** 수신 순간의 360 스냅샷.
 *  선수 페이지 좌표는 '그 팀이 좌→우'로 통일돼 있지만 frames.bin 은 매치 프레임이므로
 *  원정 경기였다면 180° 돌려서 그린다 — 그래야 페이지의 다른 그림과 방향이 맞는다. */
export function FrameModal({
  pick, match, teamName, color, oppColor, playerName, onClose,
}: {
  pick: FramePick;
  match: PlayerMatch;
  teamName: string;
  color: string;
  oppColor: string;
  playerName: string;
  onClose: () => void;
}) {
  const [frames, setFrames] = useState<Frames | null>(null);
  const [err, setErr] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const ac = new AbortController();
    setErr(false);
    loadFrames(match.m, ac.signal)
      .then((f) => { setFrames(f); setErr(false); })
      .catch((e) => { if (e?.name !== "AbortError") setErr(true); });
    return () => ac.abort();
  }, [match.m]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const frame = frames?.frameForEvent(pick.eventIndex);
  const flip = match.side === 1;           // 원정이면 매치 프레임을 뒤집어야 '좌→우 공격'이 된다
  const fx = (x: number) => (flip ? PITCH_X - x : x);
  const fy = (y: number) => (flip ? PITCH_Y - y : y);
  const pad = 6;

  return (
    <div
      role="dialog" aria-modal="true" aria-label={`${pick.minute}분 수신 순간의 선수 배치`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-surface-0/85 p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-[860px] rounded-sm bg-surface-1 p-4 shadow-2xl ring-1 ring-line-strong">
        <header className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <div>
            <h2 className="display text-[19px]">
              {pick.minute}′ <span style={{ color }}>{playerName}</span> 수신
            </h2>
            <p className="num mt-0.5 text-[13px] text-ink-3">
              {teamName} vs {match.opp} · {STAGE_KO[match.stage] ?? match.stage} · {match.date}
              {" · "}
              {pick.between ? "라인 사이" : "일반"} 수신
              {pick.opp3m >= 0 ? ` · 3m 내 상대 ${pick.opp3m}명` : " · 압박 정보 없음"}
            </p>
          </div>
          <button ref={closeRef} onClick={onClose}
            className="rounded-sm px-2.5 py-1 text-[14px] text-ink-2 ring-1 ring-line hover:text-ink-1">
            닫기 (Esc)
          </button>
        </header>

        {err && !frames && (
          <p className="py-16 text-center text-[14px] text-ink-3">360 데이터를 불러오지 못했다.</p>
        )}
        {!frames && !err && <p className="eyebrow animate-pulse py-16 text-center">불러오는 중</p>}

        {frames && !frame && (
          <p className="py-16 text-center text-[14px] text-ink-3">
            이 수신 순간에는 360 프레임이 없다. 카메라가 담지 못한 장면이다.
          </p>
        )}

        {frames && frame && (
          <>
            <svg
              viewBox={`${-pad} ${-pad} ${PITCH_X + pad * 2} ${PITCH_Y + pad * 2}`}
              className="block w-full" role="img"
              aria-label={`${teamName} 선수와 ${match.opp} 선수의 위치`}
            >
              <PitchLines pad={pad} />
              {/* 원정 경기도 위에서 뒤집어 그리므로 공격 방향은 항상 오른쪽이다 */}
              <AttackArrow color={color} label={`${teamName} 공격`} />
              {(() => {
                const area = frames.area(frame);
                return area.length >= 3 ? (
                  <polygon points={area.map(([x, y]) => `${fx(x)},${fy(y)}`).join(" ")}
                    fill="var(--ink-1)" opacity={0.05}
                    stroke="var(--line-strong)" strokeWidth={0.3} strokeDasharray="2 1.8" />
                ) : null;
              })()}
              {frames.players(frame).map((p, i) => {
                // 매치 프레임의 home 플래그를 '이 선수 팀인가'로 환산
                const mine = p.home === (match.side === 0);
                return (
                  <g key={i}>
                    <circle cx={fx(p.x)} cy={fy(p.y)} r={p.actor ? 2.1 : 1.5}
                      fill={mine ? color : oppColor}
                      opacity={p.actor ? 1 : mine ? 0.85 : 0.6}
                      stroke={p.actor ? "var(--ink-1)" : "none"} strokeWidth={0.45} />
                    {p.actor && (
                      <circle cx={fx(p.x)} cy={fy(p.y)} r={3.6} fill="none"
                        stroke="var(--ink-1)" strokeWidth={0.35} opacity={0.8} />
                    )}
                  </g>
                );
              })}
            </svg>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-3">
              <Legend color={color} label={teamName} />
              <Legend color={oppColor} label={match.opp} />
              <span className="flex items-center gap-1.5">
                <svg width="16" height="16" aria-hidden>
                  <circle cx="8" cy="8" r="3" fill={color} stroke="var(--ink-1)" strokeWidth="1" />
                  <circle cx="8" cy="8" r="6" fill="none" stroke="var(--ink-1)" strokeWidth="0.8" />
                </svg>
                {playerName}
              </span>
              <span>공격 방향 →</span>
              <span>점선 = 카메라 관측 범위 · 밖의 선수는 데이터에 없다</span>
              <span className="num">{frames.players(frame).length}명 관측</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} aria-hidden />
      {label}
    </span>
  );
}
