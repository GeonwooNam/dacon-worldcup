"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

interface TipState { x: number; y: number; content: ReactNode }
const Ctx = createContext<{
  show: (e: { clientX: number; clientY: number }, content: ReactNode) => void;
  hide: () => void;
}>({ show: () => {}, hide: () => {} });

export function useTooltip() {
  return useContext(Ctx);
}

export function TooltipProvider({ children }: { children: ReactNode }) {
  const [tip, setTip] = useState<TipState | null>(null);
  return (
    <Ctx.Provider
      value={{
        show: (e, content) => setTip({ x: e.clientX, y: e.clientY, content }),
        hide: () => setTip(null),
      }}
    >
      {children}
      {tip && (
        <div
          role="tooltip"
          className="pointer-events-none fixed z-50 max-w-[16rem] rounded-sm bg-surface-2 px-2.5 py-1.5 text-[13px] leading-snug shadow-lg ring-1 ring-line"
          style={{
            left: Math.min(tip.x + 12, (typeof window !== "undefined" ? window.innerWidth : 0) - 200),
            top: tip.y + 12,
          }}
        >
          {tip.content}
        </div>
      )}
    </Ctx.Provider>
  );
}
