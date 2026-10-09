import type { ID } from "@/types";

/**
 * Pure URL builders for command-palette results. Kept separate from the React
 * layer so the navigation contract is easy to reason about and test.
 */

/**
 * Project key is the prefix of an issue key (`ENG-123` → `ENG`). Backend issue
 * keys are always `{PROJECT_KEY}-{number}` and project keys never contain `-`.
 */
export function projectKeyFromIssueKey(issueKey: string): string {
  const dash = issueKey.lastIndexOf("-");
  return dash > 0 ? issueKey.slice(0, dash) : issueKey;
}

export function issueHref(
  workspaceSlug: string,
  projectKey: string,
  issueKey: string,
): string {
  return `/w/${workspaceSlug}/projects/${projectKey}/issues/${issueKey}`;
}

export function projectHref(workspaceSlug: string, projectKey: string): string {
  return `/w/${workspaceSlug}/projects/${projectKey}`;
}

/**
 * Wiki pages live under a workspace or a project wiki. We deliberately link to
 * the workspace wiki with `?page=`: a project page is fetched by id, and the
 * project key is not available from a wiki search hit.
 */
export function wikiHref(workspaceSlug: string, pageId: ID): string {
  return `/w/${workspaceSlug}/wiki?page=${encodeURIComponent(pageId)}`;
}

export function teamHref(workspaceSlug: string, teamId: ID): string {
  return `/w/${workspaceSlug}/teams/${teamId}`;
}
