"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { MoonIcon, SunIcon } from "lucide-react";
import { useI18n } from "locales/client";

import { Button } from "@/components/ui/button";

export function ThemeToggle() {
  const t = useI18n();
  const { setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return (
      <div className="tooltip tooltip-bottom" data-tip={t("commons.dark_mode")}>
        <Button aria-label={t("commons.dark_mode")} className="hover:bg-slate-200 rounded-full p-1 pr-1 sm:p-2 sm:pr-2" variant="ghost">
          <MoonIcon className="text-amber-500 dark:text-amber-400 h-6 w-6" />
        </Button>
      </div>
    );
  }

  // The button says what it switches to
  const label = resolvedTheme === "light" ? t("commons.dark_mode") : t("commons.light_mode");
  return (
    <div className="tooltip tooltip-bottom" data-tip={label}>
      <Button
        aria-label={label}
        className="hover:bg-slate-200 rounded-full p-1 pr-1 sm:p-2 sm:pr-2"
        onClick={() => setTheme(resolvedTheme === "light" ? "dark" : "light")}
        variant="ghost"
      >
        {resolvedTheme === "light" ? (
          <MoonIcon className="text-amber-500 dark:text-amber-400 h-6 w-6" />
        ) : (
          <SunIcon className="text-amber-500 dark:text-amber-400 h-6 w-6" />
        )}
      </Button>
    </div>
  );
}
