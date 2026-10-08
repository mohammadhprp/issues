import * as React from "react";

import { cn } from "@/lib/utils";

export interface IssueKeyProps extends React.HTMLAttributes<HTMLSpanElement> {
  issueKey: string;
  /** Use a subtle treatment for secondary contexts (e.g. tables). */
  muted?: boolean;
}

/** Monospaced issue identifier, e.g. `ENG-123`. */
function IssueKey({ issueKey, muted = false, className, ...props }: IssueKeyProps) {
  return (
    <span
      className={cn(
        "whitespace-nowrap font-mono text-xs font-medium tabular-nums",
        muted ? "text-muted-foreground" : "text-foreground",
        className,
      )}
      {...props}
    >
      {issueKey}
    </span>
  );
}

export { IssueKey };
