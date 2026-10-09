"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

import type { OutlineHeading } from "../lib/outline";

export interface PageOutlineProps {
  headings: OutlineHeading[];
  className?: string;
}

/**
 * Right-side outline generated from the document headings. Clicking an entry
 * scrolls the rendered content (editor or read-only) to the matching heading.
 */
function PageOutline({ headings, className }: PageOutlineProps) {
  const [activeIndex, setActiveIndex] = React.useState(0);

  const scrollTo = React.useCallback((index: number) => {
    const root = document.querySelector("[data-wiki-content]");
    if (!root) return;
    const nodes = root.querySelectorAll("h1, h2, h3, h4");
    const target = nodes[index];
    if (target instanceof HTMLElement) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      setActiveIndex(index);
    }
  }, []);

  if (headings.length === 0) return null;

  return (
    <nav
      aria-label="Page outline"
      className={cn("w-56 shrink-0 overflow-y-auto border-l border-border px-3 py-4", className)}
    >
      <p className="mb-2 px-1 text-2xs font-semibold uppercase tracking-wide text-muted-foreground">
        On this page
      </p>
      <ul className="space-y-0.5">
        {headings.map((heading) => (
          <li key={heading.id} style={{ paddingLeft: `${(heading.level - 1) * 10}px` }}>
            <button
              type="button"
              onClick={() => scrollTo(heading.index)}
              aria-current={heading.index === activeIndex ? "location" : undefined}
              className={cn(
                "w-full truncate rounded px-2 py-1 text-left text-xs transition-colors",
                heading.index === activeIndex
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
              )}
              title={heading.text}
            >
              {heading.text}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export { PageOutline };
