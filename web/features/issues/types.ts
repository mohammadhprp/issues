import type { ID, ISODate, ISODateTime, IssueType, Priority } from "@/types";

/**
 * Issue feature–local types. Anything shared across features lives in
 * `@/types`; these are shapes and UI state that only the Issues experience uses.
 */

/** Activity entry exactly as returned by `GET /issues/{id}/activity`. */
export interface IssueActivityEntry {
  id: ID;
  event_type: string;
  field: string | null;
  old_value: string | null;
  new_value: string | null;
  metadata: Record<string, unknown> | null;
  actor_id: ID | null;
  actor_name: string | null;
  actor_avatar: string | null;
  issue_id: ID | null;
  created_at: ISODateTime;
}

/** `POST /storage/presign` result. */
export interface PresignResult {
  upload_url: string;
  object_key: string;
  file_id: string;
  headers: Record<string, string>;
}

/** Result of probing whether object storage is configured. */
export type StorageAvailability = "checking" | "available" | "unconfigured";

export type IssueViewMode = "list" | "board";

export type DueFilter = "overdue" | "this_week";

/**
 * URL-driven issue filter state. Mirrors the backend query params
 * (`GET /projects/{id}/issues`). Multi-value filters are stored comma-separated
 * in the URL and sent as arrays (the API client joins them).
 */
export interface IssueFilterState {
  status?: string;
  priority?: Priority[];
  assignee?: string;
  reporter?: string;
  type?: IssueType[];
  sprint?: string;
  epic?: string;
  label?: string;
  due?: DueFilter;
  due_from?: ISODate;
  due_to?: ISODate;
  created_from?: ISODate;
  created_to?: ISODate;
  updated_from?: ISODate;
  updated_to?: ISODate;
  q?: string;
  sort?: string;
}

export interface IssueFilterOption {
  value: string;
  label: string;
}

export const DEFAULT_SORT = "-updated_at";
