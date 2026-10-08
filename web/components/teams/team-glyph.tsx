import { Users } from "lucide-react";

import { avatarColor, cn } from "@/lib/utils";

export interface TeamGlyphProps {
  /** Stable key used to derive the tint (usually the team id). */
  seed: string;
  /** Team key (e.g. `ENG`) or name initials. */
  label?: string | null;
  className?: string;
}

/** Compact team identifier chip with a deterministic tint. */
function TeamGlyph({ seed, label, className }: TeamGlyphProps) {
  const text = label?.trim().slice(0, 3).toUpperCase();
  return (
    <span
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-md text-[10px] font-semibold text-white",
        className,
      )}
      style={{ backgroundColor: avatarColor(seed) }}
      aria-hidden
    >
      {text ? text : <Users className="size-3.5" />}
    </span>
  );
}

export { TeamGlyph };
