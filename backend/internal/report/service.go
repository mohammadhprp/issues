package report

import (
	"context"
	"strconv"
	"strings"
	"time"

	"github.com/mohammadhprp/issues/internal/platform/apperr"
)

// Service assembles report responses from repository aggregates.
type Service struct {
	repo *Repository
}

// NewService builds the report service.
func NewService(repo *Repository) *Service { return &Service{repo: repo} }

// DateRange is an optional inclusive range filter.
type DateRange struct {
	From *time.Time
	To   *time.Time
}

// Overview is the project report payload.
type Overview struct {
	OpenIssues           int64          `json:"open_issues"`
	CompletedIssues      int64          `json:"completed_issues"`
	OverdueIssues        int64          `json:"overdue_issues"`
	ActiveSprint         *SprintRef     `json:"active_sprint"`
	StoryPointsCompleted float64        `json:"story_points_completed"`
	AvgCycleTimeHours    *float64       `json:"avg_cycle_time_hours"`
	ByStatus             []CountItem    `json:"by_status"`
	ByPriority           []CountItem    `json:"by_priority"`
	ByType               []CountItem    `json:"by_type"`
	ByAssignee           []CountItem    `json:"by_assignee"`
	Epics                []EpicProgress `json:"epics"`
}

// EpicProgress is a single epic's rollup.
type EpicProgress struct {
	ID       string  `json:"id"`
	Key      string  `json:"key"`
	Title    string  `json:"title"`
	Progress float64 `json:"progress"`
	Open     int64   `json:"open"`
	Closed   int64   `json:"closed"`
}

// SprintReport is the sprint report payload.
type SprintReport struct {
	Sprint            SprintRef       `json:"sprint"`
	CommittedPoints   float64         `json:"committed_points"`
	CompletedPoints   float64         `json:"completed_points"`
	CarriedOver       float64         `json:"carried_over"`
	ScopeAdded        int64           `json:"scope_added"`
	ScopeRemoved      int64           `json:"scope_removed"`
	IssuesCompleted   int64           `json:"issues_completed"`
	IssuesCarriedOver int64           `json:"issues_carried_over"`
	Burndown          []BurndownPoint `json:"burndown"`
	ByAssignee        []CountItem     `json:"by_assignee"`
	ByStatus          []CountItem     `json:"by_status"`
}

// BurndownPoint is one day of a sprint burndown chart.
type BurndownPoint struct {
	Date      string  `json:"date"`
	Remaining float64 `json:"remaining"`
	Completed float64 `json:"completed"`
	Ideal     float64 `json:"ideal"`
}

// TeamMember is one member's workload in the team report.
type TeamMember struct {
	UserID               string   `json:"user_id"`
	Name                 string   `json:"name"`
	AvatarURL            *string  `json:"avatar_url"`
	Assigned             int64    `json:"assigned"`
	Completed            int64    `json:"completed"`
	Open                 int64    `json:"open"`
	Overdue              int64    `json:"overdue"`
	StoryPointsCompleted float64  `json:"story_points_completed"`
	AvgCycleTimeHours    *float64 `json:"avg_cycle_time_hours"`
}

// TeamReport is the team report payload.
type TeamReport struct {
	Members []TeamMember `json:"members"`
}

// EpicReport is an epic rollup with points.
type EpicReport struct {
	ID                   string  `json:"id"`
	Key                  string  `json:"key"`
	Title                string  `json:"title"`
	Open                 int64   `json:"open"`
	Closed               int64   `json:"closed"`
	Total                int64   `json:"total"`
	Progress             float64 `json:"progress"`
	StoryPoints          float64 `json:"story_points"`
	StoryPointsCompleted float64 `json:"story_points_completed"`
}

// EpicsReport is the epics report payload.
type EpicsReport struct {
	Epics []EpicReport `json:"epics"`
}

// WorkspaceOverview is the cross-project workspace report payload.
type WorkspaceOverview struct {
	OpenIssues           int64         `json:"open_issues"`
	CompletedIssues      int64         `json:"completed_issues"`
	OverdueIssues        int64         `json:"overdue_issues"`
	ActiveSprints        int64         `json:"active_sprints"`
	StoryPointsCompleted float64       `json:"story_points_completed"`
	Projects             []ProjectStat `json:"projects"`
}

// orEmpty returns a non-nil slice so JSON encodes empty lists as [] not null.
func orEmpty[T any](in []T) []T {
	if in == nil {
		return []T{}
	}
	return in
}

// Overview builds the project overview report.
func (s *Service) Overview(ctx context.Context, projectID string, rng DateRange) (*Overview, error) {
	counts, err := s.repo.OverviewCounts(ctx, projectID, rng.From, rng.To)
	if err != nil {
		return nil, err
	}
	active, err := s.repo.ActiveSprint(ctx, projectID)
	if err != nil {
		return nil, err
	}
	cycle, err := s.repo.AvgCycleTime(ctx, projectID, rng.From, rng.To)
	if err != nil {
		return nil, err
	}
	byStatus, err := s.repo.DistributionByStatus(ctx, projectID)
	if err != nil {
		return nil, err
	}
	byPriority, err := s.repo.DistributionByPriority(ctx, projectID)
	if err != nil {
		return nil, err
	}
	byType, err := s.repo.DistributionByType(ctx, projectID)
	if err != nil {
		return nil, err
	}
	byAssignee, err := s.repo.DistributionByAssignee(ctx, projectID)
	if err != nil {
		return nil, err
	}
	epics, err := s.repo.Epics(ctx, projectID)
	if err != nil {
		return nil, err
	}
	return &Overview{
		OpenIssues: counts.OpenIssues, CompletedIssues: counts.CompletedIssues,
		OverdueIssues: counts.OverdueIssues, ActiveSprint: active,
		StoryPointsCompleted: counts.StoryPointsCompleted, AvgCycleTimeHours: cycle,
		ByStatus: orEmpty(byStatus), ByPriority: orEmpty(byPriority), ByType: orEmpty(byType), ByAssignee: orEmpty(byAssignee),
		Epics: orEmpty(epicProgress(epics)),
	}, nil
}

// SprintReport builds the per-sprint report.
func (s *Service) SprintReport(ctx context.Context, projectID, sprintID string) (*SprintReport, error) {
	header, err := s.repo.SprintHeader(ctx, projectID, sprintID)
	if err != nil {
		return nil, err
	}
	committed, err := s.repo.SprintCommittedPoints(ctx, sprintID)
	if err != nil {
		return nil, err
	}
	completed, err := s.repo.SprintCompletedPoints(ctx, sprintID)
	if err != nil {
		return nil, err
	}
	carriedPoints, carriedCount, err := s.repo.SprintCarriedOver(ctx, sprintID)
	if err != nil {
		return nil, err
	}
	scopeAdded, err := s.repo.SprintScopeAdded(ctx, sprintID)
	if err != nil {
		return nil, err
	}
	scopeRemoved, err := s.repo.SprintScopeRemoved(ctx, sprintID)
	if err != nil {
		return nil, err
	}
	issuesCompleted, err := s.repo.SprintIssuesCompleted(ctx, sprintID)
	if err != nil {
		return nil, err
	}
	byStatus, err := s.repo.SprintByStatus(ctx, sprintID)
	if err != nil {
		return nil, err
	}
	byAssignee, err := s.repo.SprintByAssignee(ctx, sprintID)
	if err != nil {
		return nil, err
	}
	snaps, err := s.repo.SprintSnapshots(ctx, sprintID)
	if err != nil {
		return nil, err
	}
	points := make([]Snapshot, 0, len(snaps))
	for _, sn := range snaps {
		points = append(points, Snapshot{
			Date: sn.SnapshotDate, Total: sn.TotalPoints,
			Completed: sn.CompletedPoints, Remaining: sn.RemainingPoints,
		})
	}
	burndown := BuildBurndown(committed, completed, header.StartDate, header.EndDate, points, time.Now().UTC())
	return &SprintReport{
		Sprint: *header, CommittedPoints: committed, CompletedPoints: completed,
		CarriedOver: carriedPoints, ScopeAdded: scopeAdded, ScopeRemoved: scopeRemoved,
		IssuesCompleted: issuesCompleted, IssuesCarriedOver: carriedCount,
		Burndown: burndown, ByAssignee: orEmpty(byAssignee), ByStatus: orEmpty(byStatus),
	}, nil
}

// Team builds the team report, requiring project manager privileges upstream.
func (s *Service) Team(ctx context.Context, projectID string, rng DateRange) (*TeamReport, error) {
	members, err := s.repo.TeamMembers(ctx, projectID)
	if err != nil {
		return nil, err
	}
	aggs, err := s.repo.AssigneeAggregates(ctx, projectID, rng.From, rng.To)
	if err != nil {
		return nil, err
	}
	cycles, err := s.repo.CycleTimeByAssignee(ctx, projectID, rng.From, rng.To)
	if err != nil {
		return nil, err
	}
	out := make([]TeamMember, 0, len(members))
	for _, m := range members {
		tm := TeamMember{UserID: m.UserID, Name: m.Name, AvatarURL: m.AvatarURL}
		if a, ok := aggs[m.UserID]; ok {
			tm.Assigned = a.Assigned
			tm.Completed = a.Completed
			tm.Open = a.Open
			tm.Overdue = a.Overdue
			tm.StoryPointsCompleted = a.StoryPointsCompleted
		}
		if c, ok := cycles[m.UserID]; ok {
			v := c
			tm.AvgCycleTimeHours = &v
		}
		out = append(out, tm)
	}
	return &TeamReport{Members: out}, nil
}

// Epics builds the epics report.
func (s *Service) Epics(ctx context.Context, projectID string) (*EpicsReport, error) {
	rows, err := s.repo.Epics(ctx, projectID)
	if err != nil {
		return nil, err
	}
	out := make([]EpicReport, 0, len(rows))
	for _, e := range rows {
		total := e.Open + e.Closed
		out = append(out, EpicReport{
			ID: e.ID, Key: e.Key, Title: e.Title, Open: e.Open, Closed: e.Closed,
			Total: total, Progress: Ratio(e.Closed, total),
			StoryPoints: e.Points, StoryPointsCompleted: e.PointsCompleted,
		})
	}
	return &EpicsReport{Epics: out}, nil
}

// WorkspaceOverview builds the cross-project workspace report.
func (s *Service) WorkspaceOverview(ctx context.Context, workspaceID string) (*WorkspaceOverview, error) {
	counts, err := s.repo.WorkspaceCounts(ctx, workspaceID)
	if err != nil {
		return nil, err
	}
	active, err := s.repo.WorkspaceActiveSprints(ctx, workspaceID)
	if err != nil {
		return nil, err
	}
	projects, err := s.repo.WorkspaceProjects(ctx, workspaceID)
	if err != nil {
		return nil, err
	}
	return &WorkspaceOverview{
		OpenIssues: counts.OpenIssues, CompletedIssues: counts.CompletedIssues,
		OverdueIssues: counts.OverdueIssues, ActiveSprints: active,
		StoryPointsCompleted: counts.StoryPointsCompleted, Projects: orEmpty(projects),
	}, nil
}

// ParseRange resolves a range token plus optional custom bounds.
func ParseRange(raw, fromStr, toStr string, now time.Time) (DateRange, error) {
	now = now.UTC()
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "":
		return DateRange{}, nil
	case "7d":
		return rangeFromDays(7, now), nil
	case "30d":
		return rangeFromDays(30, now), nil
	case "90d":
		return rangeFromDays(90, now), nil
	case "quarter":
		q := (int(now.Month()) - 1) / 3
		from := time.Date(now.Year(), time.Month(q*3+1), 1, 0, 0, 0, 0, time.UTC)
		return DateRange{From: &from, To: timePtr(endOfDay(now))}, nil
	case "custom":
		from, err := parseBound(fromStr, false)
		if err != nil {
			return DateRange{}, err
		}
		to, err := parseBound(toStr, true)
		if err != nil {
			return DateRange{}, err
		}
		if from != nil && to != nil && to.Before(*from) {
			return DateRange{}, apperr.Invalid("invalid_range", "The end of the range must be after its start")
		}
		return DateRange{From: from, To: to}, nil
	default:
		return DateRange{}, apperr.Invalid("invalid_range", "range must be 7d, 30d, 90d, quarter or custom")
	}
}

func rangeFromDays(n int, now time.Time) DateRange {
	from := startOfDay(now.AddDate(0, 0, -n))
	return DateRange{From: &from, To: timePtr(endOfDay(now))}
}

func parseBound(s string, end bool) (*time.Time, error) {
	s = strings.TrimSpace(s)
	if s == "" {
		return nil, nil
	}
	var t time.Time
	var err error
	if t, err = time.Parse("2006-01-02", s); err == nil {
		if end {
			e := endOfDay(t)
			return &e, nil
		}
		f := startOfDay(t)
		return &f, nil
	}
	if t, err = time.Parse(time.RFC3339, s); err == nil {
		u := t.UTC()
		return &u, nil
	}
	return nil, apperr.Invalid("invalid_date", "Dates must be YYYY-MM-DD or RFC3339")
}

func startOfDay(t time.Time) time.Time {
	y, m, d := t.UTC().Date()
	return time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
}

func endOfDay(t time.Time) time.Time {
	return startOfDay(t).Add(24*time.Hour - time.Nanosecond)
}

func timePtr(t time.Time) *time.Time { return &t }

// Ratio returns closed/total in [0,1], guarding division by zero.
func Ratio(closed, total int64) float64 {
	if total <= 0 {
		return 0
	}
	return float64(closed) / float64(total)
}

func epicProgress(rows []EpicRow) []EpicProgress {
	out := make([]EpicProgress, 0, len(rows))
	for _, e := range rows {
		out = append(out, EpicProgress{
			ID: e.ID, Key: e.Key, Title: e.Title,
			Progress: Ratio(e.Closed, e.Open+e.Closed), Open: e.Open, Closed: e.Closed,
		})
	}
	return out
}

// Snapshot is a database-independent daily burndown snapshot.
type Snapshot struct {
	Date      time.Time
	Total     float64
	Completed float64
	Remaining float64
}

// BuildBurndown mirrors the sprint package calculation so the sprint report can render
// a chart from persisted snapshots or an ideal line (docs/metrics.md, spec §44).
func BuildBurndown(committed, completed float64, start, end *time.Time, snaps []Snapshot, today time.Time) []BurndownPoint {
	points := make([]BurndownPoint, 0)
	if len(snaps) > 0 {
		total := committed
		for _, sn := range snaps {
			if sn.Total > total {
				total = sn.Total
			}
		}
		days := sprintDays(start, end, today, true)
		for i, sn := range snaps {
			points = append(points, BurndownPoint{
				Date:      sn.Date.UTC().Format("2006-01-02"),
				Remaining: sn.Remaining, Completed: sn.Completed,
				Ideal: IdealAt(total, i, len(days)),
			})
		}
		return points
	}
	if start == nil || end == nil {
		return points
	}
	days := sprintDays(start, end, today, false)
	n := len(days)
	for i, d := range days {
		ideal := IdealAt(committed, i, n)
		remaining := ideal
		if i == n-1 {
			remaining = committed - completed
			if remaining < 0 {
				remaining = 0
			}
		}
		done := committed - remaining
		if done < 0 {
			done = 0
		}
		points = append(points, BurndownPoint{
			Date: d.Format("2006-01-02"), Remaining: remaining, Completed: done, Ideal: ideal,
		})
	}
	return points
}

// IdealAt returns the ideal remaining points on day i of an n-day range.
func IdealAt(committed float64, i, n int) float64 {
	if n <= 1 {
		return 0
	}
	if i < 0 {
		i = 0
	}
	if i > n-1 {
		i = n - 1
	}
	return committed * float64(n-1-i) / float64(n-1)
}

func sprintDays(start, end *time.Time, today time.Time, capAtToday bool) []time.Time {
	if start == nil || end == nil {
		return nil
	}
	from := startOfDay(*start)
	to := startOfDay(*end)
	if capAtToday {
		t := startOfDay(today)
		if t.Before(to) {
			to = t
		}
	}
	if to.Before(from) {
		return nil
	}
	var days []time.Time
	for d := from; !d.After(to); d = d.AddDate(0, 0, 1) {
		days = append(days, d)
	}
	return days
}

// CSVTable is a rendered CSV export of a report's primary table.
type CSVTable struct {
	Headers []string
	Rows    [][]string
}

// CSVOverview exports the status distribution.
func CSVOverview(o *Overview) CSVTable {
	return countTable([]string{"status", "label", "count"}, o.ByStatus)
}

// CSVSprint exports the sprint status distribution.
func CSVSprint(s *SprintReport) CSVTable {
	return countTable([]string{"status", "label", "count"}, s.ByStatus)
}

// CSVTeam exports the per-member workload table.
func CSVTeam(t *TeamReport) CSVTable {
	tbl := CSVTable{Headers: []string{"member", "assigned", "completed", "open", "overdue", "story_points_completed", "avg_cycle_time_hours"}}
	for _, m := range t.Members {
		cycle := ""
		if m.AvgCycleTimeHours != nil {
			cycle = strconv.FormatFloat(*m.AvgCycleTimeHours, 'f', 2, 64)
		}
		tbl.Rows = append(tbl.Rows, []string{
			m.Name, strconv.FormatInt(m.Assigned, 10), strconv.FormatInt(m.Completed, 10),
			strconv.FormatInt(m.Open, 10), strconv.FormatInt(m.Overdue, 10),
			strconv.FormatFloat(m.StoryPointsCompleted, 'f', 2, 64), cycle,
		})
	}
	return tbl
}

// CSVEpics exports the epic progress table.
func CSVEpics(e *EpicsReport) CSVTable {
	tbl := CSVTable{Headers: []string{"key", "title", "open", "closed", "total", "progress", "story_points", "story_points_completed"}}
	for _, ep := range e.Epics {
		tbl.Rows = append(tbl.Rows, []string{
			ep.Key, ep.Title, strconv.FormatInt(ep.Open, 10), strconv.FormatInt(ep.Closed, 10),
			strconv.FormatInt(ep.Total, 10), strconv.FormatFloat(ep.Progress, 'f', 2, 64),
			strconv.FormatFloat(ep.StoryPoints, 'f', 2, 64),
			strconv.FormatFloat(ep.StoryPointsCompleted, 'f', 2, 64),
		})
	}
	return tbl
}

// CSVWorkspace exports the per-project workspace table.
func CSVWorkspace(w *WorkspaceOverview) CSVTable {
	tbl := CSVTable{Headers: []string{"project", "key", "open", "completed", "overdue"}}
	for _, p := range w.Projects {
		tbl.Rows = append(tbl.Rows, []string{
			p.Name, p.Key, strconv.FormatInt(p.Open, 10),
			strconv.FormatInt(p.Completed, 10), strconv.FormatInt(p.Overdue, 10),
		})
	}
	return tbl
}

func countTable(headers []string, items []CountItem) CSVTable {
	tbl := CSVTable{Headers: headers}
	for _, it := range items {
		tbl.Rows = append(tbl.Rows, []string{it.Key, it.Label, strconv.FormatInt(it.Count, 10)})
	}
	return tbl
}
