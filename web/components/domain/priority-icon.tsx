import type { SVGProps } from "react";

import { cn } from "@/lib/utils";

export interface PriorityIconProps extends SVGProps<SVGSVGElement> {
  /** 0 = low (1 bar) … 3 = urgent (4 bars). */
  level?: 0 | 1 | 2 | 3;
}

/**
 * Signal-strength priority indicator: four ascending bars, filled up to the
 * priority level. Uses `currentColor` so callers tint it via `style`/`className`.
 */
export function PriorityIcon({ level = 0, className, ...props }: PriorityIconProps) {
  const filled = level + 1;
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className={cn("size-3.5 shrink-0", className)}
      {...props}
    >
      {[0, 1, 2, 3].map((i) => (
        <rect
          key={i}
          x={1.6 + i * 3.4}
          y={12.4 - (i + 1) * 2.6}
          width={2.4}
          height={(i + 1) * 2.6}
          rx={0.8}
          fill="currentColor"
          opacity={i < filled ? 1 : 0.25}
        />
      ))}
    </svg>
  );
}

/** Factory so `PRIORITY_META` (a plain `.ts` module) can hold a priority icon
 * without inline JSX. Returned component accepts SVG props. */
export function makePriorityIcon(level: 0 | 1 | 2 | 3) {
  const Component = (props: SVGProps<SVGSVGElement>) => (
    <PriorityIcon level={level} {...props} />
  );
  Component.displayName = `PriorityIcon(${level})`;
  return Component;
}
