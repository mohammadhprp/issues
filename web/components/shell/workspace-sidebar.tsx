"use client";

import { useQuery } from "@tanstack/react-query";
import {
  FolderKanban,
  HelpCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as React from "react";

import { useCommandMenu } from "@/components/providers/command-menu-provider";
import { useSidebar } from "@/components/providers/sidebar-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { HelpDialog } from "@/components/shell/help-dialog";
import { NavGroup } from "@/components/shell/nav-group";
import { NavItemLink, navIconClass, navRowClass } from "@/components/shell/nav-item";
import { WorkspaceSwitcher } from "@/components/shell/workspace-switcher";
import { TeamGlyph } from "@/components/teams/team-glyph";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { IconButton } from "@/components/ui/icon-button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useTeams } from "@/features/teams/hooks";
import { listNotifications } from "@/lib/api/notifications";
import { WORKSPACE_NAV, type NavItem } from "@/lib/navigation";
import { queryKeys } from "@/lib/query/keys";
import { avatarColor, cn } from "@/lib/utils";
import type { ID, Project } from "@/types";

/** How many unread notifications we count for the Inbox badge (then "99+"). */
const UNREAD_LIMIT = 50;
/** How many project rows the expanded sidebar lists before "All projects". */
const SIDEBAR_PROJECT_LIMIT = 8;
/** How many project glyphs the collapsed rail surfaces before "+N more". */
const RAIL_PROJECT_LIMIT = 4;

function ProjectGlyph({ project, className }: { project: Project; className?: string }) {
  return (
    <span
      className={cn(
        "flex size-5 shrink-0 items-center justify-center rounded text-[9px] font-semibold text-white",
        className,
      )}
      style={{ backgroundColor: avatarColor(project.id) }}
    >
      {project.key.slice(0, 3).toUpperCase()}
    </span>
  );
}

function pickNav(segments: readonly string[]): NavItem[] {
  return segments.flatMap((segment) => {
    const item = WORKSPACE_NAV.find((entry) => entry.segment === segment);
    return item ? [item] : [];
  });
}

function itemHref(item: NavItem, slug: string): string {
  return item.segment ? `/w/${slug}/${item.segment}` : `/w/${slug}`;
}

function isItemActive(item: NavItem, pathname: string, slug: string): boolean {
  const href = itemHref(item, slug);
  if (item.exact) return pathname === href;
  // The workspace "Projects" row stays active only on the list itself; an open
  // project is highlighted by its own row in the Projects section.
  if (item.segment === "projects") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

const PRIMARY_NAV = pickNav(["", "my-work", "inbox"]);
const WORKSPACE_GROUPS: NavItem[] = pickNav(["projects", "reports", "wiki"]);
const TEAMS_NAV = WORKSPACE_NAV.find((item) => item.segment === "teams");

function UnreadBadge({ count }: { count: number }) {
  return (
    <span
      aria-hidden
      className="rounded-full bg-primary/12 px-1.5 py-0.5 text-2xs font-semibold tabular-nums text-primary"
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** Unread notification count for the Inbox badge (best-effort, page-capped). */
function useUnreadNotifications(): number {
  const query = useQuery({
    queryKey: queryKeys.notifications.list({ unread: true, limit: UNREAD_LIMIT }),
    queryFn: ({ signal }) =>
      listNotifications({ unread: true, limit: UNREAD_LIMIT }, signal),
    staleTime: 60_000,
    retry: false,
  });
  return query.data?.data.length ?? 0;
}

/** Icon-only rail link used for project glyphs in collapsed mode. */
function RailLink({
  href,
  label,
  active,
  onNavigate,
  children,
}: {
  href: string;
  label: string;
  active?: boolean;
  onNavigate?: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          href={href}
          onClick={onNavigate}
          aria-label={label}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex size-8 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
            active
              ? "bg-sidebar-accent text-sidebar-accent-foreground"
              : "hover:bg-sidebar-accent/60",
          )}
        >
          {children}
        </Link>
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

function Divider() {
  return <div className="my-2 h-px bg-sidebar-border" aria-hidden />;
}

function TeamRow({
  team,
  slug,
  active,
  onNavigate,
}: {
  team: { id: ID; name: string; key: string | null; member_count: number };
  slug: string;
  active: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href={`/w/${slug}/teams/${team.id}`}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={navRowClass(active)}
    >
      <TeamGlyph
        seed={team.id}
        label={team.key ?? team.name}
        className="size-5 rounded text-[10px]"
      />
      <span className="min-w-0 flex-1 truncate">{team.name}</span>
      {team.member_count > 0 ? (
        <span
          aria-hidden
          className="shrink-0 tabular-nums text-2xs text-muted-foreground"
        >
          {team.member_count}
        </span>
      ) : null}
    </Link>
  );
}

/** Expanded (label) navigation body: grouped, collapsible sections. */
function ExpandedNav({
  slug,
  pathname,
  onNavigate,
}: {
  slug: string;
  pathname: string;
  onNavigate?: () => void;
}) {
  const { workspace, projects } = useWorkspace();
  const { isGroupOpen, toggleGroup } = useSidebar();
  const unreadCount = useUnreadNotifications();
  const { data: teams } = useTeams(workspace.id);

  const renderPrimary = (item: NavItem) => (
    <NavItemLink
      key={item.label}
      href={itemHref(item, slug)}
      label={item.label}
      icon={item.icon}
      active={isItemActive(item, pathname, slug)}
      badge={
        item.segment === "inbox" && unreadCount > 0 ? (
          <UnreadBadge count={unreadCount} />
        ) : undefined
      }
      onNavigate={onNavigate}
    />
  );

  const renderWorkspaceItem = (item: NavItem) => (
    <NavItemLink
      key={item.label}
      href={itemHref(item, slug)}
      label={item.label}
      icon={item.icon}
      active={isItemActive(item, pathname, slug)}
      onNavigate={onNavigate}
    />
  );

  const list = teams ?? [];

  return (
    <>
      <div className="space-y-0.5">{PRIMARY_NAV.map(renderPrimary)}</div>

      <NavGroup
        id="workspace"
        label="Workspace"
        open={isGroupOpen("workspace")}
        onToggle={() => toggleGroup("workspace")}
      >
        {WORKSPACE_GROUPS.map(renderWorkspaceItem)}
      </NavGroup>

      <NavGroup
        id="teams"
        label="Your teams"
        count={list.length > 0 ? list.length : undefined}
        open={isGroupOpen("teams")}
        onToggle={() => toggleGroup("teams")}
      >
        {list.map((team) => (
          <TeamRow
            key={team.id}
            team={team}
            slug={slug}
            active={pathname.startsWith(`/w/${slug}/teams/${team.id}`)}
            onNavigate={onNavigate}
          />
        ))}
        {TEAMS_NAV ? (
          <NavItemLink
            href={itemHref(TEAMS_NAV, slug)}
            label={TEAMS_NAV.label}
            icon={TEAMS_NAV.icon}
            active={pathname === `/w/${slug}/teams`}
            onNavigate={onNavigate}
          />
        ) : null}
      </NavGroup>

      {projects.length > 0 ? (
        <NavGroup
          id="projects"
          label="Projects"
          count={projects.length}
          open={isGroupOpen("projects")}
          onToggle={() => toggleGroup("projects")}
        >
          {projects.slice(0, SIDEBAR_PROJECT_LIMIT).map((project) => {
            const href = `/w/${slug}/projects/${project.key}`;
            const active =
              pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={project.id}
                href={href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={navRowClass(active)}
              >
                <ProjectGlyph project={project} />
                <span className="min-w-0 flex-1 truncate">{project.name}</span>
                {project.issue_count > 0 ? (
                  <span
                    aria-hidden
                    className="shrink-0 tabular-nums text-2xs text-muted-foreground"
                  >
                    {project.issue_count}
                  </span>
                ) : null}
              </Link>
            );
          })}
          <NavItemLink
            href={`/w/${slug}/projects`}
            label={
              projects.length > SIDEBAR_PROJECT_LIMIT
                ? `${projects.length - SIDEBAR_PROJECT_LIMIT} more projects`
                : "All projects"
            }
            icon={FolderKanban}
            active={false}
            onNavigate={onNavigate}
          />
        </NavGroup>
      ) : (
        <NavGroup
          id="projects"
          label="Projects"
          open={isGroupOpen("projects")}
          onToggle={() => toggleGroup("projects")}
        >
          <NavItemLink
            href={`/w/${slug}/projects`}
            label="All projects"
            icon={FolderKanban}
            active={pathname === `/w/${slug}/projects`}
            onNavigate={onNavigate}
          />
        </NavGroup>
      )}
    </>
  );
}

/** Collapsed (icon rail) navigation body: no labels, everything tooltipped. */
function CollapsedNav({
  slug,
  pathname,
  onNavigate,
}: {
  slug: string;
  pathname: string;
  onNavigate?: () => void;
}) {
  const { projects } = useWorkspace();
  const unreadCount = useUnreadNotifications();

  const renderIcon = (item: NavItem) => (
    <NavItemLink
      key={item.label}
      href={itemHref(item, slug)}
      label={item.label}
      icon={item.icon}
      active={isItemActive(item, pathname, slug)}
      collapsed
      badge={
        item.segment === "inbox" && unreadCount > 0 ? (
          <UnreadBadge count={unreadCount} />
        ) : undefined
      }
      onNavigate={onNavigate}
    />
  );

  return (
    <>
      <div className="space-y-0.5">{PRIMARY_NAV.map(renderIcon)}</div>
      <Divider />
      <div className="space-y-0.5">
        {WORKSPACE_GROUPS.map(renderIcon)}
        {TEAMS_NAV ? renderIcon(TEAMS_NAV) : null}
      </div>
      {projects.length > 0 ? (
        <>
          <Divider />
          <div className="flex flex-col items-center gap-0.5">
            {projects.slice(0, RAIL_PROJECT_LIMIT).map((project) => {
              const href = `/w/${slug}/projects/${project.key}`;
              return (
                <RailLink
                  key={project.id}
                  href={href}
                  label={project.name}
                  active={pathname === href || pathname.startsWith(`${href}/`)}
                  onNavigate={onNavigate}
                >
                  <ProjectGlyph project={project} />
                </RailLink>
              );
            })}
            {projects.length > RAIL_PROJECT_LIMIT ? (
              <RailLink
                href={`/w/${slug}/projects`}
                label={`${projects.length - RAIL_PROJECT_LIMIT} more projects`}
                onNavigate={onNavigate}
              >
                <span className="text-2xs font-semibold tabular-nums text-muted-foreground">
                  +{projects.length - RAIL_PROJECT_LIMIT}
                </span>
              </RailLink>
            ) : null}
          </div>
        </>
      ) : null}
    </>
  );
}

function IconRow({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={navRowClass(false, "w-full text-left")}
    >
      <span className="group-hover:text-foreground flex size-4 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-4">
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </button>
  );
}

function WhatsNewCard({
  onOpen,
  onDismiss,
}: {
  onOpen: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="relative mb-1 rounded-lg border border-sidebar-border bg-sidebar-accent/40">
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-start gap-2 rounded-lg p-2 pr-7 text-left transition-colors hover:bg-sidebar-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold text-foreground">
            What&apos;s new
          </span>
          <span className="mt-0.5 block text-2xs leading-snug text-muted-foreground">
            Open help &amp; keyboard shortcuts
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss What's new"
        className="absolute right-1 top-1 flex size-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="size-3" />
      </button>
    </div>
  );
}

function SidebarContent({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const { workspace } = useWorkspace();
  const { openMenu } = useCommandMenu();
  const {
    toggleCollapsed,
    whatsNewDismissed,
    dismissWhatsNew,
  } = useSidebar();
  const pathname = usePathname();
  const [helpOpen, setHelpOpen] = React.useState(false);

  const slug = workspace.slug;
  const settingsHref = `/w/${slug}/settings`;
  const settingsActive = pathname.startsWith(settingsHref);

  return (
    <div className="flex h-full flex-col bg-sidebar">
      <WorkspaceSwitcher workspace={workspace} collapsed={collapsed} />

      <div className={cn("flex gap-1 px-2 pt-1.5", collapsed && "flex-col items-center")}>
        {collapsed ? (
          <IconButton
            label="Search"
            icon={<Search />}
            variant="ghost"
            onClick={() => openMenu()}
          />
        ) : (
          <button
            type="button"
            onClick={() => openMenu()}
            className="flex h-7 flex-1 items-center gap-2 rounded-md border border-sidebar-border bg-background/60 px-2 text-[13px] text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <Search className="size-3.5" />
            <span className="flex-1 text-left">Search</span>
            <kbd className="font-mono text-2xs">⌘K</kbd>
          </button>
        )}
        <IconButton
          label="New issue"
          icon={<Plus />}
          variant="ghost"
          onClick={() => openMenu("issue")}
        />
      </div>

      <nav aria-label="Workspace" className="mt-1.5 flex-1 overflow-y-auto px-2 pb-2">
        {collapsed ? (
          <CollapsedNav slug={slug} pathname={pathname} onNavigate={onNavigate} />
        ) : (
          <ExpandedNav slug={slug} pathname={pathname} onNavigate={onNavigate} />
        )}
      </nav>

      <div
        className={cn(
          "space-y-0.5 border-t border-sidebar-border p-2",
          collapsed && "flex flex-col items-center",
        )}
      >
        {!collapsed && !whatsNewDismissed ? (
          <WhatsNewCard
            onOpen={() => setHelpOpen(true)}
            onDismiss={dismissWhatsNew}
          />
        ) : null}

        {collapsed ? (
          <RailLink
            href={settingsHref}
            label="Settings"
            active={settingsActive}
            onNavigate={onNavigate}
          >
            <Settings className={navIconClass(settingsActive)} />
          </RailLink>
        ) : (
          <NavItemLink
            href={settingsHref}
            label="Settings"
            icon={Settings}
            active={settingsActive}
            onNavigate={onNavigate}
          />
        )}

        {collapsed ? (
          <IconButton
            label="Help & shortcuts"
            icon={<HelpCircle />}
            variant="ghost"
            className="w-full"
            onClick={() => setHelpOpen(true)}
          />
        ) : (
          <IconRow
            icon={<HelpCircle />}
            label="Help"
            onClick={() => setHelpOpen(true)}
          />
        )}

        {collapsed ? (
          <IconButton
            label="Expand sidebar"
            icon={<PanelLeftOpen />}
            variant="ghost"
            className="w-full"
            onClick={toggleCollapsed}
          />
        ) : (
          <IconRow
            icon={<PanelLeftClose />}
            label="Collapse"
            onClick={toggleCollapsed}
          />
        )}
      </div>

      <HelpDialog open={helpOpen} onOpenChange={setHelpOpen} />
    </div>
  );
}

/** Workspace sidebar: fixed rail on desktop, slide-over on small screens. */
function WorkspaceSidebar() {
  const { collapsed, mobileOpen, setMobileOpen } = useSidebar();

  return (
    <>
      <aside
        aria-label="Workspace sidebar"
        className={cn(
          "hidden shrink-0 border-r border-sidebar-border transition-[width] duration-200 md:flex md:flex-col",
          collapsed ? "w-[52px]" : "w-60",
        )}
      >
        <SidebarContent collapsed={collapsed} />
      </aside>

      <Drawer open={mobileOpen} onOpenChange={setMobileOpen}>
        <DrawerContent side="left" width="nav" showClose={false} className="p-0">
          <DrawerTitle className="sr-only">Navigation</DrawerTitle>
          <SidebarContent collapsed={false} onNavigate={() => setMobileOpen(false)} />
        </DrawerContent>
      </Drawer>
    </>
  );
}

export { WorkspaceSidebar, ProjectGlyph };
