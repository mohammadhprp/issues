"use client";

import { Command } from "cmdk";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import * as React from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface SearchableSelectOption {
  value: string;
  label: string;
  /** Secondary line rendered under the label (e.g. a date range or email). */
  description?: string;
  /** Leading node such as a status/type icon or avatar. */
  icon?: React.ReactNode;
  /** Optional group heading; groups render in first-seen order. */
  group?: string;
  /** Extra terms that should match the search field. */
  keywords?: string[];
  disabled?: boolean;
}

export interface SearchableSelectProps {
  value: string | null;
  onValueChange: (value: string | null) => void;
  options: SearchableSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  /** Adds a row that clears the selection (`onValueChange(null)`). */
  clearable?: boolean;
  clearLabel?: string;
  className?: string;
  contentClassName?: string;
  id?: string;
  "aria-label"?: string;
  align?: "start" | "center" | "end";
  /**
   * Optional custom trigger. Must accept a ref and spread its props so Radix
   * can wire the popover (e.g. the dense `MetadataPanel` buttons).
   */
  trigger?: React.ReactNode;
}

const TRIGGER_CLASS = cn(
  "flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm transition-colors",
  "hover:bg-accent/40",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
  "disabled:cursor-not-allowed disabled:opacity-50",
);

const ITEM_CLASS = cn(
  "flex w-full cursor-pointer select-none items-center gap-2 rounded-[4px] px-2 py-1.5 text-sm text-foreground outline-none",
  "data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground",
  "data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50",
  "[&_svg]:size-3.5 [&_svg]:shrink-0",
);

const GROUP_CLASS = cn(
  "text-foreground",
  "[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-2xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-muted-foreground",
);

/** Sentinel value kept unique from real option ids. */
const CLEAR_VALUE = "__searchable_select_clear__";

/**
 * Single controlled combobox used for every issue-field picker: a popover with
 * a cmdk list (search, grouping, keyboard nav, proper combobox ARIA). Options
 * are matched by label, description and `keywords`.
 */
export function SearchableSelect({
  value,
  onValueChange,
  options,
  placeholder = "Select…",
  searchPlaceholder = "Search…",
  emptyText = "No results found.",
  disabled = false,
  clearable = false,
  clearLabel = "None",
  className,
  contentClassName,
  id,
  "aria-label": ariaLabel,
  align = "start",
  trigger,
}: SearchableSelectProps) {
  const [open, setOpen] = React.useState(false);

  const selected = React.useMemo(
    () => options.find((option) => option.value === value) ?? null,
    [options, value],
  );

  const grouped = React.useMemo(() => {
    const map = new Map<string, SearchableSelectOption[]>();
    for (const option of options) {
      const key = option.group ?? "";
      const bucket = map.get(key);
      if (bucket) bucket.push(option);
      else map.set(key, [option]);
    }
    return Array.from(map.entries());
  }, [options]);

  const hasGroups = React.useMemo(
    () => options.some((option) => Boolean(option.group)),
    [options],
  );

  const handleOpenChange = React.useCallback(
    (next: boolean) => {
      if (disabled && next) return;
      setOpen(next);
    },
    [disabled],
  );

  const select = React.useCallback(
    (next: string | null) => {
      onValueChange(next);
      setOpen(false);
    },
    [onValueChange],
  );

  const renderItem = (option: SearchableSelectOption) => {
    const isSelected = option.value === value;
    return (
      <Command.Item
        key={option.value}
        value={option.value}
        disabled={option.disabled}
        keywords={[
          option.label,
          option.description ?? "",
          ...(option.keywords ?? []),
        ]}
        onSelect={() => select(option.value)}
        className={ITEM_CLASS}
      >
        {option.icon ? (
          <span className="flex size-4 shrink-0 items-center justify-center">
            {option.icon}
          </span>
        ) : null}
        <span className="min-w-0 flex-1 text-left">
          <span className="block truncate">{option.label}</span>
          {option.description ? (
            <span className="block truncate text-2xs text-muted-foreground">
              {option.description}
            </span>
          ) : null}
        </span>
        {isSelected ? <Check className="size-4 shrink-0" aria-hidden /> : null}
      </Command.Item>
    );
  };

  const defaultTrigger = (
    <button
      type="button"
      id={id}
      aria-label={ariaLabel ?? placeholder}
      aria-haspopup="listbox"
      aria-expanded={open}
      disabled={disabled}
      className={cn(TRIGGER_CLASS, !selected && "text-muted-foreground/70", className)}
    >
      {selected?.icon ? (
        <span className="flex size-4 shrink-0 items-center justify-center">
          {selected.icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1 truncate text-left">
        {selected ? selected.label : placeholder}
      </span>
      <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </button>
  );

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild disabled={disabled}>
        {trigger ?? defaultTrigger}
      </PopoverTrigger>
      <PopoverContent
        align={align}
        className={cn("min-w-[12rem] p-0", contentClassName)}
        style={{ width: "var(--radix-popover-trigger-width)" }}
      >
        <Command shouldFilter loop label={ariaLabel ?? placeholder} className="flex flex-col">
          <div className="flex items-center gap-2 border-b border-border px-3">
            <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <Command.Input
              autoFocus
              placeholder={searchPlaceholder}
              className="h-9 w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            />
          </div>
          <Command.List className="max-h-64 overflow-y-auto p-1">
            <Command.Empty className="px-2 py-6 text-center text-xs text-muted-foreground">
              {emptyText}
            </Command.Empty>
            {clearable ? (
              <Command.Item
                value={CLEAR_VALUE}
                keywords={[clearLabel]}
                onSelect={() => select(null)}
                className={cn(ITEM_CLASS, "text-muted-foreground")}
              >
                <span className="min-w-0 flex-1 truncate text-left">{clearLabel}</span>
                {value == null ? <Check className="size-4 shrink-0" aria-hidden /> : null}
              </Command.Item>
            ) : null}
            {hasGroups
              ? grouped.map(([group, items]) => (
                  <Command.Group
                    key={group || "ungrouped"}
                    heading={group || undefined}
                    value={group || "ungrouped"}
                    className={GROUP_CLASS}
                  >
                    {items.map(renderItem)}
                  </Command.Group>
                ))
              : options.map(renderItem)}
          </Command.List>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
