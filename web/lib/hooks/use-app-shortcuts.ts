"use client";

import * as React from "react";

import { isEditableTarget } from "@/lib/utils";
import type { ProjectShortcutTarget } from "@/lib/navigation";

export interface AppShortcutsOptions {
  /** `C` — global quick create. */
  onCreate: () => void;
  /** `N` — new issue in the current project. */
  onNewIssue: () => void;
  /** `G then B/L/S/I` — project navigation. */
  onNavigate: (target: ProjectShortcutTarget) => void;
}

const GO_TARGETS: Record<string, ProjectShortcutTarget> = {
  b: "board",
  l: "backlog",
  s: "sprints",
  i: "issues",
};

/**
 * Single-key and `G`-sequence shortcuts (spec §22, ui-routes). Cmd/Ctrl+K is
 * owned by the command-menu provider; these shortcuts never fire while the user
 * is typing in an input, textarea or contenteditable element.
 */
export function useAppShortcuts({
  onCreate,
  onNewIssue,
  onNavigate,
}: AppShortcutsOptions) {
  const handlers = React.useRef({ onCreate, onNewIssue, onNavigate });

  React.useEffect(() => {
    handlers.current = { onCreate, onNewIssue, onNavigate };
  });

  React.useEffect(() => {
    let pendingGo = false;
    let timer: number | null = null;

    const clearPending = () => {
      pendingGo = false;
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.defaultPrevented) return;
      if (isEditableTarget(event.target)) return;

      const key = event.key.toLowerCase();

      if (pendingGo) {
        clearPending();
        const target = GO_TARGETS[key];
        if (target) {
          event.preventDefault();
          handlers.current.onNavigate(target);
        }
        return;
      }

      if (key === "g") {
        pendingGo = true;
        timer = window.setTimeout(clearPending, 900);
        return;
      }

      if (key === "c") {
        event.preventDefault();
        handlers.current.onCreate();
        return;
      }

      if (key === "n") {
        event.preventDefault();
        handlers.current.onNewIssue();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      clearPending();
    };
  }, []);
}
