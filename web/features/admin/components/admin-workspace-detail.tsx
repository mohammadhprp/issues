"use client";

import { ArrowLeft, Loader2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";

import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { Section } from "@/components/common/section";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/utils/format";
import type { ID } from "@/types";

import { AdminWorkspaceMemberList } from "./admin-workspace-member-list";
import { useAdminWorkspace, useDeleteAdminWorkspace } from "../hooks";
import { adminErrorMessage } from "../lib/errors";
import { isSlugConfirmed } from "../lib/gating";

/** Single-workspace god-mode view: metadata, roster and deletion. */
export function AdminWorkspaceDetailPanel({ workspaceId }: { workspaceId: ID }) {
  const router = useRouter();
  const query = useAdminWorkspace(workspaceId);
  const remove = useDeleteAdminWorkspace();

  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [typed, setTyped] = React.useState("");

  function closeConfirm() {
    if (remove.isPending) return;
    setConfirmOpen(false);
    setTyped("");
    remove.reset();
  }

  if (query.isError) {
    return (
      <div className="mx-auto w-full max-w-[1100px] p-4 md:p-6">
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </div>
    );
  }

  if (query.isPending || !query.data) {
    return (
      <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-5 p-4 md:p-6">
        <Skeleton className="h-7 w-56" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-20 w-full" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const workspace = query.data;

  const facts = [
    { label: "Owner", value: workspace.owner?.name ?? "—" },
    { label: "Members", value: String(workspace.members.length) },
    { label: "Created", value: formatDate(workspace.created_at) },
    { label: "Last updated", value: formatDate(workspace.updated_at) },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-5 p-4 md:p-6">
      <PageHeader
        title={workspace.name}
        description={
          <>
            <span className="font-mono text-2xs">/{workspace.slug}</span>
            {workspace.description ? ` · ${workspace.description}` : ""}
          </>
        }
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link href="/admin/workspaces">
                <ArrowLeft />
                All workspaces
              </Link>
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setConfirmOpen(true)}
            >
              <Trash2 />
              Delete workspace
            </Button>
          </>
        }
      />

      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {facts.map((fact) => (
          <div key={fact.label} className="rounded-lg border border-border bg-card p-4">
            <dt className="text-xs font-medium text-muted-foreground">{fact.label}</dt>
            <dd className="mt-2 truncate text-sm font-semibold text-foreground">
              {fact.value}
            </dd>
          </div>
        ))}
      </dl>

      <Section
        title="Members"
        description={`${workspace.members.length} member${workspace.members.length === 1 ? "" : "s"} in this workspace.`}
        flush
      >
        <div className="p-2">
          <AdminWorkspaceMemberList
            workspaceId={workspace.id}
            members={workspace.members}
          />
        </div>
      </Section>

      <Dialog open={confirmOpen} onOpenChange={(open) => (!open ? closeConfirm() : undefined)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete {workspace.name}?</DialogTitle>
            <DialogDescription>
              Every project, issue, wiki page, file and member in this workspace will be
              permanently deleted. Type the workspace slug to confirm.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="delete-workspace-slug">
              Type <span className="font-mono text-foreground">{workspace.slug}</span> to
              confirm
            </Label>
            <Input
              id="delete-workspace-slug"
              value={typed}
              autoComplete="off"
              disabled={remove.isPending}
              onChange={(event) => setTyped(event.target.value)}
            />
          </div>
          {remove.error ? (
            <p role="alert" className="text-xs text-destructive">
              {adminErrorMessage(remove.error, "Could not delete this workspace.")}
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={closeConfirm} disabled={remove.isPending}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!isSlugConfirmed(typed, workspace.slug) || remove.isPending}
              onClick={() =>
                remove.mutate(workspace.id, {
                  onSuccess: () => router.push("/admin/workspaces"),
                })
              }
            >
              {remove.isPending ? <Loader2 className="animate-spin" /> : null}
              {remove.isPending ? "Deleting…" : "Delete workspace"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
