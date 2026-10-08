"use client";

import * as React from "react";

import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/ui/searchable-select";

export interface PropertyOption {
  value: string;
  label: string;
  /** Optional leading node (icon/dot). */
  leading?: React.ReactNode;
  /** Optional secondary text shown under the label. */
  hint?: string;
}

export interface PropertyMenuProps {
  label: string;
  value?: string | null;
  options: PropertyOption[];
  onChange: (value: string | null) => void;
  emptyLabel?: string;
  disabled?: boolean;
  allowClear?: boolean;
  clearLabel?: string;
  searchable?: boolean;
  align?: "start" | "center" | "end";
  children: React.ReactNode;
  contentClassName?: string;
}

/**
 * Dense single-select property picker. This keeps the MetadataPanel /
 * IssueFilters call-site API but delegates to the shared `SearchableSelect`
 * combobox, so every property picker now has search, grouping and keyboard
 * navigation. `searchable` is retained for API compatibility — search is always
 * available now.
 */
export function PropertyMenu({
  label,
  value,
  options,
  onChange,
  emptyLabel = "No options available.",
  disabled,
  allowClear = true,
  clearLabel = "None",
  align = "start",
  children,
  contentClassName,
}: PropertyMenuProps) {
  const selectOptions = React.useMemo<SearchableSelectOption[]>(
    () =>
      options.map((option) => ({
        value: option.value,
        label: option.label,
        icon: option.leading,
        description: option.hint,
      })),
    [options],
  );

  return (
    <SearchableSelect
      value={value ?? null}
      onValueChange={onChange}
      options={selectOptions}
      placeholder={label}
      searchPlaceholder={`Search ${label.toLowerCase()}…`}
      emptyText={options.length === 0 ? emptyLabel : "No matches."}
      disabled={disabled}
      clearable={allowClear}
      clearLabel={clearLabel}
      align={align}
      contentClassName={contentClassName}
      aria-label={label}
      trigger={children}
    />
  );
}
