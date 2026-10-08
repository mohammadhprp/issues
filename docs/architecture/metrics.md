# Metrics Definitions

These are the **canonical** definitions used by reports and analytics. They must
stay in sync with the code comments in `backend/internal/report`. All metrics
key off the issue **status category**, never the human-readable status name.

Status categories: `backlog | todo | in_progress | review | done | canceled`.

---

## Velocity

> **Velocity = sum of completed story points per completed sprint.**

- A sprint contributes to velocity only when its status is `completed`.
- Points counted are the story points of issues that were **completed** in that
  sprint (issue status category `done` and `completed_at` within the sprint).
- **Canceled issues are excluded** (status category `canceled`).
- Issues with no story points contribute `0`.
- Velocity is reported as a series, one value per completed sprint, oldest →
  newest, so a trend can be charted.

Formula (per sprint):

```text
velocity(sprint) = Σ story_points(issue)  for issue in sprint
                   where issue.completed == true
                   and   issue.category != "canceled"
```

## Sprint completion

> **Sprint completion = completed_points / committed_points × 100.**

- `committed_points` = sum of story points committed at sprint start
  (`sprint_issues.committed_points`).
- `completed_points` = sum of story points of issues completed by the end of the
  sprint (canceled excluded).
- **When `committed_points == 0`, the result is `0`** (never `NaN` or `Infinity`).
- Rendered as a percentage with no decimal places.

## Cycle time

> **Cycle time = time from first transition into `in_progress` until first
> transition into `done`.**

- Both endpoints come from the activity timeline (`activity_events`), using the
  **first** transition into each category.
- If an issue never reaches `in_progress`, or never reaches `done`, cycle time is
  **`null`** (excluded from averages).
- Reported in hours (average across the filtered issue set). Rounded to one
  decimal.

```text
cycle_time(issue) = first_done_at - first_in_progress_at
```

## Lead time

> **Lead time = `issues.created_at` → `issues.completed_at`.**

- Uses the issue's creation timestamp and the timestamp set when it first moves
  into a terminal (`done`) status.
- If the issue is not completed, lead time is **`null`**.
- Reported in hours (average across the filtered issue set). Rounded to one
  decimal.

```text
lead_time(issue) = issue.completed_at - issue.created_at
```

## Carry over

> **Carry over = an issue was assigned to a sprint but was not terminal when that
> sprint completed.**

- Terminal means status category `done` (or `canceled`, which is also excluded
  from "completed work" but is not carried over as unfinished work in the same
  way — see below).
- Counted per sprint at the moment the sprint is completed.
- Reported as a count and as a list of the carried-over issues.

```text
carry_over(sprint) = { issue in sprint
                       | issue.category NOT IN ("done")
                       | at sprint.completed_at }
```

## Supporting definitions

| Metric | Definition |
| --- | --- |
| **Committed points** | Σ `sprint_issues.committed_points` for the sprint. |
| **Completed points** | Σ story points of issues completed in the sprint. |
| **Scope added** | Σ points of issues added to the sprint **after** `started_at`. |
| **Scope removed** | Σ points of issues removed from / canceled in the sprint after `started_at`. |
| **Overdue issues** | Open issues whose `due_date < now`. |
| **Epic progress** | `completed_children / total_children × 100` for issues with `epic_id` set. |

## Data sources

- Live counts and distributions are computed with SQL over `issues`,
  `sprint_issues` and `project_statuses`.
- Historical sprint charts (burndown) use daily snapshots in
  `sprint_metric_snapshots`, written by the worker (one per active sprint per
  day), rather than current state — because historical charts need historical
  values.
- Cycle time and lead time read transitions from `activity_events`.

## Reporting guardrails

Reports are for planning and project visibility, **not** employee surveillance.
Team reports show assigned/completed work and open vs done — they must not be
presented as a simplistic "developer performance score".
