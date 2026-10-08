# UI Route Map

Next.js App Router. Workspace-scoped routes use the workspace **slug**.

```
/login
/register
/forgot-password
/reset-password

/w/[workspaceSlug]
/w/[workspaceSlug]/my-work
/w/[workspaceSlug]/inbox
/w/[workspaceSlug]/teams
/w/[workspaceSlug]/projects
/w/[workspaceSlug]/reports
/w/[workspaceSlug]/wiki
/w/[workspaceSlug]/settings

/w/[workspaceSlug]/projects/[projectKey]
/w/[workspaceSlug]/projects/[projectKey]/overview
/w/[workspaceSlug]/projects/[projectKey]/backlog
/w/[workspaceSlug]/projects/[projectKey]/board
/w/[workspaceSlug]/projects/[projectKey]/sprints
/w/[workspaceSlug]/projects/[projectKey]/sprints/[sprintId]
/w/[workspaceSlug]/projects/[projectKey]/issues
/w/[workspaceSlug]/projects/[projectKey]/issues/[issueKey]
/w/[workspaceSlug]/projects/[projectKey]/epics
/w/[workspaceSlug]/projects/[projectKey]/wiki
/w/[workspaceSlug]/projects/[projectKey]/reports
/w/[workspaceSlug]/projects/[projectKey]/settings
```

Issue detail opens as a **right-side drawer** over the current list/board, and the URL
deep-links to `/…/issues/ENG-123` so it is shareable and reloadable.

## Design tokens (semantic — never hardcode colors in components)

CSS variables defined in `web/app/globals.css`, consumed via Tailwind theme:

```
--background --foreground --card --card-foreground --muted --muted-foreground
--border --input --ring --primary --primary-foreground --secondary
--accent --accent-foreground --destructive --success --warning
--status-backlog --status-todo --status-in_progress --status-review
--status-done --status-canceled
--priority-urgent --priority-high --priority-medium --priority-low
```

## Keyboard shortcuts (must not conflict with text editing)

| Key | Action |
| --- | --- |
| `Cmd/Ctrl + K` | Command menu |
| `C` | Global quick create issue |
| `N` | New issue in current project |
| `G then B` | Go to board |
| `G then L` | Go to backlog |
| `G then S` | Go to sprints |
| `G then I` | Go to issues |
| `/` | Wiki editor command menu (editor-scoped) |

## Reusable primitives (`web/components/ui`)

Avatar, Badge, StatusBadge, PriorityBadge, IssueKey, AssigneePicker, LabelPicker,
CommandMenu, DatePicker, DataTable, Drawer, ConfirmDialog, EmptyState, Skeleton,
Button, Input, Select, Textarea, Tooltip, DropdownMenu, Popover, Tabs, Dialog.
