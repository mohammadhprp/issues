"use client";

import { useProject } from "@/components/providers/project-provider";
import { useSession } from "@/components/providers/session-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { WikiExperience } from "@/features/wiki/components/WikiExperience";

/** Project wiki: documentation scoped to a single project. */
export default function ProjectWikiPage() {
  const { project } = useProject();
  const { workspace, members } = useWorkspace();
  const { user } = useSession();

  return (
    <div className="h-full">
      <WikiExperience
        scope={{ kind: "project", workspaceId: workspace.id, projectId: project.id }}
        workspaceSlug={workspace.slug}
        title={project.name}
        rootLabel={project.name}
        rootHref={`/w/${workspace.slug}/projects/${project.key}/wiki`}
        canEdit={Boolean(user)}
        members={members}
      />
    </div>
  );
}
