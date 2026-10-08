"use client";

import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import Link from "next/link";

import { AssigneePicker } from "@/components/domain/assignee-picker";
import { IssueKey } from "@/components/domain/issue-key";
import { LabelPicker } from "@/components/domain/label-picker";
import { PriorityBadge } from "@/components/domain/priority-badge";
import { TypeIcon } from "@/components/domain/type-icon";
import { ErrorState } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Skeleton } from "@/components/ui/skeleton";
import { getIssue } from "@/lib/api/issues";
import type { UpdateIssueInput } from "@/lib/api/issues";
import { queryKeys } from "@/lib/query/keys";
import { cn } from "@/lib/utils";
import type { Issue, Label, Member, ProjectStatus } from "@/types";

import type { IssuePatch } from "@/features/board/lib/cache";
import { assigneePatch, labelsPatch, statusPatch } from "@/features/board/lib/optimistic";

function stripHtml(html: string | null): string {
  if (!html) return "";
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

export interface IssuePreviewDrawerProps {
  issueKey: string | null;
  onOpenChange: (open: boolean) => void;
  /** e.g. `/w/acme/projects/ENG/issues` */
  issueBasePath: string;
  statuses: ProjectStatus[];
  members: Member[];
  labels: Label[];
  onQuickUpdate: (issueId: string, body: UpdateIssueInput, optimistic: IssuePatch) => void;
}

function MetaRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-1.5">
      <span className="w-24 shrink-0 text-xs text-muted-foreground">{label}</span>
      <div className="min-w-0 flex-1 text-sm text-foreground">{children}</div>
    </div>
  );
}

/**
 * Lightweight issue peek shown over the board/backlog via `?issue=KEY`, so the
 * underlying context (filters, scroll) is preserved. The full issue page is
 * owned by the issue agent and linked from here.
 */
function IssuePreviewDrawer({
  issueKey,
  onOpenChange,
  issueBasePath,
  statuses,
  members,
  labels,
  onQuickUpdate,
}: IssuePreviewDrawerProps) {
  const query = useQuery({
    queryKey: queryKeys.issues.detail(issueKey ?? "none"),
    queryFn: ({ signal }) => getIssue(issueKey as string, signal),
    enabled: Boolean(issueKey),
    staleTime: 10_000,
  });

  const issue: Issue | undefined = query.data;

  return (
    <Drawer open={Boolean(issueKey)} onOpenChange={onOpenChange}>
      <DrawerContent width="default">
        <DrawerTitle className="sr-only">
          {issue ? `${issue.key}: ${issue.title}` : "Issue preview"}
        </DrawerTitle>
        <DrawerHeader>
          {issue ? (
            <>
              <TypeIcon type={issue.type} />
              <IssueKey issueKey={issue.key} />
              <PriorityBadge priority={issue.priority} />
            </>
          ) : (
            <Skeleton className="h-4 w-32" />
          )}
        </DrawerHeader>

        <DrawerBody className="px-4 py-4">
          {query.isPending ? (
            <div className="space-y-3" aria-busy="true">
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          ) : query.isError || !issue ? (
            <ErrorState
              error={query.error}
              onRetry={() => void query.refetch()}
              title="Couldn't load this issue"
              compact
            />
          ) : (
            <div className="space-y-4">
              <h2 className="text-base font-semibold leading-snug text-foreground">
                {issue.title}
              </h2>

              <div className="rounded-lg border border-border p-3">
                <MetaRow label="Status">
                  <SearchableSelect
                    value={issue.status.id}
                    onValueChange={(statusId) => {
                      const next = statuses.find((item) => item.id === statusId);
                      if (next) {
                        onQuickUpdate(issue.id, { status_id: next.id }, statusPatch(next));
                      }
                    }}
                    options={statuses.map((status) => ({
                      value: status.id,
                      label: status.name,
                    }))}
                    placeholder="Status"
                    searchPlaceholder="Search statuses…"
                    aria-label="Status"
                    className="h-8 text-sm"
                  />
                </MetaRow>

                <MetaRow label="Assignee">
                  <AssigneePicker
                    value={issue.assignee?.id ?? null}
                    members={members}
                    onChange={(userId) =>
                      onQuickUpdate(
                        issue.id,
                        { assignee_id: userId },
                        assigneePatch(userId, members),
                      )
                    }
                  />
                </MetaRow>

                <MetaRow label="Labels">
                  <LabelPicker
                    labels={labels}
                    value={issue.labels.map((label) => label.id)}
                    onChange={(labelIds) =>
                      onQuickUpdate(
                        issue.id,
                        { labels: labelIds },
                        labelsPatch(labelIds, labels),
                      )
                    }
                  />
                </MetaRow>

                <MetaRow label="Story points">
                  <span className="tabular-nums">{issue.story_points ?? "—"}</span>
                </MetaRow>

                <MetaRow label="Sprint">
                  <span className={cn(!issue.sprint_id && "text-muted-foreground")}>
                    {issue.sprint_id ? "Assigned" : "Backlog"}
                  </span>
                </MetaRow>
              </div>

              <div>
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Description
                </p>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                  {stripHtml(issue.description) || "No description yet."}
                </p>
              </div>
            </div>
          )}
        </DrawerBody>

        {issue ? (
          <div className="border-t border-border p-3">
            <Button variant="outline" size="sm" className="w-full" asChild>
              <Link href={`${issueBasePath}/${issue.key}`}>
                <ExternalLink />
                Open full issue
              </Link>
            </Button>
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}

export { IssuePreviewDrawer };
