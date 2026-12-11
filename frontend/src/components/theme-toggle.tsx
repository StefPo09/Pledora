"use client";

import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { getServerThemeSnapshot, getThemeSnapshot, setTheme, subscribeTheme, type ThemePreference } from "@/lib/theme";

const OPTIONS = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const satisfies readonly { value: ThemePreference; label: string; icon: LucideIcon }[];

/** Light / dark / follow-system switch. The choice is remembered in this browser only. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const current = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getServerThemeSnapshot);
  return (
    <div role="radiogroup" aria-label="Color theme" className={`inline-flex rounded-lg border border-line bg-surface p-0.5 ${className}`}>
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const selected = current === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={label}
            title={label}
            onClick={() => setTheme(value)}
            className={`rounded-md p-1.5 transition ${selected ? "bg-bg2 text-fg" : "text-muted hover:text-fg"}`}
          >
            <Icon className="size-4" aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
