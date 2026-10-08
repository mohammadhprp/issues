import type { ComponentType, SVGProps } from "react";

import {
  BookOpen,
  Bug,
  CheckCircle2,
  CheckSquare,
  Circle,
  CircleDashed,
  CircleSlash,
  CornerDownRight,
  Eye,
  Layers,
  Timer,
  type LucideIcon,
} from "lucide-react";

import { makePriorityIcon } from "@/components/domain/priority-icon";
import type { IssueType, Priority, StatusCategory } from "@/types";

/**
 * Presentation metadata for domain enums. Every color is expressed as a
 * semantic CSS variable so light/dark theming stays consistent and no
 * component hardcodes a color (spec §23).
 */

export interface StatusMeta {
  category: StatusCategory;
  label: string;
  icon: LucideIcon;
  /** `var(--status-*)` reference — safe to use in inline styles. */
  color: string;
  tint: string;
}

export const STATUS_META: Record<StatusCategory, StatusMeta> = {
  backlog: {
    category: "backlog",
    label: "Backlog",
    icon: CircleDashed,
    color: "var(--status-backlog)",
    tint: "color-mix(in oklab, var(--status-backlog) 16%, transparent)",
  },
  todo: {
    category: "todo",
    label: "Todo",
    icon: Circle,
    color: "var(--status-todo)",
    tint: "color-mix(in oklab, var(--status-todo) 16%, transparent)",
  },
  in_progress: {
    category: "in_progress",
    label: "In Progress",
    icon: Timer,
    color: "var(--status-in_progress)",
    tint: "color-mix(in oklab, var(--status-in_progress) 18%, transparent)",
  },
  review: {
    category: "review",
    label: "In Review",
    icon: Eye,
    color: "var(--status-review)",
    tint: "color-mix(in oklab, var(--status-review) 18%, transparent)",
  },
  done: {
    category: "done",
    label: "Done",
    icon: CheckCircle2,
    color: "var(--status-done)",
    tint: "color-mix(in oklab, var(--status-done) 16%, transparent)",
  },
  canceled: {
    category: "canceled",
    label: "Canceled",
    icon: CircleSlash,
    color: "var(--status-canceled)",
    tint: "color-mix(in oklab, var(--status-canceled) 16%, transparent)",
  },
};

export function getStatusMeta(category: string | null | undefined): StatusMeta {
  if (category && category in STATUS_META) {
    return STATUS_META[category as StatusCategory];
  }
  return STATUS_META.backlog;
}

export interface PriorityMeta {
  priority: Priority;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  color: string;
}

export const PRIORITY_META: Record<Priority, PriorityMeta> = {
  urgent: {
    priority: "urgent",
    label: "Urgent",
    icon: makePriorityIcon(3),
    color: "var(--priority-urgent)",
  },
  high: {
    priority: "high",
    label: "High",
    icon: makePriorityIcon(2),
    color: "var(--priority-high)",
  },
  medium: {
    priority: "medium",
    label: "Medium",
    icon: makePriorityIcon(1),
    color: "var(--priority-medium)",
  },
  low: {
    priority: "low",
    label: "Low",
    icon: makePriorityIcon(0),
    color: "var(--priority-low)",
  },
};

export function getPriorityMeta(priority: string | null | undefined): PriorityMeta {
  if (priority && priority in PRIORITY_META) {
    return PRIORITY_META[priority as Priority];
  }
  return PRIORITY_META.medium;
}

export interface IssueTypeMeta {
  type: IssueType;
  label: string;
  icon: LucideIcon;
  color: string;
}

export const ISSUE_TYPE_META: Record<IssueType, IssueTypeMeta> = {
  epic: {
    type: "epic",
    label: "Epic",
    icon: Layers,
    color: "var(--status-review)",
  },
  story: {
    type: "story",
    label: "Story",
    icon: BookOpen,
    color: "var(--success)",
  },
  task: {
    type: "task",
    label: "Task",
    icon: CheckSquare,
    color: "var(--primary)",
  },
  bug: {
    type: "bug",
    label: "Bug",
    icon: Bug,
    color: "var(--priority-urgent)",
  },
  subtask: {
    type: "subtask",
    label: "Subtask",
    icon: CornerDownRight,
    color: "var(--muted-foreground)",
  },
};

export function getIssueTypeMeta(type: string | null | undefined): IssueTypeMeta {
  if (type && type in ISSUE_TYPE_META) {
    return ISSUE_TYPE_META[type as IssueType];
  }
  return ISSUE_TYPE_META.task;
}

export const ISSUE_TYPES: IssueType[] = ["epic", "story", "task", "bug", "subtask"];
export const PRIORITIES: Priority[] = ["urgent", "high", "medium", "low"];
