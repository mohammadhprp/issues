import type { IssueListFilters } from "@/lib/api/issues";
import type { NotificationListParams } from "@/lib/api/notifications";

/**
 * Central TanStack Query key factory. Keeping keys in one place makes
 * invalidation targeted and predictable (see spec §37).
 */
export const queryKeys = {
  session: ["session"] as const,
  authConfig: ["auth", "config"] as const,

  workspaces: {
    all: ["workspaces"] as const,
    detail: (workspaceId: string) => ["workspaces", workspaceId] as const,
    members: (workspaceId: string) =>
      ["workspaces", workspaceId, "members"] as const,
    projects: (workspaceId: string) =>
      ["workspaces", workspaceId, "projects"] as const,
    overview: (workspaceId: string) =>
      ["workspaces", workspaceId, "overview"] as const,
  },

  projects: {
    detail: (projectId: string) => ["projects", projectId] as const,
    statuses: (projectId: string) => ["projects", projectId, "statuses"] as const,
    labels: (projectId: string) => ["projects", projectId, "labels"] as const,
    members: (projectId: string) => ["projects", projectId, "members"] as const,
    issues: (projectId: string, filters?: IssueListFilters) =>
      ["projects", projectId, "issues", filters ?? {}] as const,
    board: (projectId: string) => ["projects", projectId, "board"] as const,
    sprints: (projectId: string) => ["projects", projectId, "sprints"] as const,
  },

  issues: {
    detail: (issueIdOrKey: string) => ["issues", issueIdOrKey] as const,
    comments: (issueId: string) => ["issues", issueId, "comments"] as const,
    activity: (issueId: string) => ["issues", issueId, "activity"] as const,
    codeLinks: (issueId: string) => ["issues", issueId, "code-links"] as const,
  },

  notifications: {
    list: (params?: NotificationListParams) =>
      ["notifications", params ?? {}] as const,
  },
} as const;
