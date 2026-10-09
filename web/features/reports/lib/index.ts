import {
  getIssueTypeMeta,
  getPriorityMeta,
  getStatusMeta,
} from "@/lib/issue-meta";
import { avatarColor } from "@/lib/utils";
import type { QueryValue } from "@/lib/api/client";

import type { ReportRange, ReportRangeKey } from "../api";

/**
 * Reports presentation + metric helpers.
 *
 * Metric definitions (spec §58):
 *   velocity          = sum of completed story points per completed sprint
 *   sprint completion = completed_points / committed_points * 100 (guarded)
 *   cycle time        = first transition into In Progress → first into Done
 *   carry over        = assigned to sprint but not terminal when it closed
 * These definitions are surfaced as captions/tooltips, never hidden math.
 */

export interface RangeOption {
  key: ReportRangeKey;
  label: string;
}

export const RANGE_OPTIONS: readonly RangeOption[] = [
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "90d", label: "90 days" },
  { key: "quarter", label: "Quarter" },
  { key: "custom", label: "Custom" },
] as const;

export const DEFAULT_RANGE_KEY: ReportRangeKey = "30d";

const VALID_RANGE_KEYS = new Set<ReportRangeKey>([
  "7d",
  "30d",
  "90d",
  "quarter",
  "custom",
]);

/** Read the active range from URL search params. Defaults to the last 30 days. */
export function rangeFromParams(params: {
  get: (key: string) => string | null;
}): ReportRange {
  const raw = params.get("range");
  const key: ReportRangeKey =
    raw && VALID_RANGE_KEYS.has(raw as ReportRangeKey)
      ? (raw as ReportRangeKey)
      : DEFAULT_RANGE_KEY;

  if (key === "custom") {
    const from = params.get("from") ?? undefined;
    const to = params.get("to") ?? undefined;
    return { key, from, to };
  }
  return { key };
}

/** Stable cache key that captures the custom range bounds. */
export function rangeCacheKey(range: ReportRange): string {
  if (range.key === "custom" && range.from && range.to) {
    return `custom:${range.from}:${range.to}`;
  }
  return range.key;
}

/** Query params accepted by the report endpoints. */
export function rangeQuery(range: ReportRange): Record<string, QueryValue> {
  if (range.key === "custom") {
    if (range.from && range.to) {
      return { range: "custom", from: range.from, to: range.to };
    }
    return { range: DEFAULT_RANGE_KEY };
  }
  return { range: range.key };
}

/** Human label for the active range, used in captions. */
export function rangeLabel(range: ReportRange): string {
  if (range.key === "custom" && range.from && range.to) {
    return `${range.from} → ${range.to}`;
  }
  return RANGE_OPTIONS.find((option) => option.key === range.key)?.label ?? "30 days";
}

/** Default bounds when a user first switches to the custom preset. */
export function defaultCustomRange(): ReportRange {
  const to = new Date();
  const from = new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
  return { key: "custom", from: toISODate(from), to: toISODate(to) };
}

function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const TERMINAL_CATEGORIES = new Set(["done", "canceled"]);

/** A status category is terminal when it is done or canceled. */
export function isTerminalCategory(category: string | null | undefined): boolean {
  return category ? TERMINAL_CATEGORIES.has(category) : false;
}

/** Coerce a possibly-null numeric API field to a finite number. */
export function finiteNumber(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/** Render story points compactly: `8` not `8.0`, but `2.5` stays `2.5`. */
export function formatPoints(value: number | null | undefined): string {
  const n = finiteNumber(value);
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** `completed / committed * 100`, clamped to [0, 100]; zero-safe (spec §58). */
export function completionPercent(
  committed: number,
  completed: number,
): number {
  if (!Number.isFinite(committed) || committed <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((completed / committed) * 100)));
}

/** Percentage of a part against a whole, clamped to [0, 100]. */
export function ratioPercent(part: number, whole: number): number {
  if (!Number.isFinite(whole) || whole <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((part / whole) * 100)));
}

/** Fraction (`0..1`) as a whole-number percentage. */
export function fractionPercent(value: number | null | undefined): number {
  return Math.max(0, Math.min(100, Math.round(finiteNumber(value) * 100)));
}

/**
 * Cycle time is reported in hours. Under an hour reads `<1h`; multi-day values
 * collapse to `Xd Yh` so a dense stat tile stays legible.
 */
export function formatDurationHours(hours: number | null | undefined): string {
  if (hours === null || hours === undefined || !Number.isFinite(hours)) {
    return "—";
  }
  if (hours < 1) return "<1h";
  if (hours < 24) return `${Math.round(hours)}h`;
  const days = Math.floor(hours / 24);
  const remainder = Math.round(hours % 24);
  return remainder > 0 ? `${days}d ${remainder}h` : `${days}d`;
}

/** Distribution variant controls how a bucket key maps to a semantic color. */
export type BucketVariant =
  | "status"
  | "priority"
  | "type"
  | "assignee"
  | "primary";

/**
 * Resolve a distribution bucket to a semantic color. Every value is a CSS
 * variable reference so dark mode follows automatically (spec §23).
 */
export function bucketColor(key: string, variant: BucketVariant): string {
  switch (variant) {
    case "status":
      return getStatusMeta(key).color;
    case "priority":
      return getPriorityMeta(key).color;
    case "type":
      return getIssueTypeMeta(key).color;
    case "assignee":
      return key === "unassigned" || key === "none"
        ? "var(--muted-foreground)"
        : avatarColor(key);
    default:
      return "var(--primary)";
  }
}

/** A short, filesystem-safe slug for CSV filenames. */
export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

/** `eng-project-report-2026-10-08.csv` — date-stamped to avoid overwrites. */
export function csvFilename(...parts: Array<string | undefined>): string {
  const stamp = new Date().toISOString().slice(0, 10);
  const name = parts
    .filter((part): part is string => Boolean(part))
    .map(slugify)
    .filter(Boolean)
    .join("-");
  return `${name || "report"}-${stamp}.csv`;
}
