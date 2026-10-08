"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

/** Stable id for a tab trigger, shared with its panel's `aria-labelledby`. */
export function tabId(prefix: string, value: string): string {
  return `${prefix}-tab-${value}`;
}

/** Stable id for a tab panel, shared with its trigger's `aria-controls`. */
export function panelId(prefix: string, value: string): string {
  return `${prefix}-panel-${value}`;
}

export interface PillTabItem {
  value: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
}

export interface PillTabsProps {
  tabs: readonly PillTabItem[];
  value: string;
  onValueChange: (value: string) => void;
  /** Prefix for generated `id`s, linking each tab to its panel. */
  idPrefix?: string;
  "aria-label"?: string;
  className?: string;
}

/**
 * Linear-style pill tabs: rounded-full triggers with a subtle border and a soft
 * filled background for the active tab (no loud underline). Implements the ARIA
 * tab pattern with roving tabindex + arrow/Home/End keyboard support.
 */
export function PillTabs({
  tabs,
  value,
  onValueChange,
  idPrefix = "tabs",
  className,
  "aria-label": ariaLabel,
}: PillTabsProps) {
  const refs = React.useRef<Record<string, HTMLButtonElement | null>>({});

  const activate = React.useCallback(
    (next: string) => {
      onValueChange(next);
      // Focus follows selection so keyboard users stay on the active tab.
      refs.current[next]?.focus();
    },
    [onValueChange],
  );

  function onKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      const next = tabs[(index + 1) % tabs.length];
      if (next) activate(next.value);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = tabs[(index - 1 + tabs.length) % tabs.length];
      if (next) activate(next.value);
    } else if (event.key === "Home") {
      event.preventDefault();
      const first = tabs[0];
      if (first) activate(first.value);
    } else if (event.key === "End") {
      event.preventDefault();
      const last = tabs[tabs.length - 1];
      if (last) activate(last.value);
    }
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn("flex items-center gap-1.5", className)}
    >
      {tabs.map((tab, index) => {
        const active = tab.value === value;
        const Icon = tab.icon;
        return (
          <button
            key={tab.value}
            ref={(element) => {
              refs.current[tab.value] = element;
            }}
            type="button"
            role="tab"
            id={tabId(idPrefix, tab.value)}
            aria-selected={active}
            aria-current={active ? "page" : undefined}
            aria-controls={panelId(idPrefix, tab.value)}
            tabIndex={active ? 0 : -1}
            onClick={() => onValueChange(tab.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background",
              active
                ? "border-transparent bg-secondary text-secondary-foreground"
                : "border-border text-muted-foreground hover:bg-accent/60 hover:text-foreground",
            )}
          >
            {Icon ? <Icon className="size-3.5" /> : null}
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
