import {
  BarChart3,
  BookOpen,
  CircleUserRound,
  FolderKanban,
  Home,
  Inbox,
  Layers,
  LayoutDashboard,
  ListTodo,
  Settings,
  SquareKanban,
  Timer,
  Users,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  segment: string;
  icon: LucideIcon;
  /** Display-only shortcut hint. */
  shortcut?: string;
  /** Whether the item should render as an exact match when active. */
  exact?: boolean;
}

/** Workspace-level navigation (spec §5). */
export const WORKSPACE_NAV: NavItem[] = [
  { label: "Home", segment: "", icon: Home, exact: true },
  { label: "My Work", segment: "my-work", icon: CircleUserRound },
  { label: "Inbox", segment: "inbox", icon: Inbox },
  { label: "Teams", segment: "teams", icon: Users },
  { label: "Projects", segment: "projects", icon: FolderKanban },
  { label: "Reports", segment: "reports", icon: BarChart3 },
  { label: "Wiki", segment: "wiki", icon: BookOpen },
];

/** Project-local navigation (spec §5). */
export const PROJECT_NAV: NavItem[] = [
  { label: "Overview", segment: "overview", icon: LayoutDashboard },
  { label: "Backlog", segment: "backlog", icon: ListTodo, shortcut: "G L" },
  { label: "Board", segment: "board", icon: SquareKanban, shortcut: "G B" },
  { label: "Sprints", segment: "sprints", icon: Timer, shortcut: "G S" },
  { label: "Issues", segment: "issues", icon: Layers, shortcut: "G I" },
  { label: "Epics", segment: "epics", icon: Layers },
  { label: "Wiki", segment: "wiki", icon: BookOpen },
  { label: "Reports", segment: "reports", icon: BarChart3 },
  { label: "Settings", segment: "settings", icon: Settings },
];

export type ProjectShortcutTarget = "board" | "backlog" | "sprints" | "issues";

export const PROJECT_SHORTCUT_SEGMENTS: Record<ProjectShortcutTarget, string> = {
  board: "board",
  backlog: "backlog",
  sprints: "sprints",
  issues: "issues",
};
