"use client";

import { ListFilter, Search } from "lucide-react";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ISSUE_TYPES, PRIORITIES, getIssueTypeMeta, getPriorityMeta } from "@/lib/issue-meta";
import { sprintSelectOptions } from "@/features/sprints/lib";
import { cn } from "@/lib/utils";
import type { Label, Member, Sprint } from "@/types";

import type { IssueFilters } from "@/features/board/lib/filters";

interface FilterOption {
  value: string;
  label: string;
}

interface FilterSelectProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  options: FilterOption[];
  ariaLabel: string;
  className?: string;
}

function FilterSelect({
  value,
  onChange,
  placeholder,
  options,
  ariaLabel,
  className,
}: FilterSelectProps) {
  return (
    <SearchableSelect
      value={value || null}
      onValueChange={(next) => onChange(next ?? "")}
      options={options}
      placeholder={placeholder}
      searchPlaceholder={`Search ${placeholder.toLowerCase()}…`}
      clearable
      clearLabel={placeholder}
      aria-label={ariaLabel}
      className={cn("h-8 w-auto min-w-[128px] text-xs", className)}
    />
  );
}

export interface IssueFilterBarProps {
  filters: IssueFilters;
  onChange: (patch: Partial<IssueFilters>) => void;
  onClear: () => void;
  activeCount: number;
  members: Member[];
  labels: Label[];
  sprints: Sprint[];
  showSprint?: boolean;
  searchPlaceholder?: string;
  resultCount?: number;
  /** Extra controls (view toggles, grouping, sort) rendered at the end. */
  children?: React.ReactNode;
}

/** Shared dense filter toolbar for the Board and Backlog screens. */
function IssueFilterBar({
  filters,
  onChange,
  onClear,
  activeCount,
  members,
  labels,
  sprints,
  showSprint = true,
  searchPlaceholder = "Search issues…",
  resultCount,
  children,
}: IssueFilterBarProps) {
  const assigneeOptions = React.useMemo<FilterOption[]>(
    () => [
      { value: "unassigned", label: "Unassigned" },
      ...members.map((member) => ({ value: member.user_id, label: member.name })),
    ],
    [members],
  );

  const priorityOptions = React.useMemo<FilterOption[]>(
    () => PRIORITIES.map((priority) => ({ value: priority, label: getPriorityMeta(priority).label })),
    [],
  );

  const typeOptions = React.useMemo<FilterOption[]>(
    () => ISSUE_TYPES.map((type) => ({ value: type, label: getIssueTypeMeta(type).label })),
    [],
  );

  const labelOptions = React.useMemo<FilterOption[]>(
    () => labels.map((label) => ({ value: label.id, label: label.name })),
    [labels],
  );

  const sprintOptions = React.useMemo<FilterOption[]>(
    () => [
      { value: "none", label: "Backlog" },
      ...sprintSelectOptions(sprints).map((option) => ({
        value: option.value,
        label: option.label,
      })),
    ],
    [sprints],
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={filters.q}
          onChange={(event) => onChange({ q: event.target.value })}
          placeholder={searchPlaceholder}
          aria-label="Search issues"
          className="h-8 pl-8 text-xs"
        />
      </div>

      <FilterSelect
        ariaLabel="Filter by assignee"
        placeholder="Assignee"
        value={filters.assignee}
        onChange={(value) => onChange({ assignee: value })}
        options={assigneeOptions}
      />
      <FilterSelect
        ariaLabel="Filter by priority"
        placeholder="Priority"
        value={filters.priority}
        onChange={(value) => onChange({ priority: value })}
        options={priorityOptions}
      />
      <FilterSelect
        ariaLabel="Filter by type"
        placeholder="Type"
        value={filters.type}
        onChange={(value) => onChange({ type: value })}
        options={typeOptions}
      />
      {labels.length > 0 ? (
        <FilterSelect
          ariaLabel="Filter by label"
          placeholder="Label"
          value={filters.label}
          onChange={(value) => onChange({ label: value })}
          options={labelOptions}
        />
      ) : null}
      {showSprint && sprints.length > 0 ? (
        <FilterSelect
          ariaLabel="Filter by sprint"
          placeholder="Sprint"
          value={filters.sprint}
          onChange={(value) => onChange({ sprint: value })}
          options={sprintOptions}
        />
      ) : null}

      {activeCount > 0 ? (
        <Button variant="ghost" size="sm" onClick={onClear} className="h-8 gap-1.5 text-xs">
          <ListFilter />
          Clear
          <Badge variant="muted" className="px-1">
            {activeCount}
          </Badge>
        </Button>
      ) : null}

      {typeof resultCount === "number" ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="ml-auto text-xs tabular-nums text-muted-foreground">
              {resultCount} issue{resultCount === 1 ? "" : "s"}
            </span>
          </TooltipTrigger>
          <TooltipContent>Matching issues after filters</TooltipContent>
        </Tooltip>
      ) : null}

      {children}
    </div>
  );
}

export { IssueFilterBar };
