"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as React from "react";

import { useProject } from "@/components/providers/project-provider";
import {
  useRegisterCommands,
  type CommandAction,
} from "@/components/providers/command-menu-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { ProjectGlyph } from "@/components/shell/workspace-sidebar";
import { PROJECT_NAV, type NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** Primary project tabs. Epics lives inside the Backlog instead of the top bar. */
const PRIMARY_SEGMENTS = [
  "overview",
  "backlog",
  "board",
  "sprints",
  "issues",
  "wiki",
] as const;

/** Secondary destinations pinned to the right of the tab row. */
const TRAILING_SEGMENTS = ["reports", "settings"] as const;

function pickSegments(segments: readonly string[]): NavItem[] {
  return segments
    .map((segment) => PROJECT_NAV.find((item) => item.segment === segment))
    .filter((item): item is NavItem => Boolean(item));
}

const PRIMARY_NAV = pickSegments(PRIMARY_SEGMENTS);
const TRAILING_NAV = pickSegments(TRAILING_SEGMENTS);

/** Project-local navigation rail shown under the topbar. */
function ProjectNav() {
  const { workspace } = useWorkspace();
  const { project } = useProject();
  const pathname = usePathname();
  const router = useRouter();
  const base = `/w/${workspace.slug}/projects/${project.key}`;

  // The command palette still exposes every destination, including Epics.
  const commands = React.useMemo<CommandAction[]>(
    () =>
      PROJECT_NAV.map((item) => ({
        id: `project-nav:${item.segment}`,
        label: `Go to ${project.name} · ${item.label}`,
        group: "Project",
        icon: item.icon,
        shortcut: item.shortcut,
        keywords: [item.label, project.key, "project"],
        perform: () => router.push(`${base}/${item.segment}`),
      })),
    [base, project.key, project.name, router],
  );

  useRegisterCommands("project-nav", commands);

  const isActive = (segment: string) => {
    const href = `${base}/${segment}`;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const tabClass = (active: boolean) =>
    cn(
      "flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium transition-colors",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      active
        ? "bg-accent text-accent-foreground"
        : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
    );

  return (
    <div className="sticky top-0 z-20 flex h-11 shrink-0 items-center gap-2 border-b border-border bg-background px-3 md:px-4">
      <Link
        href={`${base}/overview`}
        className="flex shrink-0 items-center gap-2 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ProjectGlyph project={project} />
        <span className="hidden max-w-[160px] truncate sm:inline">{project.name}</span>
        <span className="rounded bg-muted px-1 py-0.5 font-mono text-2xs text-muted-foreground">
          {project.key}
        </span>
      </Link>

      <nav
        className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto no-scrollbar"
        aria-label="Project navigation"
      >
        {PRIMARY_NAV.map((item) => {
          const active = isActive(item.segment);
          return (
            <Link
              key={item.segment}
              href={`${base}/${item.segment}`}
              aria-current={active ? "page" : undefined}
              className={tabClass(active)}
            >
              <item.icon className="size-3.5" aria-hidden />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div
        className="flex shrink-0 items-center gap-0.5 border-l border-border pl-2"
        aria-label="Project actions"
      >
        {TRAILING_NAV.map((item) => {
          const active = isActive(item.segment);
          return (
            <Link
              key={item.segment}
              href={`${base}/${item.segment}`}
              aria-current={active ? "page" : undefined}
              className={tabClass(active)}
            >
              <item.icon className="size-3.5" aria-hidden />
              <span className="hidden md:inline">{item.label}</span>
              <span className="sr-only md:hidden">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export { ProjectNav };
