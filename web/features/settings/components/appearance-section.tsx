"use client";

import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import * as React from "react";

import { Section } from "@/components/common/section";
import { Skeleton } from "@/components/ui/skeleton";
import { DESIGNS, useDesign } from "@/lib/stores/design-store";
import { useMounted } from "@/lib/hooks/use-mounted";
import { MODE_OPTIONS, SYSTEM_THEME, type ThemeMode } from "@/lib/themes";
import { cn } from "@/lib/utils";

const MODE_ICONS: Record<ThemeMode, typeof Sun> = {
  light: Sun,
  dark: Moon,
  system: Monitor,
};

/** Roving radiogroup keyboard navigation shared by both controls. */
function nextIndex(
  event: React.KeyboardEvent,
  index: number,
  length: number,
): number | null {
  if (event.key === "ArrowRight" || event.key === "ArrowDown") {
    return index === length - 1 ? 0 : index + 1;
  }
  if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
    return index === 0 ? length - 1 : index - 1;
  }
  return null;
}

/** Workspace settings → Appearance: design system + color mode (spec §23, §48). */
export function AppearanceSection() {
  const { theme, setTheme } = useTheme();
  const { design, setDesign } = useDesign();
  const mounted = useMounted();

  const designRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const modeRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  const activeMode: ThemeMode = (theme as ThemeMode | undefined) ?? SYSTEM_THEME;

  return (
    <Section
      title="Appearance"
      description="Design system and color mode for your account on this device."
    >
      <div className="space-y-6">
        <div>
          <div className="mb-3">
            <h3 className="text-sm font-medium text-foreground">Theme</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Pick a design system. Each ships a light and a dark variant.
            </p>
          </div>

          {!mounted ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: DESIGNS.length }).map((_, index) => (
                <Skeleton key={index} className="h-28 w-full" />
              ))}
            </div>
          ) : (
            <div
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
              role="radiogroup"
              aria-label="Theme"
            >
              {DESIGNS.map((option, index) => {
                const selected = design === option.id;
                return (
                  <button
                    key={option.id}
                    ref={(node) => {
                      designRefs.current[index] = node;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setDesign(option.id)}
                    onKeyDown={(event) => {
                      const next = nextIndex(event, index, DESIGNS.length);
                      if (next === null) return;
                      event.preventDefault();
                      const target = DESIGNS[next];
                      if (!target) return;
                      setDesign(target.id);
                      designRefs.current[next]?.focus();
                    }}
                    className={cn(
                      "flex flex-col rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      selected
                        ? "border-primary bg-accent text-foreground"
                        : "border-border text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                    )}
                  >
                    <span
                      aria-hidden
                      className="flex h-10 w-full overflow-hidden rounded-md border border-border"
                    >
                      {option.swatches.map((color, chip) => (
                        <span
                          key={chip}
                          className="h-full flex-1"
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </span>
                    <span className="mt-3 flex items-center gap-1.5">
                      <span className="text-sm font-medium text-foreground">
                        {option.label}
                      </span>
                      {selected ? (
                        <Check className="size-3.5 text-primary" />
                      ) : null}
                    </span>
                    <span className="mt-0.5 text-xs text-muted-foreground">
                      {option.description}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="border-t border-border pt-5">
          <div className="mb-3">
            <h3 className="text-sm font-medium text-foreground">Mode</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Apply the light or dark variant of the selected theme.
            </p>
          </div>

          {!mounted ? (
            <Skeleton className="h-10 w-64" />
          ) : (
            <div
              className="inline-flex rounded-lg border border-border bg-muted p-0.5"
              role="radiogroup"
              aria-label="Color mode"
            >
              {MODE_OPTIONS.map((option, index) => {
                const selected = activeMode === option.value;
                const OptionIcon = MODE_ICONS[option.value];
                return (
                  <button
                    key={option.value}
                    ref={(node) => {
                      modeRefs.current[index] = node;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setTheme(option.value)}
                    onKeyDown={(event) => {
                      const next = nextIndex(event, index, MODE_OPTIONS.length);
                      if (next === null) return;
                      event.preventDefault();
                      const target = MODE_OPTIONS[next];
                      if (!target) return;
                      setTheme(target.value);
                      modeRefs.current[next]?.focus();
                    }}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      selected
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <OptionIcon className="size-4" />
                    {option.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}
