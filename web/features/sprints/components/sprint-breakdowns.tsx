import { PieChart } from "lucide-react";
import * as React from "react";

import { Section } from "@/components/common/section";
import { EmptyState } from "@/components/ui/empty-state";
import { getStatusMeta } from "@/lib/issue-meta";
import { avatarColor, cn } from "@/lib/utils";
import type { DistributionBucket } from "@/types";

import { ratioPercent } from "../lib";

interface BreakdownBarProps {
  label: string;
  count: number;
  total: number;
  color: string;
  leading?: React.ReactNode;
}

function BreakdownBar({ label, count, total, color, leading }: BreakdownBarProps) {
  const pct = ratioPercent(count, total);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2 text-sm text-foreground">
          {leading}
          <span className="truncate">{label}</span>
        </span>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
          {count}
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${label}: ${count} issue${count === 1 ? "" : "s"}, ${pct}%`}
        className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full rounded-full transition-[width] duration-300"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}

function hasCounts(items: DistributionBucket[]): boolean {
  return items.some((item) => item.count > 0);
}

export interface IssuesByStatusProps {
  items: DistributionBucket[];
}

/** Sprint issue distribution by workflow status. */
function IssuesByStatus({ items }: IssuesByStatusProps) {
  const list = items ?? [];
  const total = list.reduce((sum, item) => sum + item.count, 0);
  return (
    <Section title="Issues by status" description={`${total} issue(s)`}>
      {!hasCounts(list) ? (
        <EmptyState size="sm" icon={PieChart} title="No issues in this sprint" />
      ) : (
        <div className="space-y-3">
          {list.map((item) => {
            const meta = getStatusMeta(item.key);
            return (
              <BreakdownBar
                key={item.key}
                label={item.label}
                count={item.count}
                total={total}
                color={meta.color}
                leading={
                  <meta.icon
                    className="size-3.5 shrink-0"
                    style={{ color: meta.color }}
                    aria-hidden
                  />
                }
              />
            );
          })}
        </div>
      )}
    </Section>
  );
}

export interface IssuesByAssigneeProps {
  items: DistributionBucket[];
}

/** Sprint issue distribution by assignee (planning visibility, not surveillance). */
function IssuesByAssignee({ items }: IssuesByAssigneeProps) {
  const list = items ?? [];
  const total = list.reduce((sum, item) => sum + item.count, 0);
  return (
    <Section title="Issues by assignee" description={`${total} issue(s)`}>
      {!hasCounts(list) ? (
        <EmptyState size="sm" icon={PieChart} title="No assigned issues" />
      ) : (
        <div className="space-y-3">
          {list.map((item) => {
            const unassigned = item.key === "unassigned";
            const color = unassigned
              ? "var(--muted-foreground)"
              : avatarColor(item.key);
            return (
              <BreakdownBar
                key={item.key}
                label={item.label}
                count={item.count}
                total={total}
                color={color}
                leading={
                  <span
                    className={cn("size-2.5 shrink-0 rounded-full", unassigned && "border border-dashed border-border")}
                    style={{ backgroundColor: unassigned ? undefined : color }}
                    aria-hidden
                  />
                }
              />
            );
          })}
        </div>
      )}
    </Section>
  );
}

export { IssuesByStatus, IssuesByAssignee };
