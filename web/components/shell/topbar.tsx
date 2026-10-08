"use client";

import { Menu, Search } from "lucide-react";
import { usePathname } from "next/navigation";
import * as React from "react";

import { useCommandMenu } from "@/components/providers/command-menu-provider";
import { useSidebar } from "@/components/providers/sidebar-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { Breadcrumbs, type BreadcrumbItem } from "@/components/shell/breadcrumbs";
import { NotificationsMenu } from "@/components/shell/notifications-menu";
import { QuickCreateMenu } from "@/components/shell/quick-create-menu";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { UserMenu } from "@/components/shell/user-menu";
import { Button } from "@/components/ui/button";

const SEGMENT_LABELS: Record<string, string> = {
  "my-work": "My Work",
  inbox: "Inbox",
  teams: "Teams",
  projects: "Projects",
  reports: "Reports",
  wiki: "Wiki",
  settings: "Settings",
  overview: "Overview",
  backlog: "Backlog",
  board: "Board",
  sprints: "Sprints",
  issues: "Issues",
  epics: "Epics",
};

/** Top chrome: mobile nav toggle, breadcrumbs and global actions. */
function Topbar() {
  const { workspace, projects } = useWorkspace();
  const { setMobileOpen } = useSidebar();
  const { openMenu } = useCommandMenu();
  const pathname = usePathname();

  const breadcrumbs = React.useMemo<BreadcrumbItem[]>(() => {
    const slug = workspace.slug;
    const items: BreadcrumbItem[] = [
      { label: workspace.name, href: `/w/${slug}` },
    ];
    const rest = pathname.split("/").filter(Boolean).slice(2);

    if (rest[0] === "projects" && rest.length >= 2) {
      const key = rest[1] ?? "";
      const project = projects.find((item) => item.key === key);
      const href = `/w/${slug}/projects/${key}`;
      items.push({ label: project?.name ?? key.toUpperCase(), href });
      rest.slice(2).forEach((segment, index, arr) => {
        const previous = index === 0 ? "projects" : arr[index - 1];
        let label = SEGMENT_LABELS[segment] ?? segment;
        if (previous === "sprints" || previous === "issues") {
          label = previous === "sprints" ? "Sprint" : segment;
        }
        items.push({ label, href: `${href}/${arr.slice(0, index + 1).join("/")}` });
      });
      return items;
    }

    rest.forEach((segment, index) => {
      items.push({
        label: SEGMENT_LABELS[segment] ?? segment,
        href: `/w/${slug}/${rest.slice(0, index + 1).join("/")}`,
      });
    });
    return items;
  }, [workspace.name, workspace.slug, projects, pathname]);

  return (
    <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center gap-3 border-b border-border bg-background/95 px-3 backdrop-blur md:px-4">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Open navigation"
        className="md:hidden"
        onClick={() => setMobileOpen(true)}
      >
        <Menu />
      </Button>

      <Breadcrumbs items={breadcrumbs} className="flex-1" />

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() => openMenu()}
          className="hidden h-8 items-center gap-2 rounded-md border border-border bg-background px-2.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground lg:flex"
        >
          <Search className="size-3.5" />
          <span>Search</span>
          <kbd className="ml-2 font-mono text-2xs">⌘K</kbd>
        </button>
        <QuickCreateMenu />
        <ThemeToggle />
        <NotificationsMenu />
        <UserMenu />
      </div>
    </header>
  );
}

export { Topbar };
