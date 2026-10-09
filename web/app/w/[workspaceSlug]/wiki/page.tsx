"use client";

import { useSession } from "@/components/providers/session-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { WikiExperience } from "@/features/wiki/components/WikiExperience";

/** Workspace-root wiki: nested pages with a rich editor, outline and search. */
export default function WorkspaceWikiPage() {
  const { workspace, members } = useWorkspace();
  const { user } = useSession();

  return (
    <div className="h-full">
      <WikiExperience
        scope={{ kind: "workspace", workspaceId: workspace.id, projectId: null }}
        workspaceSlug={workspace.slug}
        title="Wiki"
        rootLabel="Wiki"
        rootHref={`/w/${workspace.slug}/wiki`}
        canEdit={Boolean(user)}
        members={members}
      />
    </div>
  );
}
