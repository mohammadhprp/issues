"use client";

import { Loader2, Search, X } from "lucide-react";
import * as React from "react";

import { Input } from "@/components/ui/input";
import { WikiPageIcon } from "@/components/wiki/wiki-page-icon";
import { relativeTime } from "@/lib/utils/format";
import { cn } from "@/lib/utils";

import type { WikiScope, WikiSearchResult } from "../api";
import { useWikiSearch } from "../hooks/use-wiki-search";

function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function Highlighted({ text, query }: { text: string; query: string }) {
  const trimmed = query.trim();
  if (!trimmed) return <>{text}</>;
  const lowerText = text.toLowerCase();
  const lowerQuery = trimmed.toLowerCase();
  const start = lowerText.indexOf(lowerQuery);
  if (start < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, start)}
      <mark className="rounded bg-warning/30 px-0.5 text-foreground">
        {text.slice(start, start + trimmed.length)}
      </mark>
      {text.slice(start + trimmed.length)}
    </>
  );
}

export interface WikiSearchProps {
  scope: WikiScope;
  onSelect: (result: WikiSearchResult) => void;
  className?: string;
}

/** In-wiki full-text search with a keyboard-accessible result list. */
function WikiSearch({ scope, onSelect, className }: WikiSearchProps) {
  const [query, setQuery] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const debounced = useDebouncedValue(query, 250);
  const { data, isFetching, isError } = useWikiSearch(scope, debounced, open);
  const results = React.useMemo(() => data ?? [], [data]);
  const listboxId = React.useId();

  const select = React.useCallback(
    (index: number) => {
      const result = results[index];
      if (!result) return;
      onSelect(result);
      setOpen(false);
      setActive(0);
    },
    [results, onSelect],
  );

  const showPanel = open && query.trim().length > 0;

  return (
    <div className={cn("relative", className)}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          role="combobox"
          aria-expanded={showPanel}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-label="Search wiki pages"
          value={query}
          placeholder="Search pages…"
          className="h-8 pl-8 pr-8 text-sm"
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            // Delay so option mousedown can land before the panel closes.
            setTimeout(() => setOpen(false), 120);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActive((index) => Math.min(index + 1, Math.max(results.length - 1, 0)));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((index) => Math.max(index - 1, 0));
            } else if (event.key === "Enter") {
              event.preventDefault();
              select(active);
            } else if (event.key === "Escape") {
              event.preventDefault();
              setOpen(false);
            }
          }}
        />
        {query ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              setOpen(false);
            }}
            className="absolute right-2 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        ) : null}
      </div>

      {showPanel ? (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Wiki search results"
          className="absolute left-0 right-0 top-[calc(100%+4px)] z-30 max-h-80 overflow-y-auto rounded-md border border-border bg-popover p-1 shadow-lg"
        >
          {isFetching && results.length === 0 ? (
            <p className="flex items-center gap-2 px-2 py-3 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" /> Searching…
            </p>
          ) : isError ? (
            <p className="px-2 py-3 text-xs text-destructive">Search failed. Try again.</p>
          ) : results.length === 0 ? (
            <p className="px-2 py-3 text-xs text-muted-foreground">
              No pages match “{query.trim()}”.
            </p>
          ) : (
            results.map((result, index) => (
              <button
                key={result.id}
                type="button"
                role="option"
                aria-selected={index === active}
                onMouseEnter={() => setActive(index)}
                onMouseDown={(event) => {
                  event.preventDefault();
                  select(index);
                }}
                className={cn(
                  "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm",
                  index === active ? "bg-accent text-accent-foreground" : "text-foreground",
                )}
              >
                <WikiPageIcon icon={result.icon} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">
                    <Highlighted text={result.title} query={query} />
                  </span>
                  <span className="block truncate text-2xs text-muted-foreground">
                    {result.project_id ? "Project page" : "Workspace page"} · updated{" "}
                    {relativeTime(result.updated_at)}
                  </span>
                </span>
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}

export { WikiSearch };
