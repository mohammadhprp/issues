import type { BreadcrumbItem } from "@/components/shell/breadcrumbs";
import type { ID, Project } from "@/types";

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

export interface BreadcrumbTrailInput {
  workspace: { name: string; slug: string };
  pathname: string;
  projects: Pick<Project, "key" | "name">[];
  /** Name of the sprint in the URL, once it has loaded. */
  sprintName?: string;
}

/** Returns the sprint id in a `/…/projects/KEY/sprints/ID` path, if any. */
export function sprintIdFromPath(pathname: string): ID | undefined {
  const rest = pathname.split("/").filter(Boolean).slice(2);
  if (rest[0] !== "projects" || rest[2] !== "sprints") return undefined;
  return rest[3] || undefined;
}

/** Builds the topbar breadcrumb trail for a workspace-scoped path. */
export function buildBreadcrumbTrail({
  workspace,
  pathname,
  projects,
  sprintName,
}: BreadcrumbTrailInput): BreadcrumbItem[] {
  const slug = workspace.slug;
  const items: BreadcrumbItem[] = [{ label: workspace.name, href: `/w/${slug}` }];
  const rest = pathname.split("/").filter(Boolean).slice(2);

  if (rest[0] === "projects" && rest.length >= 2) {
    const key = rest[1] ?? "";
    const project = projects.find((item) => item.key === key);
    const href = `/w/${slug}/projects/${key}`;
    items.push({ label: project?.name ?? key.toUpperCase(), href });
    rest.slice(2).forEach((segment, index, arr) => {
      const previous = index === 0 ? "projects" : arr[index - 1];
      let label = SEGMENT_LABELS[segment] ?? segment;
      if (previous === "sprints") {
        label = sprintName ?? "Sprint";
      } else if (previous === "issues") {
        label = segment;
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
}
