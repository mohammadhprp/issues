"use client";

import { CheckCircle2, GitBranch, GitMerge, GitPullRequest, Link2, RefreshCw, TriangleAlert } from "lucide-react";
import Link from "next/link";

import { ErrorState } from "@/components/common/error-state";
import { Section } from "@/components/common/section";
import { useProject } from "@/components/providers/project-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { RoleGate } from "@/components/settings/role-gate";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { relativeTime } from "@/lib/utils/format";
import { isWorkspaceAdmin } from "@/features/settings/lib/roles";
import {
  useIntegrationRepositories,
  useIntegrations,
  useLinkRepository,
  useWebhookHealth,
} from "@/features/settings/hooks";

import type { Integration, IntegrationRepository } from "@/features/settings/types";
import { useProjectPermissions } from "../../lib/roles";

const DEFAULT_MAPPINGS: Array<{ state: string; target: string }> = [
  { state: "Draft PR/MR", target: "In Review" },
  { state: "Open PR/MR", target: "In Review" },
  { state: "Merged PR/MR", target: "Done" },
  { state: "Closed (unmerged)", target: "No change" },
];

function WebhookHealthPanel({ workspaceId, integrationId }: { workspaceId: string; integrationId: string }) {
  const query = useWebhookHealth(workspaceId, integrationId);

  if (query.isPending) {
    return <Skeleton className="h-16 w-full" />;
  }
  if (query.isError || !query.data) {
    return (
      <ErrorState error={query.error} onRetry={() => void query.refetch()} compact />
    );
  }
  const health = query.data;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div className="rounded-md border border-border p-2.5">
        <p className="text-2xs text-muted-foreground">Status</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-sm text-foreground">
          {health.connected ? (
            <>
              <CheckCircle2 className="size-3.5 text-success" /> Connected
            </>
          ) : (
            <>
              <TriangleAlert className="size-3.5 text-warning" /> Disconnected
            </>
          )}
        </p>
      </div>
      <div className="rounded-md border border-border p-2.5">
        <p className="text-2xs text-muted-foreground">Last event</p>
        <p className="mt-0.5 text-sm text-foreground">
          {health.last_event ? relativeTime(health.last_event) : "—"}
        </p>
      </div>
      <div className="rounded-md border border-border p-2.5">
        <p className="text-2xs text-muted-foreground">Processed</p>
        <p className="mt-0.5 text-sm tabular-nums text-foreground">
          {health.processed}/{health.received}
        </p>
      </div>
      <div className="rounded-md border border-border p-2.5">
        <p className="text-2xs text-muted-foreground">Failed</p>
        <p className="mt-0.5 text-sm tabular-nums text-foreground">{health.failed}</p>
      </div>
      {health.last_error ? (
        <div className="col-span-2 rounded-md border border-destructive/30 bg-destructive/5 p-2.5 sm:col-span-4">
          <p className="text-2xs font-medium text-destructive">Last error</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{health.last_error}</p>
        </div>
      ) : null}
    </div>
  );
}

function RepositoryRow({
  repository,
  projectId,
  canLink,
  integrationId,
}: {
  repository: IntegrationRepository;
  projectId: string;
  canLink: boolean;
  integrationId: string;
}) {
  const { workspace } = useWorkspace();
  const link = useLinkRepository(workspace.id, integrationId);
  const linkedToThisProject = repository.project_id === projectId;

  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <GitBranch className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-foreground">{repository.full_name}</span>
        <span className="block truncate text-2xs text-muted-foreground">
          {repository.default_branch ? `default: ${repository.default_branch}` : "no default branch"}
        </span>
      </span>
      {linkedToThisProject ? (
        <Badge variant="success">Linked</Badge>
      ) : repository.project_id ? (
        <Badge variant="muted">Other project</Badge>
      ) : (
        <RoleGate allowed={canLink} reason="Only workspace admins can link repositories.">
          <Button
            size="sm"
            variant="outline"
            disabled={link.isPending}
            onClick={() =>
              link.mutate({ repositoryId: repository.id, projectId })
            }
          >
            <Link2 />
            Link
          </Button>
        </RoleGate>
      )}
    </li>
  );
}

function IntegrationCard({
  integration,
  projectId,
  canLink,
}: {
  integration: Integration;
  projectId: string;
  canLink: boolean;
}) {
  const { workspace } = useWorkspace();
  const reposQuery = useIntegrationRepositories(workspace.id, integration.id);
  const repos = reposQuery.data ?? [];
  const linked = repos.filter((repo) => repo.project_id === projectId);

  const ProviderIcon = integration.provider === "gitlab" ? GitMerge : GitPullRequest;

  return (
    <Section
      title={
        <span className="flex items-center gap-2">
          <ProviderIcon className="size-4" />
          {integration.provider === "gitlab" ? "GitLab" : "GitHub"}
        </span>
      }
      action={
        <Badge variant={integration.status === "connected" ? "success" : "muted"}>
          {integration.status}
        </Badge>
      }
      contentClassName="space-y-4"
    >
      <div>
        <h3 className="mb-2 text-2xs font-semibold uppercase tracking-wide text-muted-foreground">
          Webhook health
        </h3>
        <WebhookHealthPanel workspaceId={workspace.id} integrationId={integration.id} />
      </div>

      <div>
        <h3 className="mb-2 text-2xs font-semibold uppercase tracking-wide text-muted-foreground">
          Repositories
        </h3>
        {reposQuery.isPending ? (
          <Skeleton className="h-16 w-full" />
        ) : reposQuery.isError ? (
          <ErrorState error={reposQuery.error} onRetry={() => void reposQuery.refetch()} compact />
        ) : repos.length === 0 ? (
          <p className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">
            No repositories discovered yet. Connect and grant access in workspace settings.
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border">
            {[...repos].sort((a, b) => {
              const aLinked = a.project_id === projectId ? 0 : 1;
              const bLinked = b.project_id === projectId ? 0 : 1;
              return aLinked - bLinked || a.full_name.localeCompare(b.full_name);
            }).map((repository) => (
              <RepositoryRow
                key={repository.id}
                repository={repository}
                projectId={projectId}
                canLink={canLink}
                integrationId={integration.id}
              />
            ))}
          </ul>
        )}
        {linked.length === 0 ? (
          <p className="mt-2 text-2xs text-muted-foreground">
            No repository is linked to this project yet.
          </p>
        ) : null}
      </div>

      <div>
        <h3 className="mb-2 text-2xs font-semibold uppercase tracking-wide text-muted-foreground">
          Automation
        </h3>
        <ul className="divide-y divide-border rounded-md border border-border text-xs">
          {DEFAULT_MAPPINGS.map((mapping) => (
            <li key={mapping.state} className="flex items-center justify-between px-3 py-2">
              <span className="text-muted-foreground">When {mapping.state}</span>
              <span className="text-foreground">→ {mapping.target}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-2xs text-muted-foreground">
          Defaults are seeded when a repository is linked. Per-project mapping
          customisation isn&apos;t exposed by the API yet.
        </p>
      </div>
    </Section>
  );
}

/** Project-scoped integrations: link repos + health (spec §47, §49). */
export function IntegrationsSection() {
  const { project } = useProject();
  const { workspace } = useWorkspace();
  const permissions = useProjectPermissions(project);
  const query = useIntegrations(workspace.id);
  const canLink = isWorkspaceAdmin(workspace.role) && permissions.canManageProject;

  const integrations = query.data ?? [];

  if (query.isPending) {
    return (
      <Section title="Integrations">
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      </Section>
    );
  }

  if (query.isError) {
    return (
      <Section title="Integrations">
        <ErrorState error={query.error} onRetry={() => void query.refetch()} compact />
      </Section>
    );
  }

  if (integrations.length === 0) {
    return (
      <Section title="Integrations" description="Link code activity to issues in this project.">
        <EmptyState
          icon={GitBranch}
          title="No code providers connected"
          description="Connect GitHub or GitLab in workspace settings, then link repositories to this project."
          action={
            <Button size="sm" variant="outline" asChild>
              <Link href={`/w/${workspace.slug}/settings?section=integrations`}>
                <RefreshCw />
                Go to workspace integrations
              </Link>
            </Button>
          }
        />
      </Section>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {integrations.map((integration) => (
        <IntegrationCard
          key={integration.id}
          integration={integration}
          projectId={project.id}
          canLink={canLink}
        />
      ))}
    </div>
  );
}
