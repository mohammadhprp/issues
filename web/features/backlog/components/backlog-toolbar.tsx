"use client";

import {
  CircleUserRound,
  Flag,
  Layers,
  ListFilter,
  ListTodo,
  Rows3,
  Search,
  Tag,
  Timer,
  X,
} from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { sprintSelectOptions } from "@/features/sprints/lib";
import {
  ISSUE_TYPES,
  PRIORITIES,
  getIssueTypeMeta,
  getPriorityMeta,
} from "@/lib/issue-meta";
import { cn } from "@/lib/utils";
import type { Label, Member, Sprint } from "@/types";

import type { IssueFilters } from "@/features/board/lib/filters";
import type { BacklogView } from "../hooks/use-backlog-filters";

type FilterKey = Exclude<keyof IssueFilters, "q">;

interface FilterField {
  key: FilterKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  options: { value: string; label: string }[];
  emptyValue: string;
  emptyLabel: string;
}

const FILTER_LABELS: Record<keyof IssueFilters, string> = {
  q: "Search",
  assignee: "Assignee",
  priority: "Priority",
  type: "Type",
  label: "Label",
  sprint: "Sprint",
};

export interface BacklogToolbarProps {
  filters: IssueFilters;
  onChange: (patch: Partial<IssueFilters>) => void;
  onClear: () => void;
  activeCount: number;
  members: Member[];
  labels: Label[];
  sprints: Sprint[];
  resultCount: number;
  epicsHref: string;
  sort: string;
  onSortChange: (value: string) => void;
  sortOptions: readonly { value: string; label: string }[];
  view: BacklogView;
  onViewChange: (view: BacklogView) => void;
  groupByEpic: boolean;
  onToggleGroupByEpic: () => void;
}

/**
 * Backlog toolbar: search, a single consolidated "Filters" popover (assignee,
 * priority, type, label, sprint), sort, grouping and the list/planning toggle.
 * Active filters surface as removable chips so the applied state stays visible
 * without a row of dropdowns.
 */
export function BacklogToolbar({
  filters,
  onChange,
  onClear,
  activeCount,
  members,
  labels,
  sprints,
  resultCount,
  epicsHref,
  sort,
  onSortChange,
  sortOptions,
  view,
  onViewChange,
  groupByEpic,
  onToggleGroupByEpic,
}: BacklogToolbarProps) {
  const [open, setOpen] = React.useState(false);

  const filtersMenu = React.useMemo<FilterField[]>(() => {
    const fields: FilterField[] = [
      {
        key: "assignee",
        label: "Assignee",
        icon: CircleUserRound,
        options: [
          { value: "unassigned", label: "Unassigned" },
          ...members.map((member) => ({ value: member.user_id, label: member.name })),
        ],
        emptyValue: "",
        emptyLabel: "Anyone",
      },
      {
        key: "priority",
        label: "Priority",
        icon: Flag,
        options: PRIORITIES.map((priority) => ({
          value: priority,
          label: getPriorityMeta(priority).label,
        })),
        emptyValue: "",
        emptyLabel: "Any priority",
      },
      {
        key: "type",
        label: "Type",
        icon: Layers,
        options: ISSUE_TYPES.map((type) => ({
          value: type,
          label: getIssueTypeMeta(type).label,
        })),
        emptyValue: "",
        emptyLabel: "Any type",
      },
    ];

    if (labels.length > 0) {
      fields.push({
        key: "label",
        label: "Label",
        icon: Tag,
        options: labels.map((label) => ({ value: label.id, label: label.name })),
        emptyValue: "",
        emptyLabel: "Any label",
      });
    }

    if (sprints.length > 0) {
      fields.push({
        key: "sprint",
        label: "Sprint",
        icon: Timer,
        options: [
          { value: "none", label: "Backlog" },
          ...sprintSelectOptions(sprints).map((option) => ({
            value: option.value,
            label: option.label,
          })),
        ],
        emptyValue: "",
        emptyLabel: "Any sprint",
      });
    }

    return fields;
  }, [labels, members, sprints]);

  const chips = React.useMemo(() => {
    const items: { key: keyof IssueFilters; label: string; value: string }[] = [];

    if (filters.q.trim()) {
      items.push({ key: "q", label: FILTER_LABELS.q, value: filters.q.trim() });
    }
    if (filters.assignee) {
      const member = members.find((item) => item.user_id === filters.assignee);
      items.push({
        key: "assignee",
        label: FILTER_LABELS.assignee,
        value:
          filters.assignee === "unassigned"
            ? "Unassigned"
            : (member?.name ?? "Unknown"),
      });
    }
    if (filters.priority) {
      items.push({
        key: "priority",
        label: FILTER_LABELS.priority,
        value: getPriorityMeta(filters.priority).label,
      });
    }
    if (filters.type) {
      items.push({
        key: "type",
        label: FILTER_LABELS.type,
        value: getIssueTypeMeta(filters.type).label,
      });
    }
    if (filters.label) {
      const label = labels.find((item) => item.id === filters.label);
      items.push({
        key: "label",
        label: FILTER_LABELS.label,
        value: label?.name ?? "Unknown",
      });
    }
    if (filters.sprint) {
      const sprint =
        filters.sprint === "none"
          ? null
          : (sprints.find((item) => item.id === filters.sprint) ?? null);
      items.push({
        key: "sprint",
        label: FILTER_LABELS.sprint,
        value: filters.sprint === "none" ? "Backlog" : (sprint?.name ?? "Unknown"),
      });
    }

    return items;
  }, [filters, labels, members, sprints]);

  const clearFilter = (key: keyof IssueFilters) => {
    onChange({ [key]: "" } as Partial<IssueFilters>);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filters.q}
            onChange={(event) => onChange({ q: event.target.value })}
            placeholder="Search issues…"
            aria-label="Search issues"
            className="h-8 pl-8 text-xs"
          />
        </div>

        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              variant={activeCount > 0 ? "secondary" : "outline"}
              size="sm"
              className="h-8 gap-1.5 text-xs"
              aria-label={
                activeCount > 0
                  ? `Filters, ${activeCount} active`
                  : "Filters"
              }
            >
              <ListFilter />
              Filters
              {activeCount > 0 ? (
                <Badge variant="muted" className="px-1 tabular-nums">
                  {activeCount}
                </Badge>
              ) : null}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-72 p-3">
            <div className="flex items-center justify-between pb-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Filters
              </span>
              {activeCount > 0 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-xs"
                  onClick={onClear}
                >
                  Clear all
                </Button>
              ) : null}
            </div>

            <div className="space-y-3">
              {filtersMenu.map((field) => {
                const current = filters[field.key];
                return (
                  <div key={field.key} className="space-y-1.5">
                    <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                      <field.icon className="size-3.5" aria-hidden />
                      {field.label}
                    </span>
                    <SearchableSelect
                      value={current || null}
                      onValueChange={(value) => onChange({ [field.key]: value ?? "" })}
                      options={field.options}
                      placeholder={field.emptyLabel}
                      searchPlaceholder={`Search ${field.label.toLowerCase()}…`}
                      clearable
                      clearLabel={field.emptyLabel}
                      aria-label={`Filter by ${field.label.toLowerCase()}`}
                      className="h-8 w-full text-xs"
                    />
                  </div>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>

        {activeCount > 0 ? (
          <IconButton
            label="Clear all filters"
            icon={<X />}
            size="icon-sm"
            variant="ghost"
            onClick={onClear}
          />
        ) : null}

        <SearchableSelect
          value={sort}
          onValueChange={(value) => value && onSortChange(value)}
          options={sortOptions.map((option) => ({
            value: option.value,
            label: option.label,
          }))}
          placeholder="Sort"
          searchPlaceholder="Search sorts…"
          aria-label="Sort issues"
          className="h-8 w-[150px] text-xs"
        />

        <Link
          href={epicsHref}
          className={cn(
            "flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors",
            "hover:bg-accent hover:text-accent-foreground",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          )}
        >
          <Layers />
          Epics
        </Link>

        {view === "list" ? (
          <Button
            variant={groupByEpic ? "secondary" : "outline"}
            size="sm"
            className="h-8 gap-1.5 text-xs"
            aria-pressed={groupByEpic}
            onClick={onToggleGroupByEpic}
          >
            <Layers />
            Group by epic
          </Button>
        ) : null}

        <div className="flex items-center rounded-md border border-border p-0.5">
          <Button
            variant={view === "list" ? "secondary" : "ghost"}
            size="sm"
            className="h-7 gap-1.5 text-xs"
            aria-pressed={view === "list"}
            onClick={() => onViewChange("list")}
          >
            <Rows3 />
            List
          </Button>
          <Button
            variant={view === "planning" ? "secondary" : "ghost"}
            size="sm"
            className="h-7 gap-1.5 text-xs"
            aria-pressed={view === "planning"}
            onClick={() => onViewChange("planning")}
          >
            <ListTodo />
            Sprint Planning
          </Button>
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <span className="ml-auto text-xs tabular-nums text-muted-foreground">
              {resultCount} issue{resultCount === 1 ? "" : "s"}
            </span>
          </TooltipTrigger>
          <TooltipContent>Matching issues after filters</TooltipContent>
        </Tooltip>
      </div>

      {chips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Active filters">
          {chips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 py-0.5 pl-2 pr-0.5 text-xs text-foreground"
            >
              <span className="text-muted-foreground">{chip.label}:</span>
              <span className="max-w-[160px] truncate font-medium">{chip.value}</span>
              <button
                type="button"
                onClick={() => clearFilter(chip.key)}
                aria-label={`Remove ${chip.label} filter`}
                className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-3" aria-hidden />
              </button>
            </span>
          ))}
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-xs"
            onClick={onClear}
          >
            Clear all
          </Button>
        </div>
      ) : null}
    </div>
  );
}
