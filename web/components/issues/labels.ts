/**
 * Resolve a stored label color to a CSS color. Labels carry user-chosen color
 * names ("blue", "amber", …) or raw CSS values; named colors map onto the
 * existing semantic tokens so the palette stays coherent in light/dark themes.
 */
const NAMED_TOKENS: Record<string, string> = {
  gray: "var(--status-backlog)",
  grey: "var(--status-backlog)",
  slate: "var(--status-backlog)",
  blue: "var(--status-todo)",
  cyan: "var(--status-in_progress)",
  teal: "var(--status-in_progress)",
  green: "var(--success)",
  emerald: "var(--success)",
  lime: "var(--success)",
  red: "var(--priority-urgent)",
  rose: "var(--priority-urgent)",
  orange: "var(--priority-high)",
  amber: "var(--warning)",
  yellow: "var(--warning)",
  violet: "var(--status-review)",
  purple: "var(--status-review)",
  indigo: "var(--status-review)",
  pink: "var(--status-review)",
};

export function labelColor(color: string | null | undefined): string {
  if (!color) return "var(--muted-foreground)";
  const value = color.trim();
  if (/^(#|var\(|hsl|rgb|oklch)/i.test(value)) return value;
  return NAMED_TOKENS[value.toLowerCase()] ?? "var(--muted-foreground)";
}
