import type { LucideIcon } from "lucide-react";
import {
  AtSign,
  CircleCheckBig,
  GitMerge,
  GitPullRequest,
  MessageSquare,
  Play,
  Rocket,
  ShieldAlert,
  UserPlus,
} from "lucide-react";

/** Human labels for the notification event types returned by the API (spec §16). */
export interface NotificationEventMeta {
  eventType: string;
  label: string;
  description: string;
  icon: LucideIcon;
}

export const NOTIFICATION_EVENTS: NotificationEventMeta[] = [
  {
    eventType: "issue_assigned",
    label: "Issue assigned to me",
    description: "When someone assigns an issue to you.",
    icon: UserPlus,
  },
  {
    eventType: "issue_mentioned",
    label: "Mentioned in a comment",
    description: "When you are @mentioned in a comment.",
    icon: AtSign,
  },
  {
    eventType: "issue_commented",
    label: "New comment on an issue I follow",
    description: "When someone comments on an issue you are watching.",
    icon: MessageSquare,
  },
  {
    eventType: "issue_status_changed",
    label: "Status changed while subscribed",
    description: "When a watched issue moves between statuses.",
    icon: CircleCheckBig,
  },
  {
    eventType: "sprint_started",
    label: "Sprint started",
    description: "When a sprint in your project is started.",
    icon: Play,
  },
  {
    eventType: "sprint_completed",
    label: "Sprint completed",
    description: "When a sprint in your project is completed.",
    icon: Rocket,
  },
  {
    eventType: "high_priority_issue",
    label: "High-priority issue created",
    description: "When an urgent or high priority issue is created.",
    icon: ShieldAlert,
  },
  {
    eventType: "code_linked",
    label: "Pull/merge request opened",
    description: "When a linked PR/MR is opened for your issue.",
    icon: GitPullRequest,
  },
  {
    eventType: "code_merged",
    label: "Pull/merge request merged",
    description: "When a linked PR/MR is merged.",
    icon: GitMerge,
  },
];

export function notificationEventMeta(eventType: string): NotificationEventMeta {
  return (
    NOTIFICATION_EVENTS.find((item) => item.eventType === eventType) ?? {
      eventType,
      label: eventType
        .split("_")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" "),
      description: "",
      icon: MessageSquare,
    }
  );
}
