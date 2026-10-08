"use client";

import { Search, X } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ISSUE_TYPES, PRIORITIES, getIssueTypeMeta, getPriorityMeta } from "@/lib/issue-meta";
import { cn } from "@/lib/utils";
import type { IssueType, Priority, Project, Sprint } from "@/types";

import { STATUS_CATEGORIES } from "@/features/projects/lib/project-utils";
import type { WorkFilters } from "../types";

const STATUS_LABELS: Record<string, string> = {
  backlog: "Backlog",
  todo: "Todo",
  in_progress: "In Progress",
  review: "In Review",
  done: "Done",
  canceled: "Canceled",
};

const DUE_LABELS: Record<string, string> = {
  overdue: "Overdue",
  this_week: "Due this week",
};

const ALL = "__all__";

function FilterSelect({
  label,
  value,
  options,
  onChange,
  disabled,
  disabledReason,
  className,
}: {
  label: string;
  value: string | undefined;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string | undefined) => void;
  disabled?: boolean;
  disabledReason?: string;
  className?: string;
}) {
  const select = (
    <Select
      value={value ?? ALL}
      onValueChange={(next) => onChange(next === ALL ? undefined : next)}
      disabled={disabled}
    >
      <SelectTrigger aria-label={label} className={cn("h-8 w-[150px] text-xs", className)}>
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{label}: All</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  if (!disabled || !disabledReason) return select;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="inline-flex cursor-not-allowed rounded-md">
          {select}
        </span>
      </TooltipTrigger>
      <TooltipContent>{disabledReason}</TooltipContent>
    </Tooltip>
  );
}

function SearchInput({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}) {
  const [local, setLocal] = React.useState(value ?? "");
  const [focused, setFocused] = React.useState(false);
  // When unfocused, always show the URL value so external changes (e.g. Clear)
  // are reflected without syncing props into state via an effect.
  const display = focused ? local : value ?? "";

  React.useEffect(() => {
    if (!focused) return;
    const handle = window.setTimeout(() => {
      const next = local.trim() ? local.trim() : undefined;
      if (next !== value) onChange(next);
    }, 250);
    return () => window.clearTimeout(handle);
  }, [local, focused, value, onChange]);

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={display}
        onChange={(event) => setLocal(event.target.value)}
        onFocus={() => {
          setLocal(value ?? "");
          setFocused(true);
        }}
        onBlur={() => {
          setFocused(false);
          const next = local.trim() ? local.trim() : undefined;
          if (next !== value) onChange(next);
        }}
        placeholder="Search issues…"
        aria-label="Search issues"
        className="h-8 w-[200px] pl-8 text-xs"
      />
    </div>
  );
}

export interface WorkFiltersProps {
  projects: Project[];
  sprints: Sprint[];
  filters: WorkFilters;
  activeFilterCount: number;
  onFilterChange: (patch: Partial<WorkFilters>) => void;
  onClearAll: () => void;
}

/** URL-driven filter bar for My Work (spec §7.3). */
function WorkFiltersBar({
  projects,
  sprints,
  filters,
  activeFilterCount,
  onFilterChange,
  onClearAll,
}: WorkFiltersProps) {
  const sprintDisabled = !filters.project;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <FilterSelect
        label="Project"
        value={filters.project}
        onChange={(project) => onFilterChange({ project, sprint: undefined })}
        options={projects.map((project) => ({ value: project.id, label: project.name }))}
      />
      <FilterSelect
        label="Status"
        value={filters.status}
        onChange={(status) => onFilterChange({ status })}
        options={STATUS_CATEGORIES.map((category) => ({
          value: category,
          label: STATUS_LABELS[category] ?? category,
        }))}
      />
      <FilterSelect
        label="Priority"
        value={filters.priority?.[0]}
        onChange={(priority) =>
          onFilterChange({ priority: priority ? [priority as Priority] : undefined })
        }
        options={PRIORITIES.map((priority) => ({
          value: priority,
          label: getPriorityMeta(priority).label,
        }))}
      />
      <FilterSelect
        label="Type"
        value={filters.type?.[0]}
        onChange={(type) => onFilterChange({ type: type ? [type as IssueType] : undefined })}
        options={ISSUE_TYPES.map((type) => ({
          value: type,
          label: getIssueTypeMeta(type).label,
        }))}
      />
      <FilterSelect
        label="Sprint"
        value={filters.sprint}
        onChange={(sprint) => onFilterChange({ sprint })}
        disabled={sprintDisabled}
        disabledReason="Select a project to filter by sprint"
        options={sprints.map((sprint) => ({ value: sprint.id, label: sprint.name }))}
      />
      <FilterSelect
        label="Due"
        value={filters.due}
        onChange={(due) => onFilterChange({ due: due as WorkFilters["due"] })}
        options={Object.entries(DUE_LABELS).map(([value, label]) => ({ value, label }))}
      />
      <SearchInput value={filters.q} onChange={(q) => onFilterChange({ q })} />
      {activeFilterCount > 0 ? (
        <Button variant="ghost" size="sm" onClick={onClearAll}>
          <X />
          Clear
        </Button>
      ) : null}
    </div>
  );
}

export { WorkFiltersBar };
