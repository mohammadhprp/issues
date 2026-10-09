"use client";

import { useQueryClient } from "@tanstack/react-query";
import * as React from "react";

import type { WikiPage } from "@/types";

import { updateWikiPage, wikiKeys, type UpdateWikiPageInput, type WikiScope } from "../api";
import { updateTreePage } from "../lib/cache";

export type AutosaveStatus = "idle" | "dirty" | "saving" | "saved" | "error";

export interface WikiDraft {
  title: string;
  body: string;
  icon: string;
  is_published: boolean;
}

export interface WikiAutosave {
  draft: WikiDraft;
  status: AutosaveStatus;
  error: unknown;
  /** RFC3339 timestamp of the last successful save. */
  savedAt: string | null;
  isDirty: boolean;
  setTitle: (title: string) => void;
  setBody: (body: string) => void;
  setIcon: (icon: string) => void;
  setPublished: (published: boolean) => void;
  /** Force an immediate save (used before navigating away). */
  flush: () => Promise<void>;
  /** Retry after a failed save. */
  retry: () => void;
}

function toDraft(page: WikiPage | undefined): WikiDraft {
  return {
    title: page?.title ?? "",
    body: page?.body ?? "",
    icon: page?.icon ?? "",
    is_published: page?.is_published ?? true,
  };
}

function mergeDraft(draft: WikiDraft, patch: UpdateWikiPageInput): WikiDraft {
  return {
    title: patch.title ?? draft.title,
    body: patch.body ?? draft.body,
    icon: patch.icon ?? draft.icon,
    is_published: patch.is_published ?? draft.is_published,
  };
}

/**
 * Debounced PATCH-based autosave for a single wiki page.
 *
 * - Local draft state is the source of truth while editing; the server is only
 *   contacted after `delay` ms of inactivity (or on `flush`).
 * - Pending field changes are merged, so typing a title then a body produces a
 *   single request.
 * - Failed saves keep their patch and surface an explicit error state.
 */
export function useWikiAutosave(
  page: WikiPage | undefined,
  scope: WikiScope,
  delay = 800,
): WikiAutosave {
  const queryClient = useQueryClient();
  const [draft, setDraft] = React.useState<WikiDraft>(() => toDraft(page));
  const [status, setStatus] = React.useState<AutosaveStatus>("idle");
  const [error, setError] = React.useState<unknown>(null);
  const [savedAt, setSavedAt] = React.useState<string | null>(page?.updated_at ?? null);

  const pending = React.useRef<UpdateWikiPageInput | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = React.useRef(false);
  const idRef = React.useRef<string | null>(page?.id ?? null);
  const flushRef = React.useRef<() => Promise<void>>(async () => {});

  const clearTimer = React.useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const schedule = React.useCallback(() => {
    clearTimer();
    timer.current = setTimeout(() => {
      void flushRef.current();
    }, delay);
  }, [clearTimer, delay]);

  const flush = React.useCallback(async () => {
    clearTimer();
    const id = idRef.current;
    const patch = pending.current;
    if (!id || !patch || inFlight.current) return;

    pending.current = null;
    inFlight.current = true;
    setStatus("saving");
    try {
      const updated = await updateWikiPage(id, patch);
      queryClient.setQueryData(wikiKeys.page(id), updated);
      updateTreePage(queryClient, scope, updated);
      setSavedAt(updated.updated_at);
      setError(null);
      setStatus(pending.current ? "dirty" : "saved");
    } catch (err) {
      // Keep the failed fields so a retry (or further edits) re-sends them.
      pending.current = { ...patch, ...(pending.current ?? {}) };
      setError(err);
      setStatus("error");
    } finally {
      inFlight.current = false;
      if (pending.current) schedule();
    }
  }, [clearTimer, queryClient, scope, schedule]);

  React.useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  // Reset the draft whenever the editor switches to a different page.
  React.useEffect(() => {
    const nextId = page?.id ?? null;
    if (idRef.current === nextId) return;
    idRef.current = nextId;
    pending.current = null;
    clearTimer();
    setDraft(toDraft(page));
    setStatus("idle");
    setError(null);
    setSavedAt(page?.updated_at ?? null);
  }, [page, clearTimer]);

  // Warn before unloading with unsaved work, and best-effort flush on unmount.
  React.useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (pending.current || inFlight.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => {
      window.removeEventListener("beforeunload", handler);
      void flushRef.current();
    };
  }, []);

  const update = React.useCallback(
    (patch: UpdateWikiPageInput) => {
      setDraft((prev) => mergeDraft(prev, patch));
      pending.current = { ...(pending.current ?? {}), ...patch };
      setStatus("dirty");
      schedule();
    },
    [schedule],
  );

  const setTitle = React.useCallback((title: string) => update({ title }), [update]);
  const setBody = React.useCallback((body: string) => update({ body }), [update]);
  const setIcon = React.useCallback((icon: string) => update({ icon }), [update]);
  const setPublished = React.useCallback(
    (is_published: boolean) => update({ is_published }),
    [update],
  );

  const retry = React.useCallback(() => {
    if (!pending.current) return;
    setStatus("dirty");
    void flushRef.current();
  }, []);

  return {
    draft,
    status,
    error,
    savedAt,
    isDirty: status === "dirty" || status === "saving" || status === "error",
    setTitle,
    setBody,
    setIcon,
    setPublished,
    flush,
    retry,
  };
}
