/**
 * Primitive and envelope types shared across the API surface. These mirror the
 * Go DTOs in `backend/internal/model` and `docs/api/api-contract.md`.
 */

export type ID = string;
/** RFC3339 UTC timestamp string. */
export type ISODateTime = string;
/** Calendar date (`YYYY-MM-DD`). */
export type ISODate = string;

export interface Paginated<T> {
  data: T[];
  next_cursor: string | null;
}

export interface ListResponse<T> {
  data: T[];
}

export interface DistributionBucket {
  key: string;
  label: string;
  count: number;
}
