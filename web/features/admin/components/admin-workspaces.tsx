"use client";

import { Building2, Loader2, SearchX } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { relativeTime } from "@/lib/utils/format";
import { initials } from "@/lib/utils";

import { AdminSearchInput } from "./admin-search-input";
import { AdminTable, type AdminTableColumn } from "./admin-table";
import { useAdminWorkspaces } from "../hooks";
import type { AdminWorkspace } from "../types";

/** Instance-wide workspace directory; every row links to the detail panel. */
export function AdminWorkspaces() {
  const searchParams = useSearchParams();
  const q = searchParams.get("q") ?? "";
  const workspaces = useAdminWorkspaces(q);

  const rows = workspaces.data?.pages.flatMap((page) => page.data) ?? [];

  const columns: AdminTableColumn<AdminWorkspace>[] = [
    {
      id: "workspace",
      header: "Workspace",
      cell: (row) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden
            className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-2xs font-semibold text-muted-foreground"
          >
            {row.icon ?? initials(row.name)}
          </span>
          <div className="min-w-0">
            <Link
              href={`/admin/workspaces/${row.id}`}
              className="block truncate font-medium text-foreground hover:underline"
            >
              {row.name}
            </Link>
            <p className="truncate text-2xs text-muted-foreground">/{row.slug}</p>
          </div>
        </div>
      ),
    },
    {
      id: "owner",
      header: "Owner",
      cell: (row) =>
        row.owner ? (
          <div className="min-w-0">
            <p className="truncate text-foreground">{row.owner.name}</p>
            <p className="truncate text-2xs text-muted-foreground">{row.owner.email}</p>
          </div>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      id: "members",
      header: "Members",
      numeric: true,
      width: "w-[110px]",
      cell: (row) => <span className="text-muted-foreground">{row.member_count}</span>,
    },
    {
      id: "created",
      header: "Created",
      numeric: true,
      width: "w-[120px]",
      cell: (row) => (
        <span className="text-2xs text-muted-foreground">
          {relativeTime(row.created_at)}
        </span>
      ),
    },
  ];

  if (workspaces.isError && rows.length === 0) {
    return (
      <div className="mx-auto w-full max-w-[1100px] p-4 md:p-6">
        <ErrorState error={workspaces.error} onRetry={() => void workspaces.refetch()} />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-5 p-4 md:p-6">
      <PageHeader title="Workspaces" description="Every workspace on this instance.">
        <AdminSearchInput
          label="Search workspaces by name or slug"
          placeholder="Search workspaces…"
        />
      </PageHeader>

      <AdminTable
        caption="Instance workspaces with owner, member count and creation date."
        columns={columns}
        rows={rows}
        getRowId={(row) => row.id}
        isLoading={workspaces.isPending}
        emptyState={
          <EmptyState
            icon={q ? SearchX : Building2}
            title={q ? "No workspaces match your search." : "No workspaces yet."}
            description={
              q
                ? "Try a different name or slug."
                : "Workspaces show up here as soon as they are created."
            }
          />
        }
      />

      <div className="flex items-center justify-between px-1">
        <span className="text-2xs text-muted-foreground">
          {rows.length} workspace{rows.length === 1 ? "" : "s"} loaded
        </span>
        {workspaces.hasNextPage ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void workspaces.fetchNextPage()}
            disabled={workspaces.isFetchingNextPage}
          >
            {workspaces.isFetchingNextPage ? <Loader2 className="animate-spin" /> : null}
            {workspaces.isFetchingNextPage ? "Loading…" : "Load more"}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
