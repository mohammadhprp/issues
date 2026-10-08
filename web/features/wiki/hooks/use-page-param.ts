"use client";

import * as React from "react";

const PARAM_EVENT = "wiki:page-param";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  window.addEventListener(PARAM_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(PARAM_EVENT, onChange);
  };
}

function getSnapshot(): string | null {
  const value = new URLSearchParams(window.location.search).get("page");
  return value && value.length > 0 ? value : null;
}

function getServerSnapshot(): string | null {
  return null;
}

/**
 * URL search-param state for the selected page. Implemented with
 * `useSyncExternalStore` so the value is read after hydration without a
 * setState-in-effect and written with `history.replaceState` (no navigation).
 */
export function usePageParam(): [string | null, (pageId: string | null) => void] {
  const pageId = React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setParam = React.useCallback((next: string | null) => {
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("page", next);
    else url.searchParams.delete("page");
    window.history.replaceState(window.history.state, "", url.toString());
    window.dispatchEvent(new Event(PARAM_EVENT));
  }, []);

  return [pageId, setParam];
}
