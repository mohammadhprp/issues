"use client";

import { Plus, Tag, X } from "lucide-react";
import * as React from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface WikiTagsEditorProps {
  tags: string[];
  /** Tags already used elsewhere in the scope, offered as quick picks. */
  suggestions?: string[];
  disabled?: boolean;
  onChange: (tags: string[]) => void;
  className?: string;
}

/** Chip-based tag editor with a small popover input and scope suggestions. */
function WikiTagsEditor({
  tags,
  suggestions = [],
  disabled = false,
  onChange,
  className,
}: WikiTagsEditorProps) {
  const [open, setOpen] = React.useState(false);
  const [value, setValue] = React.useState("");

  const lower = React.useMemo(
    () => new Set(tags.map((tag) => tag.toLowerCase())),
    [tags],
  );
  const available = React.useMemo(
    () => suggestions.filter((tag) => !lower.has(tag.toLowerCase())).slice(0, 8),
    [suggestions, lower],
  );

  const add = React.useCallback(
    (raw: string) => {
      const next = raw.trim();
      if (!next || lower.has(next.toLowerCase())) {
        setValue("");
        return;
      }
      onChange([...tags, next]);
      setValue("");
    },
    [lower, onChange, tags],
  );

  const remove = React.useCallback(
    (tag: string) => onChange(tags.filter((item) => item !== tag)),
    [onChange, tags],
  );

  return (
    <div className={cn("flex flex-wrap items-center gap-1", className)}>
      {tags.map((tag) => (
        <span
          key={tag}
          className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/60 px-1.5 py-0.5 text-2xs text-muted-foreground"
        >
          <Tag className="size-3" aria-hidden="true" />
          {tag}
          {!disabled ? (
            <button
              type="button"
              aria-label={`Remove tag ${tag}`}
              onClick={() => remove(tag)}
              className="rounded text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-3" />
            </button>
          ) : null}
        </span>
      ))}

      {!disabled ? (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={tags.length > 0 ? "Add tag" : "Add tags"}
              className={cn(
                "inline-flex items-center gap-1 rounded-md border border-dashed border-border px-1.5 py-0.5 text-2xs text-muted-foreground transition-colors",
                "hover:border-border hover:bg-accent hover:text-foreground",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              )}
            >
              <Plus className="size-3" />
              {tags.length === 0 ? "Add tags" : null}
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-60 p-2">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                add(value);
              }}
            >
              <input
                autoFocus
                value={value}
                onChange={(event) => setValue(event.target.value)}
                placeholder="Tag name"
                aria-label="New tag"
                className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </form>
            {available.length > 0 ? (
              <ul className="mt-2 max-h-40 space-y-0.5 overflow-y-auto">
                {available.map((tag) => (
                  <li key={tag}>
                    <button
                      type="button"
                      onClick={() => add(tag)}
                      className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-xs text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Tag className="size-3" />
                      {tag}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 px-1 text-2xs text-muted-foreground">
                Type a name and press Enter.
              </p>
            )}
          </PopoverContent>
        </Popover>
      ) : null}
    </div>
  );
}

export { WikiTagsEditor };
