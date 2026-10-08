"use client";

import { useParams } from "next/navigation";

import { useProject } from "@/components/providers/project-provider";
import { SprintDetail } from "@/features/sprints/components/sprint-detail";

/** Sprint detail page — report widgets, burndown and planning (spec §11, §12). */
export default function SprintDetailPage() {
  const params = useParams<{
    workspaceSlug: string;
    projectKey: string;
    sprintId: string;
  }>();
  const { project } = useProject();

  return (
    <SprintDetail
      projectId={project.id}
      projectKey={project.key}
      workspaceSlug={params.workspaceSlug}
      sprintId={params.sprintId}
    />
  );
}
