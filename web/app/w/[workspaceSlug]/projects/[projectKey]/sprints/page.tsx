"use client";

import { useParams } from "next/navigation";

import { useProject } from "@/components/providers/project-provider";
import { SprintList } from "@/features/sprints/components/sprint-list";

/** Project sprints page — grouped sprint list (spec §11). */
export default function SprintsPage() {
  const params = useParams<{ workspaceSlug: string; projectKey: string }>();
  const { project } = useProject();

  return (
    <SprintList
      projectId={project.id}
      projectKey={project.key}
      workspaceSlug={params.workspaceSlug}
    />
  );
}
