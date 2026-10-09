"use client";

import type { Editor } from "@tiptap/react";
import * as React from "react";

import { UserAvatar } from "@/components/domain/user-avatar";
import { cn } from "@/lib/utils";
import type { Member } from "@/types";

import { insertMention } from "./extensions";

interface SuggestionState {
  open: boolean;
  query: string;
  from: number;
  to: number;
  left: number;
  top: number;
}

const CLOSED: SuggestionState = { open: false, query: "", from: 0, to: 0, left: 0, top: 0 };

/**
 * Typed `@`-mention picker. Triggered from the editor text (no Plugin needed):
 * we watch update/selection events, match `@query` before the cursor, and
 * intercept Enter/Tab/Arrows/Escape in the capture phase so the editor's own
 * keymap never sees them while the picker is open.
 */
function MentionSuggestion({
  editor,
  members,
}: {
  editor: Editor | null;
  members: Member[];
}) {
  const [state, setState] = React.useState<SuggestionState>(CLOSED);
  const [active, setActive] = React.useState(0);
  const stateRef = React.useRef(state);
  const activeRef = React.useRef(active);
  React.useEffect(() => {
    stateRef.current = state;
  }, [state]);
  React.useEffect(() => {
    activeRef.current = active;
  }, [active]);

  const results = React.useMemo(() => {
    const q = state.query.trim().toLowerCase();
    return members
      .filter((member) => member.status !== "suspended")
      .filter(
        (member) =>
          q.length === 0 ||
          member.name.toLowerCase().includes(q) ||
          member.email.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [members, state.query]);
  const resultsRef = React.useRef(results);
  React.useEffect(() => {
    resultsRef.current = results;
  }, [results]);

  const close = React.useCallback(() => {
    setState((prev) => (prev.open ? { ...prev, open: false } : prev));
  }, []);

  const detect = React.useCallback(() => {
    if (!editor || !editor.isEditable) return;
    const { selection } = editor.state;
    if (!selection.empty) {
      close();
      return;
    }
    const { $from } = selection;
    const parent = $from.parent;
    if (parent.type.name !== "paragraph" && parent.type.name !== "heading") {
      close();
      return;
    }
    const text = parent.textContent.slice(0, $from.parentOffset);
    const match = /(?:^|\s)@([\p{L}\p{N}_.-]*)$/u.exec(text);
    if (!match) {
      close();
      return;
    }
    const query = match[1] ?? "";
    const to = $from.pos;
    const from = to - query.length - 1;
    const coords = editor.view.coordsAtPos(to);
    setState({
      open: true,
      query,
      from,
      to,
      left: coords.left,
      top: coords.bottom + 6,
    });
    setActive(0);
  }, [editor, close]);

  React.useEffect(() => {
    if (!editor) return;
    const handler = () => detect();
    editor.on("update", handler);
    editor.on("selectionUpdate", handler);
    editor.on("focus", handler);
    return () => {
      editor.off("update", handler);
      editor.off("selectionUpdate", handler);
      editor.off("focus", handler);
    };
  }, [editor, detect]);

  const select = React.useCallback(
    (index: number) => {
      const member = resultsRef.current[index];
      const current = stateRef.current;
      if (!member || !current.open || !editor) return;
      insertMention(editor, member, { from: current.from, to: current.to });
      close();
    },
    [editor, close],
  );

  React.useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;
    const onKeyDown = (event: KeyboardEvent) => {
      const items = resultsRef.current;
      if (!stateRef.current.open || items.length === 0) return;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActive((index) => (index + 1) % items.length);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActive((index) => (index - 1 + items.length) % items.length);
      } else if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        select(activeRef.current);
      } else if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    };
    dom.addEventListener("keydown", onKeyDown, true);
    return () => dom.removeEventListener("keydown", onKeyDown, true);
  }, [editor, select, close]);

  if (!state.open || results.length === 0 || typeof window === "undefined") {
    return null;
  }

  const left = Math.max(8, Math.min(state.left, window.innerWidth - 280));
  const top = Math.min(state.top, window.innerHeight - 220);

  return (
    <div
      role="listbox"
      aria-label="Mention a member"
      className="fixed z-50 max-h-64 w-64 overflow-y-auto rounded-md border border-border bg-popover p-1 shadow-lg"
      style={{ left, top }}
    >
      {results.map((member, index) => (
        <button
          key={member.id}
          type="button"
          role="option"
          aria-selected={index === active}
          onMouseEnter={() => setActive(index)}
          onMouseDown={(event) => {
            event.preventDefault();
            select(index);
          }}
          className={cn(
            "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm transition-colors",
            index === active ? "bg-accent text-accent-foreground" : "text-foreground",
          )}
        >
          <UserAvatar user={member} size="sm" showTooltip={false} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{member.name}</span>
            <span className="block truncate text-2xs text-muted-foreground">
              {member.email}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

export { MentionSuggestion };
