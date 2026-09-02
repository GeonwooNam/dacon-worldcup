"use client";

import { useEffect, useState } from "react";

type Theme = "dark" | "light";

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    const saved = (localStorage.getItem("mf-theme") as Theme | null) ?? null;
    const initial: Theme =
      saved ?? (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
    setTheme(initial);
  }, []);

  const apply = (next: Theme) => {
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("mf-theme", next); } catch { /* 사생활 보호 모드 */ }
  };

  return (
    <button
      type="button"
      onClick={() => apply(theme === "light" ? "dark" : "light")}
      className="eyebrow rounded-sm px-2 py-1 hover:text-ink-2"
      aria-label={`${theme === "light" ? "어두운" : "밝은"} 화면으로 전환`}
    >
      {theme === "light" ? "다크" : "라이트"}
    </button>
  );
}
