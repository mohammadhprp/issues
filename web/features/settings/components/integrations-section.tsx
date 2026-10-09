"use client";

import {
  CheckCircle2,
  ChevronRight,
  GitBranch,
  GitMerge,
  GitPullRequest,
  Link2,
  RefreshCw,
  Search,
  TriangleAlert,
} from "lucide-react";
import * as React from "react";

import { ErrorState } from "@/components/common/error-state";
import { Section } from "@/components/common/section";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { RoleGate } from "@/components/settings/role-gate";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { relativeTime } from "@/lib/utils/format";
import { cn } from "@/lib/utils";

import { isWorkspaceAdmin } from "../lib/roles";
import {
  useIntegrationRepositories,
  useIntegrations,
  useLinkRepository,
  useSyncRepositories,
  useWebhookHealth,
} from "../hooks";
import type { Integration, IntegrationProvider, IntegrationRepository } from "../types";
import { ConnectProviderDialog } from "./connect-provider-dialog";

const STEPS = [
  { id: "connect", label: "Connect", description: "Link GitHub or GitLab" },
  { id: "repositories", label: "Repositories", description: "Choose repos per project" },
  { id: "automation", label: "Automation", description: "Map PR states to statuses" },
  { id: "webhooks", label: "Webhook health", description: "Verify events arrive" },
] as const;

const UNLINKED = "__none__";

const MAPPINGS: Array<{ state: string; target: string }> = [
  { state: "Draft PR/MR opened", target: "In Review" },
  { state: "PR/MR opened", target: "In Review" },
  { state: "PR/MR merged", target: "Done" },
  { state: "PR/MR closed unmerged", target: "No change" },
];

function providerLabel(provider: string): string {
  return provider === "gitlab" ? "GitLab" : "GitHub";
}

function ProviderIcon({ provider, className }: { provider: string; className?: string }) {
  const Icon = provider === "gitlab" ? GitMerge : GitPullRequest;
  return <Icon className={className} />;
}

function StepNav({
  step,
  onStep,
}: {
  step: number;
  onStep: (index: number) => void;
}) {
  return (
    <ol className="flex flex-wrap gap-1.5" aria-label="Integration setup steps">
      {STEPS.map((item, index) => {
        const active = index === step;
        const done = index < step;
        return (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => onStep(index)}
              aria-current={active ? "step" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-md border px-3 py-2 text-left transition-colors",
                active
                  ? "border-primary bg-accent"
                  : "border-border hover:bg-accent/50",
              )}
            >
              <span
                className={cn(
                  "flex size-5 items-center justify-center rounded-full text-2xs font-semibold",
                  done
                    ? "bg-success text-success-foreground"
                    : active
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground",
                )}
              >
                {done ? <CheckCircle2 className="size-3" /> : index + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-medium text-foreground">{item.label}</span>
                <span className="hidden text-2xs text-muted-foreground sm:block">
                  {item.description}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function ProviderCard({
  provider,
  integration,
  canManage,
  onConnect,
}: {
  provider: IntegrationProvider;
  integration: Integration | null;
  canManage: boolean;
  onConnect: () => void;
}) {
  const connected = Boolean(integration);
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-4">
      <span className="flex size-10 items-center justify-center rounded-lg border border-border bg-muted/40 text-foreground">
        <ProviderIcon provider={provider} className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-foreground">{providerLabel(provider)}</span>
          <Badge variant={connected ? "success" : "muted"}>
            {connected ? integration?.status ?? "connected" : "Not connected"}
          </Badge>
        </div>
        <p className="truncate text-2xs text-muted-foreground">
          {connected
            ? `Connected ${integration?.install_id ? `· install ${integration.install_id}` : ""}`
            : `Match ${providerLabel(provider)} pull/merge requests to issues by key.`}
        </p>
      </div>
      <RoleGate allowed={canManage} reason="Only workspace admins can connect providers.">
        <Button variant={connected ? "outline" : "default"} size="sm" onClick={onConnect}>
          {connected ? "Reconnect" : "Connect"}
        </Button>
      </RoleGate>
    </div>
  );
}

function RepositoriesStep({
  integration,
  canManage,
}: {
  integration: Integration;
  canManage: boolean;
}) {
  const { workspace, projects } = useWorkspace();
  const query = useIntegrationRepositories(workspace.id, integration.id);
  const link = useLinkRepository(workspace.id, integration.id);
  const sync = useSyncRepositories(workspace.id, integration.id);
  const [search, setSearch] = React.useState("");

  const repositories = React.useMemo(() => query.data ?? [], [query.data]);
  const filtered = React.useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return repositories;
    return repositories.filter((repo) => repo.full_name.toLowerCase().includes(needle));
  }, [repositories, search]);

  const projectById = React.useMemo(() => {
    const map = new Map(projects.map((project) => [project.id, project]));
    return map;
  }, [projects]);

  return (
    <Section
      title="Repositories"
      description={`Choose which ${providerLabel(integration.provider)} repositories link to each project.`}
      action={
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search repositories…"
              aria-label="Search repositories"
              className="h-8 w-[200px] pl-8 text-xs"
            />
          </div>
          {canManage ? (
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              disabled={sync.isPending}
              onClick={() => sync.mutate()}
            >
              <RefreshCw className={cn("size-3.5", sync.isPending && "animate-spin")} />
              Sync
            </Button>
          ) : null}
        </div>
      }
      flush
    >
      {query.isPending ? (
        <div className="space-y-2 p-4" aria-busy="true">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-8 w-full" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} compact />
      ) : repositories.length === 0 ? (
        <EmptyState
          icon={GitBranch}
          size="sm"
          title="No repositories discovered"
          description="Sync to import the repositories this connection can read."
        />
      ) : filtered.length === 0 ? (
        <EmptyState icon={Search} size="sm" title="No repositories match your search" />
      ) : (
        <ul className="divide-y divide-border">
          <li className="hidden items-center gap-3 px-4 py-2 text-2xs font-medium uppercase tracking-wide text-muted-foreground md:flex">
            <span className="flex-1">Repository</span>
            <span className="w-24">Default branch</span>
            <span className="w-48">Linked project</span>
          </li>
          {filtered.map((repository) => (
            <RepositoryRow
              key={repository.id}
              repository={repository}
              projects={projects.map((project) => ({ id: project.id, name: project.name }))}
              linkedName={
                repository.project_id
                  ? projectById.get(repository.project_id)?.name ?? "Linked"
                  : null
              }
              canLink={canManage}
              pending={link.isPending && link.variables?.repositoryId === repository.id}
              onLink={(projectId) =>
                link.mutate({ repositoryId: repository.id, projectId })
              }
            />
          ))}
        </ul>
      )}
    </Section>
  );
}

function RepositoryRow({
  repository,
  projects,
  linkedName,
  canLink,
  pending,
  onLink,
}: {
  repository: IntegrationRepository;
  projects: Array<{ id: string; name: string }>;
  linkedName: string | null;
  canLink: boolean;
  pending: boolean;
  onLink: (projectId: string) => void;
}) {
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <span className="block truncate text-sm text-foreground">{repository.full_name}</span>
        <span className="block truncate text-2xs text-muted-foreground">
          {providerLabel(repository.provider)}
        </span>
      </div>
      <span className="hidden w-24 shrink-0 text-xs text-muted-foreground md:block">
        {repository.default_branch ?? "—"}
      </span>
      <div className="flex w-48 shrink-0 items-center gap-2">
        {canLink ? (
          <Select
            value={repository.project_id ?? UNLINKED}
            onValueChange={(value) => {
              if (value !== UNLINKED) onLink(value);
            }}
            disabled={pending}
          >
            <SelectTrigger className="h-8 text-xs" aria-label={`Link ${repository.full_name}`}>
              <SelectValue placeholder="Link to project" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={UNLINKED}>Not linked</SelectItem>
              {projects.map((project) => (
                <SelectItem key={project.id} value={project.id}>
                  {project.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {linkedName ? (
              <>
                <Link2 className="size-3.5" />
                {linkedName}
              </>
            ) : (
              "Not linked"
            )}
          </span>
        )}
      </div>
    </li>
  );
}

function AutomationStep() {
  return (
    <Section
      title="Automation"
      description="When code events happen, move the linked issue automatically."
    >
      <ul className="space-y-2">
        {MAPPINGS.map((mapping) => (
          <li
            key={mapping.state}
            className="flex flex-wrap items-center gap-2 rounded-md border border-border px-3 py-2 text-sm"
          >
            <span className="text-muted-foreground">When {mapping.state}</span>
            <ChevronRight className="size-3.5 text-muted-foreground" />
            <span className="text-foreground">move issue to {mapping.target}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-2xs text-muted-foreground">
        Defaults are seeded per project when a repository is linked (matching the
        project&apos;s In Review and Done statuses). Custom mapping is not exposed by
        the API yet, so these rules apply automatically.
      </p>
    </Section>
  );
}

function WebhookStep({ integration }: { integration: Integration }) {
  const { workspace } = useWorkspace();
  const query = useWebhookHealth(workspace.id, integration.id);

  return (
    <Section title="Webhook health" description="Recent delivery activity for this provider.">
      {query.isPending ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-busy="true">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-16 w-full" />
          ))}
        </div>
      ) : query.isError || !query.data ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} compact />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-md border border-border p-3">
            <p className="text-2xs text-muted-foreground">Status</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-foreground">
              {query.data.connected ? (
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
          <div className="rounded-md border border-border p-3">
            <p className="text-2xs text-muted-foreground">Last event</p>
            <p className="mt-0.5 text-sm text-foreground">
              {query.data.last_event ? relativeTime(query.data.last_event) : "—"}
            </p>
          </div>
          <div className="rounded-md border border-border p-3">
            <p className="text-2xs text-muted-foreground">Last success</p>
            <p className="mt-0.5 text-sm text-foreground">
              {query.data.last_success ? relativeTime(query.data.last_success) : "—"}
            </p>
          </div>
          <div className="rounded-md border border-border p-3">
            <p className="text-2xs text-muted-foreground">Received / processed</p>
            <p className="mt-0.5 text-sm tabular-nums text-foreground">
              {query.data.received} / {query.data.processed}
            </p>
          </div>
          {query.data.last_error ? (
            <div className="col-span-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 sm:col-span-4">
              <p className="text-2xs font-medium text-destructive">Last error</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{query.data.last_error}</p>
            </div>
          ) : null}
        </div>
      )}
    </Section>
  );
}

/** Workspace integrations setup wizard (spec §49). */
export function IntegrationsSection() {
  const { workspace } = useWorkspace();
  const canManage = isWorkspaceAdmin(workspace.role);
  const query = useIntegrations(workspace.id);
  const integrations = query.data ?? [];

  const [step, setStep] = React.useState(0);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [connectProvider, setConnectProvider] = React.useState<IntegrationProvider | null>(null);

  const selected =
    integrations.find((integration) => integration.id === selectedId) ??
    integrations[0] ??
    null;

  const github = integrations.find((integration) => integration.provider === "github") ?? null;
  const gitlab = integrations.find((integration) => integration.provider === "gitlab") ?? null;

  if (query.isPending) {
    return (
      <Section title="Integrations">
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-24 w-full" />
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

  return (
    <div className="flex flex-col gap-5">
      <StepNav step={step} onStep={setStep} />

      {step === 0 ? (
        <Section
          title="Connect a provider"
          description="GitHub and GitLab pull/merge requests are matched to issues by key (e.g. ENG-123)."
        >
          <div className="grid gap-3">
            <ProviderCard
              provider="github"
              integration={github}
              canManage={canManage}
              onConnect={() => setConnectProvider("github")}
            />
            <ProviderCard
              provider="gitlab"
              integration={gitlab}
              canManage={canManage}
              onConnect={() => setConnectProvider("gitlab")}
            />
          </div>
        </Section>
      ) : null}

      {step > 0 && !selected ? (
        <Section title={STEPS[step]?.label}>
          <EmptyState
            icon={GitBranch}
            title="Connect a provider first"
            description="Once GitHub or GitLab is connected you can configure repositories, automation and webhook health."
            action={
              <Button size="sm" variant="outline" onClick={() => setStep(0)}>
                Back to connect
              </Button>
            }
          />
        </Section>
      ) : null}

      {step > 0 && selected ? (
        <>
          {integrations.length > 1 ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Provider</span>
              <Select
                value={selected.id}
                onValueChange={(value) => setSelectedId(value)}
              >
                <SelectTrigger className="h-8 w-[160px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {integrations.map((integration) => (
                    <SelectItem key={integration.id} value={integration.id}>
                      {providerLabel(integration.provider)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          {step === 1 ? <RepositoriesStep integration={selected} canManage={canManage} /> : null}
          {step === 2 ? <AutomationStep /> : null}
          {step === 3 ? <WebhookStep integration={selected} /> : null}
        </>
      ) : null}

      {connectProvider ? (
        <ConnectProviderDialog
          provider={connectProvider}
          open
          onOpenChange={(open) => !open && setConnectProvider(null)}
        />
      ) : null}
    </div>
  );
}
