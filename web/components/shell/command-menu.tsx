"use client";

import { Command } from "cmdk";
import { FileText, FolderKanban, Loader2, Search, Users } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import * as React from "react";

import { labelColor } from "@/components/issues/labels";
import {
  useCommandMenu,
  type CommandAction,
} from "@/components/providers/command-menu-provider";
import { useSession } from "@/components/providers/session-provider";
import { TypeIcon } from "@/components/domain/type-icon";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  issueHref,
  projectHref,
  projectKeyFromIssueKey,
  teamHref,
  wikiHref,
} from "@/features/search/lib/links";
import {
  useGlobalSearch,
  useProjectIndex,
} from "@/features/search/hooks/use-global-search";
import type { GlobalSearchIssue } from "@/lib/api/search";
import { cn } from "@/lib/utils";

const GROUP_CLASS =
  "mb-1 text-foreground [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-2xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-muted-foreground";

const ITEM_CLASS = cn(
  "flex cursor-pointer select-none items-center gap-2.5 rounded-md px-2 py-2 text-sm",
  "data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground",
  "[&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground",
);

/**
 * Global command palette (spec §22). Mounted once inside the app providers;
 * actions are contributed by the workspace shell and (later) feature pages via
 * `useRegisterCommands`.
 *
 * Static actions and live `/search` results share one list. cmdk runs with
 * `shouldFilter={false}` (see the `<Command>` comment) so we own filtering.
 */
function CommandMenu() {
  const { open, setOpen, actions, seed } = useCommandMenu();
  const router = useRouter();
  const pathname = usePathname();
  const { workspaces } = useSession();
  const [query, setQuery] = React.useState(seed);
  const [syncKey, setSyncKey] = React.useState({ open, seed });

  // Re-seed the search field each time the menu opens (e.g. "New issue" opens
  // it pre-filtered). cmdk's input is controlled, so we mirror `seed` into local
  // state and drive filtering through `onValueChange`. Adjusting state during
  // render (rather than in an effect) avoids a cascading render.
  if (open !== syncKey.open || seed !== syncKey.seed) {
    setSyncKey({ open, seed });
    if (open) setQuery(seed);
  }

  const trimmedQuery = query.trim();
  const hasQuery = trimmedQuery.length > 0;

  const groups = React.useMemo(() => {
    const map = new Map<string, CommandAction[]>();
    for (const action of actions) {
      const bucket = map.get(action.group);
      if (bucket) bucket.push(action);
      else map.set(action.group, [action]);
    }
    return Array.from(map.entries());
  }, [actions]);

  // cmdk's built-in filter is disabled, so static actions are matched here
  // (case-insensitive substring on label + keywords). All actions show when
  // the query is empty.
  const filteredGroups = React.useMemo(() => {
    if (!hasQuery) return groups;
    const needle = trimmedQuery.toLowerCase();
    return groups
      .map(
        ([group, items]) =>
          [
            group,
            items.filter(
              (action) =>
                action.label.toLowerCase().includes(needle) ||
                (action.keywords ?? []).some((keyword) =>
                  keyword.toLowerCase().includes(needle),
                ),
            ),
          ] as const,
      )
      .filter(([, items]) => items.length > 0);
  }, [groups, hasQuery, trimmedQuery]);

  // Only search while the palette is open.
  const {
    enabled: searchEnabled,
    isSearching,
    results,
  } = useGlobalSearch(open ? query : "");
  const projectIndex = useProjectIndex(open && searchEnabled);

  const workspaceSlugById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const workspace of workspaces) map.set(workspace.id, workspace.slug);
    return map;
  }, [workspaces]);

  // The palette is global, but most navigation happens inside a workspace shell;
  // the current path is a safe fallback when a result carries no slug.
  const currentSlug = React.useMemo(() => {
    const match = pathname?.match(/^\/w\/([^/]+)/);
    return match ? decodeURIComponent(match[1]) : null;
  }, [pathname]);

  const navigate = React.useCallback(
    (href: string) => {
      setOpen(false);
      router.push(href);
    },
    [router, setOpen],
  );

  const slugFor = React.useCallback(
    (workspaceId: string | undefined, explicit?: string): string | null =>
      explicit ??
      (workspaceId ? workspaceSlugById.get(workspaceId) : undefined) ??
      currentSlug ??
      null,
    [workspaceSlugById, currentSlug],
  );

  const resolveIssue = React.useCallback(
    (issue: GlobalSearchIssue): string | null => {
      const entry = projectIndex.get(issue.project_id);
      const slug = slugFor(undefined, issue.workspace_slug ?? entry?.workspaceSlug);
      if (!slug) return null;
      const projectKey =
        issue.project_key ?? entry?.key ?? projectKeyFromIssueKey(issue.key);
      return issueHref(slug, projectKey, issue.key);
    },
    [projectIndex, slugFor],
  );

  const liveCount = searchEnabled
    ? results.issues.length +
      results.projects.length +
      results.teams.length +
      results.wiki.length
    : 0;
  const showEmpty =
    !isSearching && filteredGroups.length === 0 && liveCount === 0;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        showClose={false}
        className="top-[10%] max-w-none translate-y-0 gap-0 overflow-hidden p-0 sm:w-[min(640px,calc(100vw-2rem))]"
      >
        <DialogTitle className="sr-only">Command menu</DialogTitle>
        <DialogDescription className="sr-only">
          Search for issues, projects and actions
        </DialogDescription>
        <Command
          // Live results come pre-ranked from the server and must not be
          // re-filtered by cmdk's fuzzy matcher (which would hide them because
          // their item value does not contain the raw query). Disabling it lets
          // us filter only the static actions ourselves.
          shouldFilter={false}
          className="flex flex-col overflow-hidden"
        >
          <div className="flex items-center gap-2 border-b border-border px-3">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <Command.Input
              autoFocus
              value={query}
              onValueChange={setQuery}
              placeholder="Search or jump to…"
              className="h-11 w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
            <kbd className="hidden rounded border border-border px-1.5 py-0.5 font-mono text-2xs text-muted-foreground sm:inline-block">
              Esc
            </kbd>
          </div>
          <Command.List className="max-h-[min(420px,60vh)] overflow-y-auto p-2">
            {showEmpty ? (
              <Command.Empty className="py-10 text-center text-sm text-muted-foreground">
                No results found.
              </Command.Empty>
            ) : null}

            {isSearching ? (
              <Command.Loading className="flex items-center gap-2 px-2 py-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                Searching…
              </Command.Loading>
            ) : null}

            {filteredGroups.map(([group, items]) => (
              <Command.Group key={group} heading={group} className={GROUP_CLASS}>
                {items.map((action) => {
                  const Icon = action.icon;
                  return (
                    <Command.Item
                      key={action.id}
                      value={`${action.label} ${(action.keywords ?? []).join(" ")}`}
                      onSelect={() => {
                        setOpen(false);
                        action.perform();
                      }}
                      className={ITEM_CLASS}
                    >
                      {Icon ? <Icon /> : <span className="size-4" />}
                      <span className="flex-1 truncate">{action.label}</span>
                      {action.shortcut ? (
                        <kbd className="font-mono text-2xs tracking-wide text-muted-foreground">
                          {action.shortcut}
                        </kbd>
                      ) : null}
                    </Command.Item>
                  );
                })}
              </Command.Group>
            ))}

            {searchEnabled && results.issues.length > 0 ? (
              <Command.Group heading="Issues" className={GROUP_CLASS}>
                {results.issues.map((issue) => {
                  const href = resolveIssue(issue);
                  return (
                    <Command.Item
                      key={`issue:${issue.id}`}
                      value={`issue:${issue.id}`}
                      onSelect={() => href && navigate(href)}
                      className={ITEM_CLASS}
                    >
                      <TypeIcon type={issue.type} withTooltip={false} />
                      <span className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="shrink-0 font-mono text-2xs text-muted-foreground">
                          {issue.key}
                        </span>
                        <span className="truncate">{issue.title}</span>
                      </span>
                      {issue.status ? (
                        <span className="inline-flex shrink-0 items-center gap-1.5 text-2xs text-muted-foreground">
                          <span
                            className="size-1.5 rounded-full"
                            style={{ backgroundColor: labelColor(issue.status.color) }}
                            aria-hidden
                          />
                          {issue.status.name}
                        </span>
                      ) : null}
                    </Command.Item>
                  );
                })}
              </Command.Group>
            ) : null}

            {searchEnabled && results.projects.length > 0 ? (
              <Command.Group heading="Projects" className={GROUP_CLASS}>
                {results.projects.map((project) => {
                  const slug = slugFor(project.workspace_id, project.workspace_slug);
                  return (
                    <Command.Item
                      key={`project:${project.id}`}
                      value={`project:${project.id}`}
                      onSelect={() => slug && navigate(projectHref(slug, project.key))}
                      className={ITEM_CLASS}
                    >
                      <FolderKanban />
                      <span className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="truncate">{project.name}</span>
                        <span className="shrink-0 font-mono text-2xs text-muted-foreground">
                          {project.key}
                        </span>
                      </span>
                    </Command.Item>
                  );
                })}
              </Command.Group>
            ) : null}

            {searchEnabled && results.wiki.length > 0 ? (
              <Command.Group heading="Wiki" className={GROUP_CLASS}>
                {results.wiki.map((page) => {
                  const slug = slugFor(page.workspace_id, page.workspace_slug);
                  return (
                    <Command.Item
                      key={`wiki:${page.id}`}
                      value={`wiki:${page.id}`}
                      onSelect={() => slug && navigate(wikiHref(slug, page.id))}
                      className={ITEM_CLASS}
                    >
                      <FileText />
                      <span className="flex-1 truncate">{page.title}</span>
                    </Command.Item>
                  );
                })}
              </Command.Group>
            ) : null}

            {searchEnabled && results.teams.length > 0 ? (
              <Command.Group heading="Teams" className={GROUP_CLASS}>
                {results.teams.map((team) => {
                  const slug = slugFor(team.workspace_id, team.workspace_slug);
                  return (
                    <Command.Item
                      key={`team:${team.id}`}
                      value={`team:${team.id}`}
                      onSelect={() => slug && navigate(teamHref(slug, team.id))}
                      className={ITEM_CLASS}
                    >
                      <Users />
                      <span className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="truncate">{team.name}</span>
                        {team.key ? (
                          <span className="shrink-0 font-mono text-2xs text-muted-foreground">
                            {team.key}
                          </span>
                        ) : null}
                      </span>
                    </Command.Item>
                  );
                })}
              </Command.Group>
            ) : null}
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

export { CommandMenu };
