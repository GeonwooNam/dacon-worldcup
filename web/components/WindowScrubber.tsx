"use client";

import { useEffect, useRef, useState } from "react";
import type { Range } from "@/lib/analysis";

/** 구간 스크러버 — 고정 폭 창을 경기 위로 밀면서 지표 변화를 애니메이션으로 본다.
 *
 *  전역 구간(range)을 직접 움직인다. 패널마다 따로 상태를 두지 않는 이유:
 *  그러면 리본 선택과 오른쪽 지표가 패널과 어긋나 "지금 무엇을 보고 있는지"가 흐려진다.
 */

/** 패스 네트워크는 5분 창이면 패스가 30개 안팎이라 그물이 성기다. 20·30분까지 연다. */
export const WINDOW_MINUTES = [5, 10, 15, 20, 30] as const;
export const SPEEDS = [1, 1.25, 1.5, 1.75, 2] as const;

export const DEFAULT_WINDOW = 10;
const BASE_TICK_MS = 900;
const STEP_MIN = 1;

export function WindowScrubber({
  endMin, windowMin, range, playing, speed,
  onWindow, onRange, onPlaying, onSpeed,
}: {
  endMin: number;
  /** 0 = 경기 전체 */
  windowMin: number;
  range: Range;
  playing: boolean;
  speed: number;
  onWindow: (w: number) => void;
  onRange: (r: Range) => void;
  onPlaying: (p: boolean) => void;
  onSpeed: (s: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pendingWindow, setPendingWindow] = useState(DEFAULT_WINDOW);
  const popRef = useRef<HTMLDivElement>(null);

  const active = windowMin > 0;
  const startMin = Math.floor(range.t0 / 60);
  const maxStart = Math.max(0, endMin - windowMin);

  useEffect(() => {
    if (!playing || !active) return;
    const id = window.setInterval(() => {
      const next = startMin + STEP_MIN;
      if (next > maxStart) onRange({ t0: 0, t1: windowMin * 60 + 59 });
      else onRange({ t0: next * 60, t1: (next + windowMin) * 60 + 59 });
    }, BASE_TICK_MS / speed);
    return () => window.clearInterval(id);
  }, [playing, active, windowMin, startMin, maxStart, speed, onRange]);

  /** 스페이스바로 재생/정지.
   *  입력 요소나 버튼에 포커스가 있으면 가로채지 않는다 — 스페이스는 그쪽의 기본 동작이고,
   *  빼앗으면 키보드만 쓰는 사용자가 버튼을 누를 수 없게 된다. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.key !== " ") return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A", "SUMMARY"].includes(el.tagName))) return;
      e.preventDefault();          // 페이지 스크롤 방지
      togglePlayRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const applyWindow = (w: number) => {
    setPendingWindow(w);
    onWindow(w);
    const s = Math.min(startMin, Math.max(0, endMin - w));
    onRange({ t0: s * 60, t1: (s + w) * 60 + 59 });
  };

  const toggleFull = () => {
    onPlaying(false);
    if (active) {
      onWindow(0);
      onRange({ t0: 0, t1: endMin * 60 + 59 });
    } else {
      applyWindow(pendingWindow);
    }
  };

  const togglePlay = () => {
    if (!active) applyWindow(pendingWindow);
    onPlaying(!playing);
  };

  // 키 핸들러는 한 번만 등록하고 최신 togglePlay 를 참조한다
  const togglePlayRef = useRef(togglePlay);
  togglePlayRef.current = togglePlay;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <button
        type="button"
        onClick={toggleFull}
        aria-pressed={!active}
        className={`rounded-sm px-2.5 py-1 text-[13px] transition-colors ${
          !active ? "bg-surface-2 text-ink-1 ring-1 ring-line-strong" : "text-ink-3 hover:text-ink-2"
        }`}
      >
        경기 전체
      </button>

      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? "재생 멈춤 (스페이스바)" : "구간 재생 (스페이스바)"}
        title={playing ? "멈춤 · 스페이스바" : "재생 · 스페이스바"}
        className="flex h-7 w-7 items-center justify-center rounded-sm text-ink-2 ring-1 ring-line hover:text-ink-1"
      >
        <svg width="11" height="12" viewBox="0 0 11 12" aria-hidden fill="currentColor">
          {playing
            ? <><rect x="1" y="1" width="3" height="10" /><rect x="7" y="1" width="3" height="10" /></>
            : <path d="M1 1 L10 6 L1 11 Z" />}
        </svg>
      </button>

      <div className="relative" ref={popRef}>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label="구간 길이와 재생 속도 설정"
          className="flex h-7 items-center gap-1.5 rounded-sm px-2 text-ink-2 ring-1 ring-line hover:text-ink-1"
        >
          <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden fill="currentColor">
            <path d="M8 5.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6Zm0 4.2a1.4 1.4 0 1 1 0-2.8 1.4 1.4 0 0 1 0 2.8Z" />
            <path d="M13.6 8c0-.3 0-.6-.1-.9l1.3-1-1.4-2.4-1.5.6a5.6 5.6 0 0 0-1.6-.9L10 1.8H7.2L7 3.4c-.6.2-1.1.5-1.6.9l-1.5-.6-1.4 2.4 1.3 1a5.7 5.7 0 0 0 0 1.8l-1.3 1 1.4 2.4 1.5-.6c.5.4 1 .7 1.6.9l.2 1.6h2.8l.2-1.6c.6-.2 1.1-.5 1.6-.9l1.5.6 1.4-2.4-1.3-1c.1-.3.1-.6.1-.9Z" opacity="0.45" />
          </svg>
          <span className="num text-[12px]">{active ? `${windowMin}분` : `${pendingWindow}분`} · {speed}×</span>
        </button>

        {open && (
          <div className="absolute left-0 top-9 z-30 w-[292px] rounded-sm bg-surface-2 p-3 shadow-lg ring-1 ring-line">
            <p className="eyebrow mb-1.5">구간 길이</p>
            <div className="mb-3 grid grid-cols-5 gap-1">
              {WINDOW_MINUTES.map((w) => (
                <button
                  key={w}
                  onClick={() => applyWindow(w)}
                  aria-pressed={active && windowMin === w}
                  className={`rounded-sm px-1 py-1 text-center text-[13px] transition-colors ${
                    active && windowMin === w
                      ? "bg-surface-1 text-ink-1 ring-1 ring-line-strong"
                      : "text-ink-3 hover:text-ink-2"
                  }`}
                >
                  {w}분
                </button>
              ))}
            </div>
            <p className="eyebrow mb-1.5">재생 속도</p>
            <div className="grid grid-cols-5 gap-1">
              {SPEEDS.map((sp) => (
                <button
                  key={sp}
                  onClick={() => onSpeed(sp)}
                  aria-pressed={speed === sp}
                  className={`num rounded-sm px-1 py-1 text-center text-[13px] transition-colors ${
                    speed === sp
                      ? "bg-surface-1 text-ink-1 ring-1 ring-line-strong"
                      : "text-ink-3 hover:text-ink-2"
                  }`}
                >
                  {sp}×
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {active && (
        <>
          <label className="flex min-w-[160px] flex-1 items-center gap-2">
            <span className="sr-only">구간 시작 분</span>
            <input
              type="range" min={0} max={maxStart} step={STEP_MIN}
              value={Math.min(startMin, maxStart)}
              onChange={(e) => {
                const s = Number(e.target.value);
                onPlaying(false);
                onRange({ t0: s * 60, t1: (s + windowMin) * 60 + 59 });
              }}
              className="h-1 w-full accent-[var(--away)]"
            />
          </label>
          <span className="num shrink-0 text-[13px] text-ink-2">
            {startMin}′–{Math.min(startMin + windowMin, endMin)}′
          </span>
        </>
      )}
    </div>
  );
}
