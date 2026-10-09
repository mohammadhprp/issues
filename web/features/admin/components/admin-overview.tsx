"use client";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";

import { useAdminStats } from "../hooks";

export function AdminOverview() {
  const stats = useAdminStats();

  const cards = stats.data
    ? [
        { label: "Users", value: stats.data.users, hint: "Accounts on this instance" },
        { label: "Active users", value: stats.data.active_users, hint: "Able to sign in" },
        { label: "Super admins", value: stats.data.super_admins, hint: "Full instance access" },
        { label: "Workspaces", value: stats.data.workspaces, hint: "Across all owners" },
      ]
    : [];

  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-5 p-4 md:p-6">
      <PageHeader title="Overview" description="Instance-wide totals." />

      {stats.isError ? (
        <ErrorState error={stats.error} onRetry={() => void stats.refetch()} />
      ) : stats.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full" />
          ))}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => (
            <div key={card.label} className="rounded-lg border border-border bg-card p-4">
              <p className="text-xs font-medium text-muted-foreground">{card.label}</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-foreground">
                {card.value.toLocaleString()}
              </p>
              <p className="mt-1 text-2xs text-muted-foreground">{card.hint}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
