"use client";

import { Pencil } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

import { RichTextEditor, RichTextView, type MentionCandidate } from "./rich-text";

export interface InlineTitleProps {
  value: string;
  onSave: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

/** Inline-editable issue title. Enter saves, Escape cancels, blur saves. */
export function InlineTitle({ value, onSave, disabled, className }: InlineTitleProps) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(value);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  function commit() {
    setEditing(false);
    const next = draft.trim();
    if (next && next !== value) onSave(next);
    else setDraft(value);
  }

  if (editing && !disabled) {
    return (
      <input
        ref={inputRef}
        value={draft}
        aria-label="Issue title"
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
          }
          if (event.key === "Escape") {
            event.preventDefault();
            setDraft(value);
            setEditing(false);
          }
        }}
        className={cn(
          "w-full rounded-md border border-input bg-background px-2 py-1 text-lg font-semibold tracking-tight text-foreground outline-none focus-visible:border-ring",
          className,
        )}
      />
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        setDraft(value);
        setEditing(true);
      }}
      aria-label={`Edit title: ${value}`}
      className={cn(
        "group flex w-full items-start gap-2 rounded-md px-2 py-1 text-left text-lg font-semibold tracking-tight text-foreground transition-colors hover:bg-accent/60 focus-visible:bg-accent/60 disabled:cursor-default disabled:hover:bg-transparent",
        className,
      )}
    >
      <span className="min-w-0 flex-1">{value}</span>
      {!disabled ? (
        <Pencil className="mt-1 size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
      ) : null}
    </button>
  );
}

export interface InlineDescriptionProps {
  value: string | null;
  onSave: (value: string) => void;
  disabled?: boolean;
  /** Workspace members offered by the `@` mention picker. */
  members?: MentionCandidate[];
}

/** Inline-editable description with a markdown-ish editor. */
export function InlineDescription({ value, onSave, disabled, members }: InlineDescriptionProps) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(value ?? "");

  function startEditing() {
    setDraft(value ?? "");
    setEditing(true);
  }

  function commit() {
    setEditing(false);
    onSave(draft);
  }

  if (editing && !disabled) {
    return (
      <div className="space-y-2">
        <RichTextEditor
          value={draft}
          onChange={setDraft}
          onSubmit={commit}
          onCancel={() => setEditing(false)}
          ariaLabel="Issue description"
          placeholder="Add a description… Markdown supported."
          autoFocus
          minRows={6}
          members={members}
        />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={commit}
            className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            Cancel
          </button>
          <span className="text-2xs text-muted-foreground">⌘/Ctrl + Enter to save</span>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={startEditing}
      aria-label="Edit description"
      className="group block w-full rounded-md border border-transparent px-2 py-1 text-left transition-colors hover:border-border hover:bg-accent/40 focus-visible:border-ring disabled:cursor-default disabled:hover:border-transparent disabled:hover:bg-transparent"
    >
      <RichTextView value={value} empty="Add a description…" members={members} />
    </button>
  );
}
