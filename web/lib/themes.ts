/**
 * Design-system registry. Plain data so the settings appearance grid renders
 * from a single source of truth.
 *
 * A "design" is a visual language (tokens in `globals.css`, applied via
 * `data-theme`); a "mode" is light/dark/system and is owned by next-themes.
 * The two preferences are independent.
 *
 * `swatches` are CSS color values used only for preview chips (hardcoded colors
 * are permitted here); every other surface must use semantic tokens.
 */

export type DesignId =
  | "default"
  | "mobbin"
  | "claude"
  | "coinbase"
  | "cursor"
  | "discord"
  | "linear"
  | "notion"
  | "raycast"
  | "vercel"
  | "jira";

export interface Design {
  id: DesignId;
  label: string;
  description: string;
  /** Where the palette was extracted from. */
  source: string;
  /** Preview chips: background, surface, border, primary, accent. */
  swatches: readonly string[];
}

/** localStorage key for the design preference. */
export const DESIGN_STORAGE_KEY = "issues:design:v1";

/** Today's look — the implicit `:root`/`.dark` design. */
export const DEFAULT_DESIGN: DesignId = "default";

export const DESIGNS: readonly Design[] = [
  {
    id: "default",
    label: "Default",
    description: "Clean neutral surfaces with a calm blue accent.",
    source: "Issues default",
    swatches: [
      "hsl(0 0% 100%)",
      "hsl(220 14% 96%)",
      "hsl(220 13% 90%)",
      "hsl(221 83% 53%)",
    ],
  },
  {
    id: "mobbin",
    label: "Mobbin",
    description: "Gallery-white monochrome with one electric blue accent.",
    source: "mobbin.com",
    swatches: ["#ffffff", "#f3f3f3", "#e0e0e0", "#141414", "#0066ff"],
  },
  {
    id: "claude",
    label: "Claude",
    description: "Warm cream canvas with a signature terracotta coral.",
    source: "anthropic.com",
    swatches: ["#faf9f5", "#efe9de", "#e6dfd8", "#cc785c", "#5db8a6"],
  },
  {
    id: "coinbase",
    label: "Coinbase",
    description: "Institutional white canvas anchored by Coinbase Blue.",
    source: "coinbase.com",
    swatches: ["#ffffff", "#eef0f3", "#dee1e6", "#0052ff", "#05b169"],
  },
  {
    id: "cursor",
    label: "Cursor",
    description: "Warm paper canvas with a single Cursor Orange voltage.",
    source: "cursor.com",
    swatches: ["#f7f7f4", "#ffffff", "#e6e5e0", "#f54e00", "#c0a8dd"],
  },
  {
    id: "discord",
    label: "Discord",
    description: "Deep-indigo canvas lit by Blurple, with green and magenta.",
    source: "discord.com",
    swatches: ["#0a0d3a", "#1e2353", "#23272a", "#5865f2", "#35ed7e"],
  },
  {
    id: "linear",
    label: "Linear",
    description: "Near-black canvas with a lavender-blue accent.",
    source: "linear.app",
    swatches: ["#010102", "#0f1011", "#23252a", "#5e6ad2", "#828fff"],
  },
  {
    id: "notion",
    label: "Notion",
    description: "Warm paper-soft canvas with one confident Notion blue.",
    source: "notion.so",
    swatches: ["#f6f5f4", "#ffffff", "#e6e6e6", "#0075de", "#1aae39"],
  },
  {
    id: "raycast",
    label: "Raycast",
    description: "Command-palette charcoal with a white CTA and soft accents.",
    source: "raycast.com",
    swatches: ["#07080a", "#0d0d0d", "#242728", "#ffffff", "#ff6161"],
  },
  {
    id: "vercel",
    label: "Vercel",
    description: "Geist ink-on-near-white monochrome with a link blue.",
    source: "vercel.com",
    swatches: ["#fafafa", "#ffffff", "#ebebeb", "#171717", "#0070f3"],
  },
  {
    id: "jira",
    label: "Jira",
    description: "Crisp Atlassian surfaces with a strong blue primary.",
    source: "atlassian.com",
    swatches: ["#ffffff", "#f4f5f7", "#dfe1e6", "#0052cc", "#579dff"],
  },
];

/** Type guard for persisted / incoming design values. */
export function isDesignId(value: unknown): value is DesignId {
  return (
    typeof value === "string" && DESIGNS.some((design) => design.id === value)
  );
}

/**
 * Color mode. Handled entirely by next-themes (`attribute="class"`); kept here
 * so the topbar toggle and the settings Mode control share labels.
 */
export const SYSTEM_THEME = "system" as const;

export type ThemeMode = "light" | "dark" | typeof SYSTEM_THEME;

export interface ModeOption {
  value: ThemeMode;
  label: string;
  description: string;
}

export const MODE_OPTIONS: readonly ModeOption[] = [
  { value: "light", label: "Light", description: "Bright surfaces." },
  { value: "dark", label: "Dark", description: "Low-light surfaces." },
  { value: SYSTEM_THEME, label: "System", description: "Match your device." },
];
