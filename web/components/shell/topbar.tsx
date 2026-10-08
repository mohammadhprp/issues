"use client";

import { Menu, Search } from "lucide-react";
import { usePathname } from "next/navigation";
import * as React from "react";

import { useCommandMenu } from "@/components/providers/command-menu-provider";
import { useSidebar } from "@/components/providers/sidebar-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { buildBreadcrumbTrail, sprintIdFromPath } from "@/components/shell/breadcrumb-trail";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { NotificationsMenu } from "@/components/shell/notifications-menu";
import { QuickCreateMenu } from "@/components/shell/quick-create-menu";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { UserMenu } from "@/components/shell/user-menu";
import { Button } from "@/components/ui/button";
import { useSprint } from "@/features/sprints/hooks";

/** Top chrome: mobile nav toggle, breadcrumbs and global actions. */
function Topbar() {
  const { workspace, projects } = useWorkspace();
  const { setMobileOpen } = useSidebar();
  const { openMenu } = useCommandMenu();
  const pathname = usePathname();

  const sprintId = React.useMemo(() => sprintIdFromPath(pathname), [pathname]);
  const sprintQuery = useSprint(sprintId);
  const sprintName = sprintQuery.data?.name;

  const breadcrumbs = React.useMemo(
    () =>
      buildBreadcrumbTrail({
        workspace,
        pathname,
        projects,
        sprintName,
      }),
    [workspace, projects, pathname, sprintName],
  );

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
        <Button
          variant="ghost"
          size="icon"
          aria-label="Search"
          className="md:hidden"
          onClick={() => openMenu()}
        >
          <Search />
        </Button>
        <QuickCreateMenu />
        <ThemeToggle />
        <NotificationsMenu />
        <UserMenu />
      </div>
    </header>
  );
}

export { Topbar };
