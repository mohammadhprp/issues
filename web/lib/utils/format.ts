import {
  format,
  formatDistanceToNowStrict,
  isPast,
  isToday,
  isTomorrow,
  isValid,
  parseISO,
} from "date-fns";

function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : parseISO(value);
  return isValid(date) ? date : null;
}

/**
 * Compact relative time for dense UI, e.g. "just now", "3h ago", "2d ago",
 * "1mo ago". Hand-rolled rather than `formatDistanceToNow` so the string stays
 * short enough for 40px table rows.
 */
const RELATIVE_UNITS: ReadonlyArray<{ limit: number; unit: string; seconds: number }> = [
  { limit: 60, unit: "s", seconds: 1 },
  { limit: 3600, unit: "m", seconds: 60 },
  { limit: 86_400, unit: "h", seconds: 3600 },
  { limit: 604_800, unit: "d", seconds: 86_400 },
  { limit: 2_629_800, unit: "w", seconds: 604_800 },
  { limit: 31_557_600, unit: "mo", seconds: 2_629_800 },
  { limit: Number.POSITIVE_INFINITY, unit: "y", seconds: 31_557_600 },
];

export function relativeTime(value: string | Date | null | undefined): string {
  const date = toDate(value);
  if (!date) return "—";
  const diffMs = Date.now() - date.getTime();
  const seconds = Math.round(Math.abs(diffMs) / 1000);
  if (seconds < 45) return diffMs >= 0 ? "just now" : "in a moment";
  const bucket =
    RELATIVE_UNITS.find((entry) => seconds < entry.limit) ??
    RELATIVE_UNITS[RELATIVE_UNITS.length - 1]!;
  const count = Math.max(1, Math.round(seconds / bucket.seconds));
  const amount = `${count}${bucket.unit}`;
  return diffMs >= 0 ? `${amount} ago` : `in ${amount}`;
}

/** Short relative time without the suffix, e.g. "3 hours". */
export function timeAgoShort(value: string | Date | null | undefined): string {
  const date = toDate(value);
  if (!date) return "—";
  return formatDistanceToNowStrict(date, { addSuffix: true });
}

/** Medium date shown in metadata rows, e.g. "12 Mar 2026". */
export function formatDate(value: string | Date | null | undefined): string {
  const date = toDate(value);
  if (!date) return "—";
  return format(date, "d MMM yyyy");
}

/** Human-friendly due date: "Today", "Tomorrow", "Overdue · 2d ago", else date. */
export function formatDueDate(value: string | Date | null | undefined): string {
  const date = toDate(value);
  if (!date) return "—";
  if (isToday(date)) return "Today";
  if (isTomorrow(date)) return "Tomorrow";
  if (isPast(date)) return `Overdue · ${formatDistanceToNowStrict(date)}`;
  return format(date, "d MMM");
}

/** Whether a due date is in the past (and not today). */
export function isOverdue(value: string | Date | null | undefined): boolean {
  const date = toDate(value);
  if (!date) return false;
  return isPast(date) && !isToday(date);
}

/** Display name for a sprint status. */
export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const value = bytes / 1024 ** exponent;
  return `${value.toFixed(value >= 10 || exponent === 0 ? 0 : 1)} ${units[exponent]}`;
}

export { toDate };
