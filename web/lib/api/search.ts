import { api } from "@/lib/api/client";
import type { ID, ISODateTime } from "@/types";

/**
 * Global search (`GET /api/v1/search?q=`). The endpoint searches every entity
 * type the caller can see and returns grouped, most-relevant-first hits.
 *
 * Note: the live API omits `workspace_slug`/`project_key` on issue hits and
 * returns `null` (not `[]`) for empty groups. Both are normalised here so the
 * command palette can rely on a stable, total shape.
 */

export interface GlobalSearchStatus {
  id: ID;
  name: string;
  category: string;
  color: string;
}

export interface GlobalSearchIssue {
  id: ID;
  key: string;
  number: number;
  project_id: ID;
  /** Present on some API builds; otherwise derived from the issue key. */
  project_key?: string;
  /** Present on some API builds; otherwise resolved from the project index. */
  workspace_slug?: string;
  title: string;
  type: string;
  priority: string;
  status: GlobalSearchStatus | null;
  updated_at: ISODateTime;
}

export interface GlobalSearchProject {
  id: ID;
  workspace_id: ID;
  workspace_slug?: string;
  name: string;
  key: string;
  description: string | null;
  icon: string | null;
}

export interface GlobalSearchTeam {
  id: ID;
  workspace_id: ID;
  workspace_slug?: string;
  name: string;
  key: string | null;
  icon: string | null;
}

export interface GlobalSearchWiki {
  id: ID;
  workspace_id: ID;
  workspace_slug?: string;
  project_id: ID | null;
  title: string;
  icon: string | null;
  parent_id: ID | null;
  updated_at: ISODateTime;
}

export interface GlobalSearchResults {
  issues: GlobalSearchIssue[];
  projects: GlobalSearchProject[];
  teams: GlobalSearchTeam[];
  wiki: GlobalSearchWiki[];
}

export const EMPTY_GLOBAL_SEARCH: GlobalSearchResults = {
  issues: [],
  projects: [],
  teams: [],
  wiki: [],
};

/** Query-key factory kept local to the feature (no edits to `lib/query`). */
export const globalSearchKeys = {
  all: ["global-search"] as const,
  query: (q: string) => ["global-search", "q", q] as const,
  projectIndex: (workspaceId: ID) =>
    ["global-search", "project-index", workspaceId] as const,
};

export async function searchGlobal(
  query: string,
  signal?: AbortSignal,
): Promise<GlobalSearchResults> {
  const res = await api.get<Partial<GlobalSearchResults>>("/search", {
    query: { q: query },
    signal,
  });
  return {
    issues: res?.issues ?? [],
    projects: res?.projects ?? [],
    teams: res?.teams ?? [],
    wiki: res?.wiki ?? [],
  };
}
