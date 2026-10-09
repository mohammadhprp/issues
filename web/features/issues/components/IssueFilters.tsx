"use client";

import { Check, ChevronDown, ListFilter, Search, SlidersHorizontal, X } from "lucide-react";
import * as React from "react";

import { AssigneePicker } from "@/components/domain/assignee-picker";
import { getIssueTypeMeta, getPriorityMeta, getStatusMeta } from "@/lib/issue-meta";
import { sprintSelectOptions } from "@/features/sprints/lib";
import { cn } from "@/lib/utils";
import type {
  IssueSummary,
  IssueType,
  Label,
  Member,
  Priority,
  ProjectStatus,
  Sprint,
} from "@/types";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PropertyMenu, type PropertyOption } from "@/components/issues/property-menu";

import type { IssueFilterState, IssueViewMode } from "../types";

export interface IssueFiltersProps {
  statuses: ProjectStatus[];
  labels: Label[];
  members: Member[];
  sprints: Sprint[];
  epics: IssueSummary[];
  filters: IssueFilterState;
  sort: string;
  activeFilterCount: number;
  onFilterChange: (patch: Partial<IssueFilterState>) => void;
  onClearFilter: (key: keyof IssueFilterState) => void;
  onClearAll: () => void;
  onSortChange: (sort: string) => void;
  view: IssueViewMode;
  onViewChange: (view: IssueViewMode) => void;
  onCreate: () => void;
}

export const SORT_OPTIONS: PropertyOption[] = [
  { value: "-updated_at", label: "Recently updated" },
  { value: "-created_at", label: "Recently created" },
  { value: "priority", label: "Priority" },
  { value: "-due_date", label: "Due date" },
  { value: "title", label: "Title" },
  { value: "key", label: "Key" },
];

function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function FilterField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <span className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      {children}
    </div>
  );
}

function MultiFilter({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: PropertyOption[];
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");

  const filtered = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return options;
    return options.filter((option) => option.label.toLowerCase().includes(needle));
  }, [options, query]);

  const toggle = (option: string) => {
    onChange(
      value.includes(option)
        ? value.filter((item) => item !== option)
        : [...value, option],
    );
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="w-full justify-between font-normal text-muted-foreground"
        >
          <span className="truncate">
            {value.length === 0 ? label : `${label}: ${value.length}`}
          </span>
          <ChevronDown className="size-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-56 p-0">
        <div className="flex items-center gap-2 border-b border-border px-3 py-2">
          <Search className="size-3.5 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search ${label.toLowerCase()}…`}
            aria-label={`Search ${label}`}
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>
        <div className="max-h-64 overflow-y-auto p-1" role="listbox" aria-label={label}>
          {filtered.length === 0 ? (
            <p className="px-2 py-6 text-center text-xs text-muted-foreground">
              No matches.
            </p>
          ) : (
            filtered.map((option) => {
              const checked = value.includes(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={checked}
                  onClick={() => toggle(option.value)}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-foreground transition-colors hover:bg-accent"
                >
                  {option.leading}
                  <span className="flex-1 truncate text-left">{option.label}</span>
                  {checked ? <Check className="size-4" /> : null}
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** URL-driven filter toolbar: search, filter panel, active chips and sort. */
export function IssueFilters({
  statuses,
  labels,
  members,
  sprints,
  epics,
  filters,
  sort,
  activeFilterCount,
  onFilterChange,
  onClearFilter,
  onClearAll,
  onSortChange,
  view,
  onViewChange,
  onCreate,
}: IssueFiltersProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState(filters.q ?? "");
  const debouncedQuery = useDebounced(query, 300);
  const firstRun = React.useRef(true);

  React.useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    const next = debouncedQuery.trim();
    if ((filters.q ?? "") !== next) onFilterChange({ q: next || undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQuery]);

  const handleClearAll = React.useCallback(() => {
    setQuery("");
    onClearAll();
  }, [onClearAll]);

  const memberById = React.useMemo(
    () => new Map(members.map((member) => [member.user_id, member])),
    [members],
  );
  const statusById = React.useMemo(
    () => new Map(statuses.map((status) => [status.id, status])),
    [statuses],
  );
  const sprintById = React.useMemo(
    () => new Map(sprints.map((sprint) => [sprint.id, sprint])),
    [sprints],
  );
  const epicById = React.useMemo(
    () => new Map(epics.map((epic) => [epic.id, epic])),
    [epics],
  );
  const labelById = React.useMemo(
    () => new Map(labels.map((label) => [label.id, label])),
    [labels],
  );

  const statusOptions: PropertyOption[] = statuses.map((status) => {
    const meta = getStatusMeta(status.category);
    const Icon = meta.icon;
    return {
      value: status.id,
      label: status.name,
      leading: <Icon className="size-3.5" style={{ color: meta.color }} aria-hidden />,
    };
  });
  const priorityOptions: PropertyOption[] = (["urgent", "high", "medium", "low"] as const).map(
    (priority) => {
      const meta = getPriorityMeta(priority);
      const Icon = meta.icon;
      return {
        value: priority,
        label: meta.label,
        leading: <Icon className="size-3.5" style={{ color: meta.color }} aria-hidden />,
      };
    },
  );
  const typeOptions: PropertyOption[] = (["epic", "story", "task", "bug", "subtask"] as const).map(
    (type) => {
      const meta = getIssueTypeMeta(type);
      const Icon = meta.icon;
      return {
        value: type,
        label: meta.label,
        leading: <Icon className="size-3.5" style={{ color: meta.color }} aria-hidden />,
      };
    },
  );

  const chips: Array<{ key: keyof IssueFilterState; label: string }> = [];
  if (filters.status) {
    chips.push({ key: "status", label: `Status: ${statusById.get(filters.status)?.name ?? filters.status}` });
  }
  if (filters.priority?.length) {
    chips.push({
      key: "priority",
      label: `Priority: ${filters.priority.map((p) => getPriorityMeta(p).label).join(", ")}`,
    });
  }
  if (filters.type?.length) {
    chips.push({
      key: "type",
      label: `Type: ${filters.type.map((t) => getIssueTypeMeta(t).label).join(", ")}`,
    });
  }
  if (filters.assignee) {
    chips.push({ key: "assignee", label: `Assignee: ${memberById.get(filters.assignee)?.name ?? filters.assignee}` });
  }
  if (filters.reporter) {
    chips.push({ key: "reporter", label: `Reporter: ${memberById.get(filters.reporter)?.name ?? filters.reporter}` });
  }
  if (filters.sprint) {
    chips.push({ key: "sprint", label: `Sprint: ${sprintById.get(filters.sprint)?.name ?? filters.sprint}` });
  }
  if (filters.epic) {
    chips.push({ key: "epic", label: `Epic: ${epicById.get(filters.epic)?.title ?? filters.epic}` });
  }
  if (filters.label) {
    chips.push({ key: "label", label: `Label: ${labelById.get(filters.label)?.name ?? filters.label}` });
  }
  if (filters.due) {
    chips.push({ key: "due", label: filters.due === "overdue" ? "Overdue" : "Due this week" });
  }
  if (filters.due_from || filters.due_to) {
    chips.push({
      key: "due_from",
      label: `Due ${filters.due_from ?? "…"} → ${filters.due_to ?? "…"}`,
    });
  }
  if (filters.created_from || filters.created_to) {
    chips.push({
      key: "created_from",
      label: `Created ${filters.created_from ?? "…"} → ${filters.created_to ?? "…"}`,
    });
  }
  if (filters.updated_from || filters.updated_to) {
    chips.push({
      key: "updated_from",
      label: `Updated ${filters.updated_from ?? "…"} → ${filters.updated_to ?? "…"}`,
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[12rem] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search issues…"
            aria-label="Search issues"
            className="h-8 pl-8"
          />
        </div>

        <Button
          variant={open || activeFilterCount > 0 ? "secondary" : "outline"}
          size="sm"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          className="h-8 gap-1.5"
        >
          <ListFilter />
          Filters
          {activeFilterCount > 0 ? (
            <Badge variant="default" className="ml-0.5 px-1 py-0">
              {activeFilterCount}
            </Badge>
          ) : null}
        </Button>

        <PropertyMenu
          label="Sort issues"
          value={sort}
          options={SORT_OPTIONS}
          allowClear={false}
          align="end"
          onChange={(value) => value && onSortChange(value)}
        >
          <Button variant="outline" size="sm" className="h-8 gap-1.5">
            <SlidersHorizontal />
            <span className="hidden sm:inline">
              {SORT_OPTIONS.find((option) => option.value === sort)?.label ?? "Sort"}
            </span>
          </Button>
        </PropertyMenu>

        <div className="flex items-center rounded-md border border-border p-0.5">
          <button
            type="button"
            onClick={() => onViewChange("list")}
            aria-pressed={view === "list"}
            className={cn(
              "rounded px-2 py-1 text-xs font-medium transition-colors",
              view === "list" ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            List
          </button>
          <button
            type="button"
            onClick={() => onViewChange("board")}
            aria-pressed={view === "board"}
            className={cn(
              "rounded px-2 py-1 text-xs font-medium transition-colors",
              view === "board" ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            Board
          </button>
        </div>

        <Button size="sm" className="h-8" onClick={onCreate}>
          New issue
        </Button>
      </div>

      {open ? (
        <div className="grid gap-3 rounded-lg border border-border bg-card p-3 sm:grid-cols-2 lg:grid-cols-4">
          <FilterField label="Status">
            <PropertyMenu
              label="Filter by status"
              value={filters.status}
              options={statusOptions}
              allowClear
              clearLabel="Any status"
              searchable
              onChange={(value) => onFilterChange({ status: value ?? undefined })}
            >
              <Button variant="outline" size="sm" className="w-full justify-start font-normal text-muted-foreground">
                {filters.status ? statusById.get(filters.status)?.name ?? "Status" : "Any status"}
              </Button>
            </PropertyMenu>
          </FilterField>

          <FilterField label="Priority">
            <MultiFilter
              label="Priority"
              options={priorityOptions}
              value={filters.priority ?? []}
              onChange={(next) => onFilterChange({ priority: next as Priority[] })}
            />
          </FilterField>

          <FilterField label="Type">
            <MultiFilter
              label="Type"
              options={typeOptions}
              value={filters.type ?? []}
              onChange={(next) => onFilterChange({ type: next as IssueType[] })}
            />
          </FilterField>

          <FilterField label="Assignee">
            <AssigneePicker
              value={filters.assignee ?? null}
              members={members}
              onChange={(userId) => onFilterChange({ assignee: userId ?? undefined })}
              className="h-8"
            />
          </FilterField>

          <FilterField label="Reporter">
            <AssigneePicker
              value={filters.reporter ?? null}
              members={members}
              placeholder="Any reporter"
              onChange={(userId) => onFilterChange({ reporter: userId ?? undefined })}
              className="h-8"
            />
          </FilterField>

          <FilterField label="Sprint">
            <PropertyMenu
              label="Filter by sprint"
              value={filters.sprint}
              options={sprintSelectOptions(sprints).map((option) => ({
                value: option.value,
                label: option.label,
                hint: option.description,
              }))}
              allowClear
              clearLabel="Any sprint"
              searchable
              onChange={(value) => onFilterChange({ sprint: value ?? undefined })}
            >
              <Button variant="outline" size="sm" className="w-full justify-start font-normal text-muted-foreground">
                {filters.sprint ? sprintById.get(filters.sprint)?.name ?? "Sprint" : "Any sprint"}
              </Button>
            </PropertyMenu>
          </FilterField>

          <FilterField label="Epic">
            <PropertyMenu
              label="Filter by epic"
              value={filters.epic}
              options={epics.map((epic) => ({ value: epic.id, label: epic.title, hint: epic.key }))}
              allowClear
              clearLabel="Any epic"
              searchable
              onChange={(value) => onFilterChange({ epic: value ?? undefined })}
            >
              <Button variant="outline" size="sm" className="w-full justify-start font-normal text-muted-foreground">
                {filters.epic ? epicById.get(filters.epic)?.title ?? "Epic" : "Any epic"}
              </Button>
            </PropertyMenu>
          </FilterField>

          <FilterField label="Label">
            <PropertyMenu
              label="Filter by label"
              value={filters.label}
              options={labels.map((label) => ({ value: label.id, label: label.name }))}
              allowClear
              clearLabel="Any label"
              searchable
              onChange={(value) => onFilterChange({ label: value ?? undefined })}
            >
              <Button variant="outline" size="sm" className="w-full justify-start font-normal text-muted-foreground">
                {filters.label ? labelById.get(filters.label)?.name ?? "Label" : "Any label"}
              </Button>
            </PropertyMenu>
          </FilterField>

          <FilterField label="Due">
            <PropertyMenu
              label="Filter by due date"
              value={filters.due}
              options={[
                { value: "overdue", label: "Overdue" },
                { value: "this_week", label: "Due this week" },
              ]}
              allowClear
              clearLabel="Any due date"
              onChange={(value) => onFilterChange({ due: (value as IssueFilterState["due"]) ?? undefined })}
            >
              <Button variant="outline" size="sm" className="w-full justify-start font-normal text-muted-foreground">
                {filters.due === "overdue" ? "Overdue" : filters.due === "this_week" ? "Due this week" : "Any due date"}
              </Button>
            </PropertyMenu>
          </FilterField>

          <FilterField label="Due range">
            <div className="flex items-center gap-1">
              <DatePicker
                value={filters.due_from}
                onChange={(value) => onFilterChange({ due_from: value ?? undefined })}
                placeholder="From"
                ariaLabel="Due from"
                className="[&_button]:h-8"
              />
              <DatePicker
                value={filters.due_to}
                onChange={(value) => onFilterChange({ due_to: value ?? undefined })}
                placeholder="To"
                ariaLabel="Due to"
                className="[&_button]:h-8"
              />
            </div>
          </FilterField>

          <FilterField label="Created range">
            <div className="flex items-center gap-1">
              <DatePicker
                value={filters.created_from}
                onChange={(value) => onFilterChange({ created_from: value ?? undefined })}
                placeholder="From"
                ariaLabel="Created from"
                className="[&_button]:h-8"
              />
              <DatePicker
                value={filters.created_to}
                onChange={(value) => onFilterChange({ created_to: value ?? undefined })}
                placeholder="To"
                ariaLabel="Created to"
                className="[&_button]:h-8"
              />
            </div>
          </FilterField>

          <FilterField label="Updated range">
            <div className="flex items-center gap-1">
              <DatePicker
                value={filters.updated_from}
                onChange={(value) => onFilterChange({ updated_from: value ?? undefined })}
                placeholder="From"
                ariaLabel="Updated from"
                className="[&_button]:h-8"
              />
              <DatePicker
                value={filters.updated_to}
                onChange={(value) => onFilterChange({ updated_to: value ?? undefined })}
                placeholder="To"
                ariaLabel="Updated to"
                className="[&_button]:h-8"
              />
            </div>
          </FilterField>

          <div className="flex items-end">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClearAll}
              disabled={activeFilterCount === 0 && !filters.q}
              className="h-8"
            >
              Clear all
            </Button>
          </div>
        </div>
      ) : null}

      {chips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => {
                if (chip.key === "due_from") {
                  onFilterChange({ due_from: undefined, due_to: undefined });
                  return;
                }
                if (chip.key === "created_from") {
                  onFilterChange({ created_from: undefined, created_to: undefined });
                  return;
                }
                if (chip.key === "updated_from") {
                  onFilterChange({ updated_from: undefined, updated_to: undefined });
                  return;
                }
                onClearFilter(chip.key);
              }}
              className="group inline-flex items-center gap-1 rounded-full border border-border bg-muted/50 px-2 py-0.5 text-2xs font-medium text-foreground transition-colors hover:bg-accent"
            >
              {chip.label}
              <X className="size-3 text-muted-foreground group-hover:text-foreground" />
            </button>
          ))}
          <button
            type="button"
            onClick={handleClearAll}
            className="text-2xs font-medium text-muted-foreground hover:text-foreground"
          >
            Clear all
          </button>
        </div>
      ) : null}
    </div>
  );
}
