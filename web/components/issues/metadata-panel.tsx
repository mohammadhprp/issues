"use client";

import * as React from "react";

import { AssigneePicker } from "@/components/domain/assignee-picker";
import { LabelPicker } from "@/components/domain/label-picker";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { sprintSelectOptions } from "@/features/sprints/lib";
import { getIssueTypeMeta, getPriorityMeta, getStatusMeta } from "@/lib/issue-meta";
import { cn } from "@/lib/utils";
import type {
  Issue,
  IssueSummary,
  Label,
  Member,
  Project,
  ProjectStatus,
  Sprint,
  User,
} from "@/types";

import type { UpdateIssueInput } from "../../features/issues/api";
import { PropertyMenu, type PropertyOption } from "./property-menu";

export interface MetadataPanelProps {
  issue: Issue;
  project: Project;
  statuses: ProjectStatus[];
  labels: Label[];
  members: Member[];
  sprints: Sprint[];
  epics: IssueSummary[];
  onUpdate: (
    patch: UpdateIssueInput,
    optimistic?: { issue?: Partial<Issue>; summary?: Partial<IssueSummary> },
  ) => void;
  disabled?: boolean;
}

function memberToUser(member: Member): User {
  return {
    id: member.user_id,
    email: member.email,
    name: member.name,
    avatar_url: member.avatar_url,
    timezone: "UTC",
    is_super_admin: false,
    created_at: member.created_at,
  };
}

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 py-1">
      <span className="w-28 shrink-0 text-xs text-muted-foreground">{label}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

const triggerClass =
  "flex h-7 w-full items-center gap-1.5 rounded-md px-1.5 text-left text-sm text-foreground transition-colors hover:bg-accent focus-visible:bg-accent disabled:pointer-events-none";

/** Side metadata with every field inline-editable via `PATCH /issues/{id}`. */
export function MetadataPanel({
  issue,
  project,
  statuses,
  labels,
  members,
  sprints,
  epics,
  onUpdate,
  disabled,
}: MetadataPanelProps) {
  const statusOptions = React.useMemo<PropertyOption[]>(
    () =>
      [...statuses]
        .sort((a, b) => a.position - b.position)
        .map((status) => {
          const meta = getStatusMeta(status.category);
          const Icon = meta.icon;
          return {
            value: status.id,
            label: status.name,
            leading: <Icon className="size-3.5" style={{ color: meta.color }} aria-hidden />,
          };
        }),
    [statuses],
  );

  const priorityOptions = React.useMemo<PropertyOption[]>(
    () =>
      (["urgent", "high", "medium", "low"] as const).map((priority) => {
        const meta = getPriorityMeta(priority);
        const Icon = meta.icon;
        return {
          value: priority,
          label: meta.label,
          leading: <Icon className="size-3.5" style={{ color: meta.color }} aria-hidden />,
        };
      }),
    [],
  );

  const typeOptions = React.useMemo<PropertyOption[]>(
    () =>
      (["epic", "story", "task", "bug", "subtask"] as const).map((type) => {
        const meta = getIssueTypeMeta(type);
        const Icon = meta.icon;
        return {
          value: type,
          label: meta.label,
          leading: <Icon className="size-3.5" style={{ color: meta.color }} aria-hidden />,
        };
      }),
    [],
  );

  const sprintOptions = React.useMemo<PropertyOption[]>(
    () =>
      sprintSelectOptions(sprints).map((option) => ({
        value: option.value,
        label: option.label,
        hint: option.description,
      })),
    [sprints],
  );

  const epicOptions = React.useMemo<PropertyOption[]>(
    () =>
      epics
        .filter((epic) => epic.id !== issue.id)
        .map((epic) => ({ value: epic.id, label: epic.title, hint: epic.key })),
    [epics, issue.id],
  );

  const status = statuses.find((item) => item.id === issue.status.id) ?? issue.status;
  const statusMeta = getStatusMeta(status.category);
  const StatusIcon = statusMeta.icon;
  const priorityMeta = getPriorityMeta(issue.priority);
  const PriorityIcon = priorityMeta.icon;
  const typeMeta = getIssueTypeMeta(issue.type);
  const TypeIcon = typeMeta.icon;
  const sprint = sprints.find((item) => item.id === issue.sprint_id) ?? null;
  const epic = epics.find((item) => item.id === issue.epic_id) ?? null;

  return (
    <div role="group" aria-label="Issue properties" className="space-y-0.5">
      <Row label="Status">
        <PropertyMenu
          label="Status"
          value={status.id}
          options={statusOptions}
          allowClear={false}
          onChange={(value) =>
            value && onUpdate({ status_id: value }, { issue: { status }, summary: { status } })
          }
          disabled={disabled}
        >
          <button type="button" className={triggerClass} disabled={disabled}>
            <StatusIcon className="size-3.5" style={{ color: statusMeta.color }} aria-hidden />
            <span className="truncate">{status.name}</span>
          </button>
        </PropertyMenu>
      </Row>

      <Row label="Assignee">
        <AssigneePicker
          value={issue.assignee?.id ?? null}
          members={members}
          disabled={disabled}
          className="h-7 border-transparent bg-transparent px-1.5 shadow-none hover:bg-accent"
          onChange={(userId) => {
            const member = members.find((item) => item.user_id === userId);
            const user = member ? memberToUser(member) : null;
            onUpdate(
              { assignee_id: userId },
              { issue: { assignee: user }, summary: { assignee: user } },
            );
          }}
        />
      </Row>

      <Row label="Reporter">
        <AssigneePicker
          value={issue.reporter?.id ?? null}
          members={members}
          placeholder="No reporter"
          disabled={disabled}
          className="h-7 border-transparent bg-transparent px-1.5 shadow-none hover:bg-accent"
          onChange={(userId) => {
            const member = members.find((item) => item.user_id === userId);
            const user = member ? memberToUser(member) : null;
            onUpdate(
              { reporter_id: userId },
              { issue: { reporter: user }, summary: { reporter: user } },
            );
          }}
        />
      </Row>

      <Row label="Priority">
        <PropertyMenu
          label="Priority"
          value={issue.priority}
          options={priorityOptions}
          allowClear={false}
          onChange={(value) => value && onUpdate({ priority: value as Issue["priority"] })}
          disabled={disabled}
        >
          <button type="button" className={triggerClass} disabled={disabled}>
            <PriorityIcon className="size-3.5" style={{ color: priorityMeta.color }} aria-hidden />
            <span className="truncate">{priorityMeta.label}</span>
          </button>
        </PropertyMenu>
      </Row>

      <Row label="Type">
        <PropertyMenu
          label="Type"
          value={issue.type}
          options={typeOptions}
          allowClear={false}
          onChange={(value) => value && onUpdate({ type: value as Issue["type"] })}
          disabled={disabled}
        >
          <button type="button" className={triggerClass} disabled={disabled}>
            <TypeIcon className="size-3.5" style={{ color: typeMeta.color }} aria-hidden />
            <span className="truncate">{typeMeta.label}</span>
          </button>
        </PropertyMenu>
      </Row>

      <Row label="Sprint">
        <PropertyMenu
          label="Sprint"
          value={issue.sprint_id}
          options={sprintOptions}
          allowClear
          clearLabel="No sprint"
          searchable
          onChange={(value) => onUpdate({ sprint_id: value })}
          disabled={disabled}
          emptyLabel="No active or planned sprints."
        >
          <button
            type="button"
            className={cn(triggerClass, !sprint && "text-muted-foreground")}
            disabled={disabled}
          >
            <span className="truncate">{sprint ? sprint.name : "No sprint"}</span>
          </button>
        </PropertyMenu>
      </Row>

      <Row label="Epic">
        <PropertyMenu
          label="Epic"
          value={issue.epic_id}
          options={epicOptions}
          allowClear
          clearLabel="No epic"
          searchable
          onChange={(value) => onUpdate({ epic_id: value })}
          disabled={disabled}
          emptyLabel="No epics in this project."
        >
          <button
            type="button"
            className={cn(triggerClass, !epic && "text-muted-foreground")}
            disabled={disabled}
          >
            <span className="truncate">{epic ? epic.title : "No epic"}</span>
          </button>
        </PropertyMenu>
      </Row>

      <Row label="Story points">
        <StoryPointsControl
          key={issue.story_points ?? "none"}
          value={issue.story_points}
          disabled={disabled}
          onChange={(points) => {
            if (points !== null) onUpdate({ story_points: points });
          }}
        />
      </Row>

      <Row label="Due date">
        <DatePicker
          value={issue.due_date}
          onChange={(value) => onUpdate({ due_date: value })}
          disabled={disabled}
          placeholder="No due date"
          ariaLabel="Set due date"
          className="[&_button]:h-7 [&_button]:border-transparent [&_button]:bg-transparent [&_button]:px-1.5 [&_button]:shadow-none [&_button]:hover:bg-accent"
        />
      </Row>

      <Row label="Labels">
        <LabelPicker
          labels={labels}
          value={issue.labels.map((label) => label.id)}
          disabled={disabled}
          onChange={(labelIds) => {
            const selected = labels.filter((label) => labelIds.includes(label.id));
            onUpdate(
              { labels: labelIds },
              { issue: { labels: selected }, summary: { labels: selected } },
            );
          }}
        />
      </Row>

      <Row label="Project">
        <span className="flex items-center gap-1.5 px-1.5 text-sm text-muted-foreground">
          {project.icon ? <span aria-hidden>{project.icon}</span> : null}
          <span className="truncate">{project.name}</span>
          <span className="font-mono text-2xs">{project.key}</span>
        </span>
      </Row>
    </div>
  );
}

function StoryPointsControl({
  value,
  onChange,
  disabled,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  disabled?: boolean;
}) {
  const [draft, setDraft] = React.useState(value === null ? "" : String(value));

  return (
    <Input
      type="number"
      min={0}
      step={1}
      value={draft}
      disabled={disabled}
      aria-label="Story points"
      placeholder="—"
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        const trimmed = draft.trim();
        if (trimmed === "") return;
        const parsed = Number(trimmed);
        if (Number.isFinite(parsed) && parsed !== value) onChange(parsed);
      }}
      className="h-7 w-24 border-transparent bg-transparent px-1.5 shadow-none hover:bg-accent focus-visible:border-ring"
    />
  );
}
