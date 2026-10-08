"use client";

import { Check, Search, Tag } from "lucide-react";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { labelColor } from "@/components/issues/labels";
import { cn } from "@/lib/utils";
import type { Label } from "@/types";

export interface LabelPickerProps {
  labels: Label[];
  value: string[];
  onChange: (labelIds: string[]) => void;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
  /** Show selected labels as chips next to the trigger. */
  showSelection?: boolean;
}

/** Multi-select label picker. Label creation is a project-settings concern. */
function LabelPicker({
  labels,
  value,
  onChange,
  disabled,
  className,
  placeholder = "Add labels",
  showSelection = true,
}: LabelPickerProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");

  const selected = React.useMemo(
    () => labels.filter((label) => value.includes(label.id)),
    [labels, value],
  );

  const filtered = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return labels;
    return labels.filter((label) => label.name.toLowerCase().includes(needle));
  }, [labels, query]);

  function toggle(labelId: string) {
    if (value.includes(labelId)) {
      onChange(value.filter((id) => id !== labelId));
    } else {
      onChange([...value, labelId]);
    }
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            disabled={disabled}
            className="justify-start gap-2 font-normal text-muted-foreground"
          >
            <Tag className="size-3.5" />
            {selected.length === 0 ? placeholder : `${selected.length} label(s)`}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-64 p-0">
          <div className="flex items-center gap-2 border-b border-border px-3 py-2">
            <Search className="size-3.5 text-muted-foreground" />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search labels…"
              aria-label="Search labels"
              className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <div className="max-h-64 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                {labels.length === 0
                  ? "No labels yet. Create labels in project settings."
                  : "No labels match your search."}
              </p>
            ) : (
              filtered.map((label) => {
                const checked = value.includes(label.id);
                return (
                  <button
                    key={label.id}
                    type="button"
                    onClick={() => toggle(label.id)}
                    aria-pressed={checked}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-accent"
                  >
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: labelColor(label.color) }}
                      aria-hidden
                    />
                    <span className="flex-1 truncate text-left text-foreground">
                      {label.name}
                    </span>
                    {checked ? <Check className="size-4" /> : null}
                  </button>
                );
              })
            )}
          </div>
        </PopoverContent>
      </Popover>

      {showSelection
        ? selected.map((label) => (
            <Tooltip key={label.id}>
              <TooltipTrigger asChild>
                <Badge variant="outline" className="gap-1">
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: labelColor(label.color) }}
                    aria-hidden
                  />
                  {label.name}
                </Badge>
              </TooltipTrigger>
              <TooltipContent>{label.description || label.name}</TooltipContent>
            </Tooltip>
          ))
        : null}
    </div>
  );
}

export { LabelPicker };
