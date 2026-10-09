import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Merge conditional class names, de-duplicating conflicting Tailwind utilities. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/** Derive up to two uppercase initials from a display name. */
export function initials(name: string | null | undefined): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) {
    return (parts[0] ?? "").slice(0, 2).toUpperCase();
  }
  const first = parts[0]?.[0] ?? "";
  const last = parts[parts.length - 1]?.[0] ?? "";
  return (first + last).toUpperCase();
}

/**
 * Deterministic, low-saturation avatar background derived from a stable key
 * (usually a user id). Keeps avatars distinguishable without a rainbow palette.
 * Every entry is tuned so white fallback initials clear the 4.5:1 contrast
 * threshold (WCAG AA) in both themes.
 */
const AVATAR_PALETTE = [
  "hsl(221 70% 50%)",
  "hsl(262 65% 55%)",
  "hsl(190 70% 34%)",
  "hsl(152 60% 32%)",
  "hsl(25 85% 40%)",
  "hsl(340 65% 50%)",
  "hsl(45 80% 32%)",
  "hsl(210 20% 45%)",
] as const;

export function avatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length] ?? AVATAR_PALETTE[0];
}

/** True when the given tag is an interactive editing target. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

/** Read a `?next=` redirect target, guarding against open redirects. */
export function safeNextPath(next: string | null, fallback: string): string {
  if (!next) return fallback;
  if (!next.startsWith("/") || next.startsWith("//")) return fallback;
  return next;
}
