"use client";

import { useQuery } from "@tanstack/react-query";
import { FolderX } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";

import { ProjectProvider } from "@/components/providers/project-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { ProjectNav } from "@/components/shell/project-nav";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { listLabels, listProjects, listStatuses } from "@/lib/api/projects";
import { queryKeys } from "@/lib/query/keys";

function ProjectSkeleton() {
  return (
    <div className="flex flex-col">
      <div className="flex h-11 items-center gap-3 border-b border-border px-4">
        <Skeleton className="size-5 rounded" />
        <Skeleton className="h-4 w-32" />
        <Skeleton className="ml-4 h-6 w-64" />
      </div>
      <div className="space-y-4 p-6">
        <Skeleton className="h-6 w-56" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    </div>
  );
}

/**
 * Project shell: resolves the project by key, loads its workflow config, and
 * renders the project-local navigation rail.
 */
export default function ProjectLayout({ children }: { children: React.ReactNode }) {
  const params = useParams<{ workspaceSlug: string; projectKey: string }>();
  const { workspace } = useWorkspace();

  const projectsQuery = useQuery({
    queryKey: queryKeys.workspaces.projects(workspace.id),
    queryFn: () => listProjects(workspace.id),
    staleTime: 60_000,
  });

  const project =
    projectsQuery.data?.find(
      (item) => item.key.toLowerCase() === params.projectKey?.toLowerCase(),
    ) ?? null;

  const statusesQuery = useQuery({
    queryKey: queryKeys.projects.statuses(project?.id ?? "none"),
    queryFn: () => listStatuses(project?.id as string),
    enabled: Boolean(project?.id),
    staleTime: 5 * 60_000,
    retry: false,
  });

  const labelsQuery = useQuery({
    queryKey: queryKeys.projects.labels(project?.id ?? "none"),
    queryFn: () => listLabels(project?.id as string),
    enabled: Boolean(project?.id),
    staleTime: 5 * 60_000,
    retry: false,
  });

  if (projectsQuery.isPending) {
    return <ProjectSkeleton />;
  }

  if (!project) {
    return (
      <div className="p-6">
        <EmptyState
          icon={FolderX}
          title="Project not found"
          description={`No project with the key “${params.projectKey}” exists in ${workspace.name}.`}
          action={
            <Button variant="outline" asChild>
              <Link href={`/w/${workspace.slug}/projects`}>Back to projects</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <ProjectProvider
      project={project}
      statuses={statusesQuery.data ?? []}
      labels={labelsQuery.data ?? []}
    >
      <div className="flex min-h-full flex-col">
        <ProjectNav />
        <div className="flex-1">{children}</div>
      </div>
    </ProjectProvider>
  );
}
