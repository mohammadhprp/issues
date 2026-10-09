"use client";

import {
  Building2,
  FolderKanban,
  FolderPlus,
  Monitor,
  Moon,
  Settings,
  SquarePlus,
  Sun,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import * as React from "react";

import {
  useRegisterCommands,
  type CommandAction,
} from "@/components/providers/command-menu-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { useCreateIssueContext } from "@/features/issues/components/CreateIssueProvider";
import { useCanCreateWorkspace } from "@/lib/hooks/use-auth-config";
import { WORKSPACE_NAV } from "@/lib/navigation";
import { isEditableTarget } from "@/lib/utils";

/**
 * Registers the default command-menu actions for the workspace shell
 * (spec §22): navigation, project jump, create and theme commands.
 */
export function WorkspaceCommands() {
  const router = useRouter();
  const { workspace, projects } = useWorkspace();
  const { resolvedTheme, setTheme } = useTheme();
  const { openCreate } = useCreateIssueContext();
  const canCreateWorkspace = useCanCreateWorkspace();

  const base = `/w/${workspace.slug}`;

  // `C` (global quick create) and `N` (new issue) open the create dialog
  // directly. Capture phase runs before the shell's bubble-phase shortcuts so
  // the dialog opens without also opening the command menu.
  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === "c" || key === "n") {
        event.preventDefault();
        event.stopImmediatePropagation();
        openCreate();
      }
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [openCreate]);

  const actions = React.useMemo<CommandAction[]>(() => {
    const navigation: CommandAction[] = WORKSPACE_NAV.map((item) => ({
      id: `nav:${item.segment || "home"}`,
      label: item.label,
      group: "Navigate",
      icon: item.icon,
      keywords: [item.segment || "home"],
      perform: () => router.push(item.segment ? `${base}/${item.segment}` : base),
    }));

    const projectLinks: CommandAction[] = projects.map((project) => ({
      id: `project:${project.id}`,
      label: `Go to ${project.name}`,
      group: "Projects",
      icon: FolderKanban,
      keywords: [project.key, "project"],
      perform: () => router.push(`${base}/projects/${project.key}`),
    }));

    const create: CommandAction[] = [
      {
        id: "create:issue",
        label: "Create issue",
        group: "Create",
        icon: SquarePlus,
        shortcut: "C",
        keywords: ["new", "task", "bug", "story"],
        perform: () => openCreate(),
      },
      ...(canCreateWorkspace
        ? [
            {
              id: "create:workspace",
              label: "Create workspace",
              group: "Create",
              icon: Building2,
              keywords: ["new", "workspace"],
              perform: () => router.push("/w"),
            },
          ]
        : []),
      {
        id: "create:project",
        label: "Create project",
        group: "Create",
        icon: FolderPlus,
        keywords: ["new", "project"],
        perform: () => router.push(`${base}/projects?new=1`),
      },
    ];

    const preferences: CommandAction[] = [
      {
        id: "theme:toggle",
        label: resolvedTheme === "dark" ? "Switch to light theme" : "Switch to dark theme",
        group: "Preferences",
        icon: resolvedTheme === "dark" ? Sun : Moon,
        keywords: ["theme", "dark", "light"],
        perform: () => setTheme(resolvedTheme === "dark" ? "light" : "dark"),
      },
      {
        id: "theme:system",
        label: "Use system theme",
        group: "Preferences",
        icon: Monitor,
        keywords: ["theme", "system", "auto"],
        perform: () => setTheme("system"),
      },
      {
        id: "nav:settings",
        label: "Workspace settings",
        group: "Preferences",
        icon: Settings,
        keywords: ["settings", "admin"],
        perform: () => router.push(`${base}/settings`),
      },
    ];

    return [...create, ...navigation, ...projectLinks, ...preferences];
  }, [base, projects, resolvedTheme, router, setTheme, openCreate, canCreateWorkspace]);

  useRegisterCommands("workspace", actions);

  return null;
}
