"use client";

import { usePathname, useRouter } from "next/navigation";
import * as React from "react";

import { useCommandMenu } from "@/components/providers/command-menu-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { toast } from "@/components/ui/toast";
import { useAppShortcuts } from "@/lib/hooks/use-app-shortcuts";
import { PROJECT_SHORTCUT_SEGMENTS } from "@/lib/navigation";

/**
 * Wires global keyboard shortcuts for the workspace shell. Resolves the current
 * project from the URL so it can live at the shell level and never double-bind.
 */
export function WorkspaceShortcuts() {
  const { openMenu } = useCommandMenu();
  const { workspace, projects } = useWorkspace();
  const pathname = usePathname();
  const router = useRouter();

  const currentProjectKey = React.useMemo(() => {
    const segments = pathname.split("/").filter(Boolean);
    // /w/[slug]/projects/[key]/...
    if (segments[2] === "projects" && segments[3]) return segments[3];
    return null;
  }, [pathname]);

  const project = React.useMemo(
    () => projects.find((item) => item.key === currentProjectKey) ?? null,
    [projects, currentProjectKey],
  );

  useAppShortcuts({
    onCreate: () => openMenu("issue"),
    onNewIssue: () => {
      if (project) {
        openMenu("issue");
      } else {
        toast.info("Open a project first to create an issue");
      }
    },
    onNavigate: (target) => {
      if (!project) {
        toast.info("Open a project to use project shortcuts");
        return;
      }
      router.push(
        `/w/${workspace.slug}/projects/${project.key}/${PROJECT_SHORTCUT_SEGMENTS[target]}`,
      );
    },
  });

  return null;
}
