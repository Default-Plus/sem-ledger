"use client";

import { useCallback, useEffect, useState } from "react";

export type ThemeMode = "light" | "dark";
export type PaletteId = "ink" | "warm" | "ad3" | "mono";

export interface PalettePresetMeta {
  id: PaletteId;
  name: string;
  description: string;
  swatches: [string, string];
}

export const PALETTE_PRESETS: readonly PalettePresetMeta[] = [
  {
    id: "ink",
    name: "트루 뉴트럴 잉크",
    description: "푸른끼 없는 순수 무채색 + 코발트 포인트",
    swatches: ["#0B0B0D", "#2F6BFF"],
  },
  {
    id: "warm",
    name: "웜 에스프레소",
    description: "따뜻한 차콜·미색 종이 + 테라코타 포인트",
    swatches: ["#151412", "#D97757"],
  },
  {
    id: "ad3",
    name: "AD3 그라파이트",
    description: "Sem 아이콘의 그라파이트·코발트·민트",
    swatches: ["#0E1012", "#10B981"],
  },
  {
    id: "mono",
    name: "스위스 모노크롬",
    description: "극단적 흑백 반전 + 절제된 시맨틱 그린",
    swatches: ["#09090B", "#E4E4E7"],
  },
] as const;

const VALID_PALETTES = new Set<string>(["ink", "warm", "ad3", "mono"]);

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [palette, setPaletteState] = useState<PaletteId>("ink");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);

    const storedTheme = window.localStorage.getItem("sem-ledger-theme");
    if (storedTheme === "light" || storedTheme === "dark") {
      setTheme(storedTheme);
      document.documentElement.classList.toggle("dark", storedTheme === "dark");
    } else {
      const prefersDark = window.matchMedia(
        "(prefers-color-scheme: dark)"
      ).matches;
      const initial: ThemeMode = prefersDark ? "dark" : "light";
      setTheme(initial);
      document.documentElement.classList.toggle("dark", initial === "dark");
    }

    const storedPalette = window.localStorage.getItem("sem-ledger-palette");
    const resolvedPalette: PaletteId =
      storedPalette && VALID_PALETTES.has(storedPalette)
        ? (storedPalette as PaletteId)
        : "ink";
    setPaletteState(resolvedPalette);
    document.documentElement.dataset.palette = resolvedPalette;
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === "dark" ? "light" : "dark";
      window.localStorage.setItem("sem-ledger-theme", next);
      document.documentElement.classList.toggle("dark", next === "dark");
      return next;
    });
  }, []);

  const setPalette = useCallback((next: PaletteId) => {
    setPaletteState(next);
    window.localStorage.setItem("sem-ledger-palette", next);
    document.documentElement.dataset.palette = next;
  }, []);

  return { theme, toggleTheme, palette, setPalette, mounted };
}
