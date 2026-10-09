"use client";

import { Loader2, SearchX, ShieldCheck, Users } from "lucide-react";
import { useSearchParams } from "next/navigation";

import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { useSession } from "@/components/providers/session-provider";
import { UserAvatar } from "@/components/domain/user-avatar";
import { RoleGate } from "@/components/settings/role-gate";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { relativeTime } from "@/lib/utils/format";

import { AdminSearchInput } from "./admin-search-input";
import { AdminTable, type AdminTableColumn } from "./admin-table";
import { useAdminUsers, useUpdateAdminUser } from "../hooks";
import { adminErrorMessage } from "../lib/errors";
import { userAdminBlockReason } from "../lib/gating";
import type { AdminUser } from "../types";

type ToggleField = "is_active" | "is_super_admin";

function UserRowActions({
  row,
  blocked,
  error,
  pending,
  onToggle,
}: {
  row: AdminUser;
  blocked: string | null;
  error?: string;
  pending: boolean;
  onToggle: (field: ToggleField) => void;
}) {
  const controls = (
    <div className="flex items-center justify-end gap-1">
      <Button
        variant="outline"
        size="sm"
        aria-pressed={!row.is_active}
        disabled={blocked !== null || pending}
        onClick={() => onToggle("is_active")}
      >
        {row.is_active ? "Deactivate" : "Activate"}
      </Button>
      <Button
        variant={row.is_super_admin ? "secondary" : "outline"}
        size="sm"
        aria-pressed={row.is_super_admin}
        disabled={blocked !== null || pending}
        onClick={() => onToggle("is_super_admin")}
      >
        {row.is_super_admin ? "Revoke admin" : "Make admin"}
      </Button>
    </div>
  );

  return (
    <div className="flex flex-col items-end gap-1">
      {blocked !== null ? (
        <RoleGate allowed={false} reason={blocked}>
          {controls}
        </RoleGate>
      ) : (
        controls
      )}
      {error ? (
        <p role="alert" className="text-2xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Instance-wide user directory with access toggles (super-admin panel). */
export function AdminUsers() {
  const searchParams = useSearchParams();
  const q = searchParams.get("q") ?? "";
  const { user: actor } = useSession();
  const users = useAdminUsers(q);
  const update = useUpdateAdminUser();

  const rows = users.data?.pages.flatMap((page) => page.data) ?? [];

  // The mutation is shared by every row, so the failure is attributed to the
  // row that triggered it and rendered inline there.
  const failedId = update.error ? update.variables?.id : undefined;
  const failureMessage = update.error
    ? adminErrorMessage(update.error, "Could not update this user.")
    : null;

  function toggle(row: AdminUser, field: ToggleField) {
    const patch =
      field === "is_active"
        ? { is_active: !row.is_active }
        : { is_super_admin: !row.is_super_admin };
    update.mutate({ id: row.id, patch });
  }

  if (users.isError && rows.length === 0) {
    return (
      <div className="mx-auto w-full max-w-[1100px] p-4 md:p-6">
        <ErrorState error={users.error} onRetry={() => void users.refetch()} />
      </div>
    );
  }

  const columns: AdminTableColumn<AdminUser>[] = [
    {
      id: "user",
      header: "User",
      cell: (row) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <UserAvatar
            user={{ id: row.id, name: row.name, avatar_url: null }}
            size="sm"
            showTooltip={false}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-medium text-foreground">{row.name}</span>
              {row.is_super_admin ? (
                <Badge variant="default">
                  <ShieldCheck />
                  Super admin
                </Badge>
              ) : null}
            </div>
            <p className="truncate text-2xs text-muted-foreground">{row.email}</p>
          </div>
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      width: "w-[110px]",
      cell: (row) => (
        <Badge variant={row.is_active ? "success" : "destructive"}>
          {row.is_active ? "Active" : "Inactive"}
        </Badge>
      ),
    },
    {
      id: "workspaces",
      header: "Workspaces",
      numeric: true,
      width: "w-[120px]",
      cell: (row) => <span className="text-muted-foreground">{row.workspace_count}</span>,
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
    {
      id: "actions",
      header: "Actions",
      width: "w-[220px]",
      cell: (row) => (
        <UserRowActions
          row={row}
          blocked={userAdminBlockReason(actor, row)}
          error={failedId === row.id ? (failureMessage ?? undefined) : undefined}
          pending={update.isPending && update.variables?.id === row.id}
          onToggle={(field) => toggle(row, field)}
        />
      ),
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-5 p-4 md:p-6">
      <PageHeader
        title="Users"
        description="Every account on this instance. Deactivating a user blocks sign-in immediately."
      >
        <AdminSearchInput
          label="Search users by name or email"
          placeholder="Search users…"
        />
      </PageHeader>

      <AdminTable
        caption="Instance users with status, super-admin access, workspace count and sign-up date."
        columns={columns}
        rows={rows}
        getRowId={(row) => row.id}
        isLoading={users.isPending}
        emptyState={
          <EmptyState
            icon={q ? SearchX : Users}
            title={q ? "No users match your search." : "No users yet."}
            description={
              q
                ? "Try a different name or email address."
                : "Accounts appear here as soon as someone registers."
            }
          />
        }
      />

      <div className="flex items-center justify-between px-1">
        <span className="text-2xs text-muted-foreground">
          {rows.length} user{rows.length === 1 ? "" : "s"} loaded
        </span>
        {users.hasNextPage ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void users.fetchNextPage()}
            disabled={users.isFetchingNextPage}
          >
            {users.isFetchingNextPage ? <Loader2 className="animate-spin" /> : null}
            {users.isFetchingNextPage ? "Loading…" : "Load more"}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
