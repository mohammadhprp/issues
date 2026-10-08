"use client";

import * as React from "react";

/** localStorage key holding the set of starred team ids for this browser. */
const STORAGE_KEY = "issues:team-favorites:v1";

const EMPTY: readonly string[] = [];

const listeners = new Set<() => void>();
let cache: readonly string[] = EMPTY;
let initialized = false;

/** Read the persisted favorites, tolerating absent/corrupt storage. */
function read(): readonly string[] {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return EMPTY;
    return parsed.filter((value): value is string => typeof value === "string");
  } catch {
    return EMPTY;
  }
}

function getSnapshot(): readonly string[] {
  if (!initialized && typeof window !== "undefined") {
    cache = read();
    initialized = true;
  }
  return cache;
}

function getServerSnapshot(): readonly string[] {
  return EMPTY;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function persist(next: readonly string[]): void {
  cache = next;
  initialized = true;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Favorites are a convenience; storage may be unavailable (private mode).
    }
  }
  for (const listener of listeners) listener();
}

export interface FavoriteTeamState {
  isFavorite: boolean;
  toggle: () => void;
}

/**
 * Star/favorite a team, persisted per-team in localStorage. The store reads
 * only on the client so the server and first client render agree (no hydration
 * mismatch); the star fills once the stored value is available.
 */
export function useFavoriteTeam(teamId: string): FavoriteTeamState {
  const favorites = React.useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  const isFavorite = favorites.includes(teamId);
  const toggle = React.useCallback(() => {
    const current = getSnapshot();
    persist(
      current.includes(teamId)
        ? current.filter((id) => id !== teamId)
        : [...current, teamId],
    );
  }, [teamId]);

  return { isFavorite, toggle };
}
