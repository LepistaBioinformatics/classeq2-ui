"use client";

import { useEffect, useState } from "react";
import { HiOutlineDesktopComputer, HiOutlineMoon, HiOutlineSun } from "react-icons/hi";
import { useI18n } from "@/i18n";

type Mode = "auto" | "light" | "dark";

const KEY = "classeq2-ui:theme";
const NEXT: Record<Mode, Mode> = { auto: "light", light: "dark", dark: "auto" };
const ICONS = { auto: HiOutlineDesktopComputer, light: HiOutlineSun, dark: HiOutlineMoon };

export function ThemeToggle() {
  const { t } = useI18n();
  const [mode, setMode] = useState<Mode>("auto");

  useEffect(() => {
    try {
      const stored = localStorage.getItem(KEY);
      if (stored === "light" || stored === "dark") setMode(stored);
    } catch {
      // Without storage the choice lasts for this visit.
    }
  }, []);

  useEffect(() => {
    if (mode !== "auto") return;
    const system = matchMedia("(prefers-color-scheme: dark)");
    const follow = () => document.documentElement.classList.toggle("dark", system.matches);
    system.addEventListener("change", follow);
    return () => system.removeEventListener("change", follow);
  }, [mode]);

  const change = () => {
    const next = NEXT[mode];
    setMode(next);
    const dark = next === "dark" || (next === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", dark);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // As above.
    }
  };

  const Icon = ICONS[mode];
  const label = t("shell.theme", { current: t(`shell.themes.${mode}`), next: t(`shell.themes.${NEXT[mode]}`) });
  return (
    <button type="button" aria-label={label} title={label} onClick={change} className="button-quiet p-2">
      <Icon aria-hidden className="h-5 w-5" />
    </button>
  );
}
