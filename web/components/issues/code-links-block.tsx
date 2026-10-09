"use client";

import { GitMerge, GitPullRequest, GitBranch, ExternalLink } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { relativeTime } from "@/lib/utils/format";
import type { CodeLink } from "@/types";

import { SectionEmpty } from "@/components/issues/section-empty";

export interface CodeLinksBlockProps {
  links: CodeLink[] | undefined;
  isLoading?: boolean;
  error?: unknown;
  onRetry?: () => void;
}

const STATE_VARIANT: Record<
  CodeLink["state"],
  "default" | "secondary" | "muted" | "success" | "destructive"
> = {
  draft: "muted",
  open: "default",
  merged: "success",
  closed: "destructive",
};

/** GitHub/GitLab PR/MR links with a friendly empty state. */
export function CodeLinksBlock({ links, isLoading, error, onRetry }: CodeLinksBlockProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <GitPullRequest className="size-4 text-muted-foreground" aria-hidden />
        <h3 className="text-sm font-semibold text-foreground">Code</h3>
      </div>

      {isLoading ? (
        <div className="space-y-1.5">
          <Skeleton className="h-10 w-full" />
        </div>
      ) : error ? (
        <div className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-xs text-muted-foreground">
          <span>Couldn&apos;t load linked code.</span>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="font-medium text-primary hover:underline"
            >
              Retry
            </button>
          ) : null}
        </div>
      ) : !links || links.length === 0 ? (
        <SectionEmpty
          icon={GitPullRequest}
          message="Mention this issue key in a PR/MR title or branch name to link it automatically."
        />
      ) : (
        <ul className="space-y-1.5">
          {links.map((link) => {
            const Icon = link.provider === "gitlab" ? GitMerge : GitPullRequest;
            const url = link.url ?? undefined;
            return (
              <li
                key={link.id}
                className="rounded-md border border-border p-2.5 transition-colors hover:bg-accent/40"
              >
                <div className="flex items-start gap-2">
                  <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Badge variant={STATE_VARIANT[link.state]} className="capitalize">
                        {link.is_draft ? "Draft" : link.state}
                      </Badge>
                      <span className="truncate text-2xs text-muted-foreground">
                        {link.repository}
                        {link.number ? ` #${link.number}` : ""}
                      </span>
                    </div>
                    {url ? (
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="mt-1 flex items-center gap-1 text-sm font-medium text-foreground hover:text-primary"
                      >
                        <span className="truncate">{link.title}</span>
                        <ExternalLink className="size-3 shrink-0" />
                      </a>
                    ) : (
                      <span className="mt-1 block truncate text-sm font-medium text-foreground">
                        {link.title}
                      </span>
                    )}
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-2xs text-muted-foreground">
                      {link.source_branch ? (
                        <span className="inline-flex items-center gap-1">
                          <GitBranch className="size-3" aria-hidden />
                          {link.source_branch}
                        </span>
                      ) : null}
                      {link.author_name ? <span>{link.author_name}</span> : null}
                      <span>{relativeTime(link.updated_at ?? link.opened_at)}</span>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
