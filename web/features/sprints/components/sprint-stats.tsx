import { ArrowDownRight, ArrowUpRight, Undo2 } from "lucide-react";
import * as React from "react";

import { Section } from "@/components/common/section";
import { ProgressBar } from "@/components/domain/progress-bar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import type { SprintReport } from "../api";
import { completionPercent, formatPoints, pluralize, ratioPercent } from "../lib";

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  valueClassName?: string;
}

function StatCard({ label, value, hint, valueClassName }: StatCardProps) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <p className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p
        className={cn(
          "mt-1 text-xl font-semibold tabular-nums text-foreground",
          valueClassName,
        )}
      >
        {value}
      </p>
      {hint ? <p className="mt-0.5 text-2xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export interface SprintStatCardsProps {
  /** Live issue count (falls back to the sprint counter when paginated). */
  total: number;
  completedIssues: number;
  committedPoints: number;
  completedPoints: number;
}

/**
 * Headline sprint metrics. Sprint completion follows spec §58:
 * `completed_points / committed_points * 100`, guarded against zero commitment.
 */
function SprintStatCards({
  total,
  completedIssues,
  committedPoints,
  completedPoints,
}: SprintStatCardsProps) {
  const remaining = Math.max(0, total - completedIssues);
  const progress = completionPercent(committedPoints, completedPoints);
  const hasCommitment = committedPoints > 0;

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      <StatCard label="Total issues" value={total} />
      <StatCard
        label="Completed"
        value={completedIssues}
        hint={`${ratioPercent(completedIssues, total)}% of issues`}
        valueClassName="text-success"
      />
      <StatCard label="Remaining" value={remaining} />
      <StatCard label="Points committed" value={formatPoints(committedPoints)} />
      <StatCard
        label="Points completed"
        value={formatPoints(completedPoints)}
        valueClassName="text-success"
      />
      <div className="rounded-lg border border-border bg-card p-3">
        <p className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">
          Progress
        </p>
        <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
          {progress}%
        </p>
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="mt-1.5">
              <ProgressBar
                value={progress}
                tone={hasCommitment ? "primary" : "warning"}
                label={
                  hasCommitment
                    ? `Sprint progress ${progress} percent`
                    : "No story points committed"
                }
              />
            </div>
          </TooltipTrigger>
          <TooltipContent>
            {hasCommitment
              ? `${formatPoints(completedPoints)} of ${formatPoints(
                  committedPoints,
                )} committed points`
              : "No story points committed to this sprint yet"}
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}

interface ScopeRowProps {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  primary: string;
  secondary?: string;
  tone: "warning" | "destructive" | "default";
}

function ScopeRow({ icon: Icon, label, primary, secondary, tone }: ScopeRowProps) {
  const toneClass =
    tone === "warning"
      ? "text-warning"
      : tone === "destructive"
        ? "text-destructive"
        : "text-foreground";
  return (
    <div className="flex items-center gap-3 py-2.5">
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-muted/50",
          toneClass,
        )}
      >
        <Icon className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-foreground">{label}</p>
        {secondary ? (
          <p className="truncate text-2xs text-muted-foreground">{secondary}</p>
        ) : null}
      </div>
      <span className={cn("text-sm font-semibold tabular-nums", toneClass)}>
        {primary}
      </span>
    </div>
  );
}

export interface SprintScopePanelProps {
  report: SprintReport;
}

/** Scope-change and carry-over widgets from the sprint report. */
function SprintScopePanel({ report }: SprintScopePanelProps) {
  return (
    <Section title="Scope & carry-over" className="h-full">
      <div className="divide-y divide-border">
        <ScopeRow
          icon={Undo2}
          label="Carried over"
          secondary={`${report.issues_carried_over} ${pluralize(
            report.issues_carried_over,
            "issue",
          )} not finished`}
          primary={`${formatPoints(report.carried_over)} pts`}
          tone="warning"
        />
        <ScopeRow
          icon={ArrowUpRight}
          label="Scope added after start"
          secondary="Issues pulled in mid-sprint"
          primary={String(report.scope_added)}
          tone="default"
        />
        <ScopeRow
          icon={ArrowDownRight}
          label="Scope removed / canceled"
          secondary="Issues dropped from the sprint"
          primary={String(report.scope_removed)}
          tone="destructive"
        />
      </div>
    </Section>
  );
}

export { SprintStatCards, SprintScopePanel };
