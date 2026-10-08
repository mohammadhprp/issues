// Package seed creates development demo data. It must only be invoked explicitly
// via `api seed` and never runs on production request paths.
package seed

import (
	"context"
	"encoding/json"
	"fmt"
	"math/rand"
	"time"

	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/crypto"
	"github.com/mohammadhprp/issues/internal/platform/ids"
	"gorm.io/datatypes"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

const demoPassword = "password123"

// Run seeds the database. It is a no-op when the demo workspace already exists.
func Run(ctx context.Context, db *gorm.DB) error {
	var existing int64
	if err := db.Model(&model.Workspace{}).Where("slug = ?", "acme").Count(&existing).Error; err != nil {
		return err
	}
	if existing > 0 {
		return fmt.Errorf("seed skipped: workspace 'acme' already exists")
	}

	rng := rand.New(rand.NewSource(42))
	now := time.Now().UTC()

	hash, err := crypto.HashPassword(demoPassword)
	if err != nil {
		return err
	}

	return db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		users, err := seedUsers(tx, hash)
		if err != nil {
			return err
		}
		owner := users[0]

		ws := &model.Workspace{
			ID: ids.New(), Name: "Acme Software", Slug: "acme",
			Description: ptr("Building the future, one issue at a time."),
			Icon:        ptr("🚀"), OwnerID: owner.ID,
		}
		if err := tx.Create(ws).Error; err != nil {
			return err
		}
		for i, u := range users {
			role := "member"
			if i == 0 {
				role = "owner"
			}
			if err := tx.Create(&model.WorkspaceMember{
				ID: ids.New(), WorkspaceID: ws.ID, UserID: u.ID, Role: role, Status: "active",
			}).Error; err != nil {
				return err
			}
		}
		if err := tx.Create(&model.WorkspaceSetting{WorkspaceID: ws.ID}).Error; err != nil {
			return err
		}

		teams, err := seedTeams(tx, ws.ID, users)
		if err != nil {
			return err
		}
		_ = teams

		projects, err := seedProjects(tx, ws.ID, users)
		if err != nil {
			return err
		}
		statuses := map[string]map[string]string{} // projectKey -> category -> statusID
		for _, p := range projects {
			m, err := seedStatuses(tx, p.ID)
			if err != nil {
				return err
			}
			statuses[p.Key] = m
		}
		sprints, err := seedSprints(tx, projects, users, now)
		if err != nil {
			return err
		}
		labels, err := seedLabels(tx, projects)
		if err != nil {
			return err
		}
		if err := seedIssues(tx, ws.ID, projects, statuses, sprints, labels, users, rng, now); err != nil {
			return err
		}
		if err := seedWiki(tx, ws.ID, projects, users); err != nil {
			return err
		}
		return nil
	})
}

func seedUsers(tx *gorm.DB, hash string) ([]*model.User, error) {
	specs := []struct{ email, name, avatar string }{
		{"ada@acme.test", "Ada Lovelace", "🦉"},
		{"grace@acme.test", "Grace Hopper", "🧭"},
		{"alan@acme.test", "Alan Turing", "🧮"},
		{"katherine@acme.test", "Katherine Johnson", "📐"},
		{"linus@acme.test", "Linus Torvalds", "🐧"},
	}
	var users []*model.User
	for _, s := range specs {
		u := &model.User{
			ID: ids.New(), Email: s.email, Name: s.name, PasswordHash: hash,
			Timezone: "UTC", IsActive: true,
			AvatarURL: ptr("https://api.dicebear.com/7.x/initials/svg?seed=" + s.name),
		}
		if err := tx.Create(u).Error; err != nil {
			return nil, err
		}
		users = append(users, u)
	}
	return users, nil
}

func seedTeams(tx *gorm.DB, wsID string, users []*model.User) ([]*model.Team, error) {
	specs := []struct {
		name, key string
		lead      *model.User
		members   []*model.User
	}{
		{"Engineering", "ENG", users[2], users},
		{"Product", "PRD", users[3], []*model.User{users[0], users[3]}},
		{"Design", "DSN", users[1], []*model.User{users[1], users[3]}},
	}
	var teams []*model.Team
	for _, s := range specs {
		t := &model.Team{ID: ids.New(), WorkspaceID: wsID, Name: s.name, Key: ptr(s.key), LeadID: &s.lead.ID}
		if err := tx.Create(t).Error; err != nil {
			return nil, err
		}
		for i, m := range s.members {
			role := "member"
			if i == 0 {
				role = "lead"
			}
			if err := tx.Create(&model.TeamMember{ID: ids.New(), TeamID: t.ID, UserID: m.ID, Role: role}).Error; err != nil {
				return nil, err
			}
		}
		teams = append(teams, t)
	}
	return teams, nil
}

func seedProjects(tx *gorm.DB, wsID string, users []*model.User) ([]*model.Project, error) {
	specs := []struct {
		name, key string
		lead      *model.User
		po        *model.User
		pm        *model.User
	}{
		{"Engineering", "ENG", users[2], users[3], users[1]},
		{"Platform", "PLT", users[4], users[3], users[1]},
		{"Mobile", "MOB", users[2], users[3], users[1]},
	}
	var projects []*model.Project
	for _, s := range specs {
		p := &model.Project{
			ID: ids.New(), WorkspaceID: wsID, Name: s.name, Key: s.key,
			Description: ptr("The " + s.name + " project."),
			LeadID:      &s.lead.ID, ProductOwnerID: &s.po.ID, ProjectManagerID: &s.pm.ID,
			Status: "active", CreatedBy: &users[0].ID,
		}
		if err := tx.Create(p).Error; err != nil {
			return nil, err
		}
		for _, u := range users {
			role := "member"
			switch {
			case u.ID == s.lead.ID:
				role = "admin"
			case u.ID == s.pm.ID:
				role = "manager"
			case u.ID == s.po.ID:
				role = "product_owner"
			}
			if err := tx.Create(&model.ProjectMember{ID: ids.New(), ProjectID: p.ID, UserID: u.ID, Role: role}).Error; err != nil {
				return nil, err
			}
		}
		projects = append(projects, p)
	}
	return projects, nil
}

func seedStatuses(tx *gorm.DB, projectID string) (map[string]string, error) {
	specs := []struct {
		name, category, color string
		terminal              bool
	}{
		{"Backlog", "backlog", "gray", false},
		{"Todo", "todo", "blue", false},
		{"In Progress", "in_progress", "amber", false},
		{"In Review", "review", "violet", false},
		{"Done", "done", "green", true},
	}
	out := map[string]string{}
	for i, s := range specs {
		st := &model.ProjectStatus{
			ID: ids.New(), ProjectID: projectID, Name: s.name, Category: s.category,
			Color: s.color, Position: i, IsDefault: s.category == "backlog", IsTerminal: s.terminal,
		}
		if err := tx.Create(st).Error; err != nil {
			return nil, err
		}
		out[s.category] = st.ID
	}
	return out, nil
}

func seedSprints(tx *gorm.DB, projects []*model.Project, users []*model.User, now time.Time) (map[string][]*model.Sprint, error) {
	out := map[string][]*model.Sprint{}
	for _, p := range projects {
		for i, def := range []struct {
			name   string
			status string
			offset int
		}{
			{"Sprint 1", "completed", -42},
			{"Sprint 2", "completed", -28},
			{"Sprint 3", "active", -7},
			{"Sprint 4", "planned", 7},
			{"Sprint 5", "planned", 21},
		} {
			start := now.AddDate(0, 0, def.offset)
			end := start.AddDate(0, 0, 13)
			s := &model.Sprint{
				ID: ids.New(), ProjectID: p.ID, Name: def.name,
				Goal: ptr(def.name + " goal for " + p.Name), StartDate: &start, EndDate: &end,
				Status: def.status, CreatedBy: &users[1].ID,
			}
			if def.status != "planned" {
				s.StartedAt = &start
			}
			if def.status == "completed" {
				s.CompletedAt = &end
			}
			if err := tx.Create(s).Error; err != nil {
				return nil, err
			}
			_ = i
			out[p.Key] = append(out[p.Key], s)
		}
	}
	return out, nil
}

func seedLabels(tx *gorm.DB, projects []*model.Project) (map[string][]*model.ProjectLabel, error) {
	out := map[string][]*model.ProjectLabel{}
	defs := []struct{ name, color string }{
		{"backend", "blue"}, {"frontend", "violet"}, {"infra", "amber"},
		{"bug", "red"}, {"security", "orange"}, {"docs", "green"},
	}
	for _, p := range projects {
		for _, d := range defs {
			l := &model.ProjectLabel{ID: ids.New(), ProjectID: p.ID, Name: d.name, Color: d.color}
			if err := tx.Create(l).Error; err != nil {
				return nil, err
			}
			out[p.Key] = append(out[p.Key], l)
		}
	}
	return out, nil
}

type issueSpec struct {
	title    string
	typ      string
	priority string
	category string
	points   *float64
	epic     bool
}

func seedIssues(
	tx *gorm.DB,
	wsID string,
	projects []*model.Project,
	statuses map[string]map[string]string,
	sprints map[string][]*model.Sprint,
	labels map[string][]*model.ProjectLabel,
	users []*model.User,
	rng *rand.Rand,
	now time.Time,
) error {
	specs := []issueSpec{
		{"Authentication: session management", "epic", "high", "in_progress", ptrF(0), true},
		{"Agile board and drag & drop", "epic", "high", "in_progress", ptrF(0), true},
		{"Reporting and analytics", "epic", "medium", "backlog", ptrF(0), true},
		{"GitHub and GitLab integrations", "epic", "medium", "todo", ptrF(0), true},
		{"Implement login with Argon2id", "story", "urgent", "done", ptrF(5), false},
		{"Session cookie hardening", "task", "high", "done", ptrF(3), false},
		{"Password reset via SMTP", "story", "high", "review", ptrF(5), false},
		{"Rate limit auth endpoints", "task", "medium", "todo", ptrF(2), false},
		{"Board drag and drop with dnd-kit", "story", "urgent", "in_progress", ptrF(8), false},
		{"Optimistic status updates", "task", "high", "in_progress", ptrF(3), false},
		{"Issue drawer with inline editing", "story", "high", "todo", ptrF(5), false},
		{"Backlog sprint planning view", "story", "high", "todo", ptrF(8), false},
		{"Sprint burndown chart", "task", "medium", "backlog", ptrF(5), false},
		{"Fix flicker when reordering columns", "bug", "high", "todo", ptrF(2), false},
		{"Board cards show subtask progress", "task", "low", "backlog", ptrF(2), false},
		{"Project overview widgets", "story", "medium", "todo", ptrF(5), false},
		{"Velocity trend calculation", "task", "medium", "backlog", ptrF(3), false},
		{"Epic progress rollup", "task", "medium", "backlog", ptrF(3), false},
		{"CSV export for report tables", "task", "low", "backlog", ptrF(2), false},
		{"GitHub webhook signature verification", "task", "urgent", "todo", ptrF(5), false},
		{"Link PRs by issue key parsing", "story", "high", "todo", ptrF(5), false},
		{"GitLab merge request mapping", "task", "medium", "backlog", ptrF(3), false},
		{"Store webhook deliveries for replay", "task", "medium", "backlog", ptrF(3), false},
		{"Wiki page tree navigation", "story", "high", "review", ptrF(5), false},
		{"TipTap editor with slash commands", "story", "high", "in_progress", ptrF(8), false},
		{"PostgreSQL full-text wiki search", "task", "medium", "todo", ptrF(3), false},
		{"In-app notification center", "story", "high", "todo", ptrF(5), false},
		{"SMTP provider abstraction", "task", "medium", "todo", ptrF(3), false},
		{"Presigned S3 upload flow", "story", "high", "todo", ptrF(5), false},
		{"Docker Compose production deploy", "task", "high", "review", ptrF(3), false},
		{"XSS protection for rich text", "bug", "urgent", "done", ptrF(3), false},
		{"N+1 query in board endpoint", "bug", "high", "in_progress", ptrF(2), false},
		{"Mobile responsive sidebar", "task", "low", "backlog", ptrF(2), false},
		{"Dark mode design tokens", "task", "medium", "done", ptrF(2), false},
		{"Keyboard command menu (Cmd+K)", "story", "high", "review", ptrF(5), false},
		{"Seed demo data command", "task", "low", "done", ptrF(1), false},
		{"Board column WIP display", "task", "low", "backlog", ptrF(1), false},
		{"Comment mentions", "story", "medium", "backlog", ptrF(3), false},
		{"Attachment rendering in wiki", "task", "low", "backlog", ptrF(2), false},
		{"Overdue issue highlighting", "task", "medium", "todo", ptrF(2), false},
	}

	proj := projects[0] // Engineering / ENG
	statusMap := statuses[proj.Key]
	projSprints := sprints[proj.Key]
	projLabels := labels[proj.Key]

	// Create epics first so issues can reference them.
	var epics []*model.Issue
	for _, s := range specs {
		if !s.epic {
			continue
		}
		e, err := createIssue(tx, wsID, proj, statusMap, s, 0, projSprints, users, rng, now, nil)
		if err != nil {
			return err
		}
		epics = append(epics, e)
	}

	num := int64(len(epics))
	for _, s := range specs {
		if s.epic {
			continue
		}
		num++
		var epicID *string
		if len(epics) > 0 {
			epicID = &epics[num%int64(len(epics))].ID
		}
		iss, err := createIssue(tx, wsID, proj, statusMap, s, num, projSprints, users, rng, now, epicID)
		if err != nil {
			return err
		}
		// Attach labels.
		for i := 0; i < 1+rng.Intn(2); i++ {
			l := projLabels[rng.Intn(len(projLabels))]
			_ = tx.Clauses(clause.OnConflict{DoNothing: true}).
				Create(&model.IssueLabel{IssueID: iss.ID, LabelID: l.ID}).Error
		}
		// Watchers.
		_ = tx.Clauses(clause.OnConflict{DoNothing: true}).
			Create(&model.IssueWatcher{IssueID: iss.ID, UserID: users[rng.Intn(len(users))].ID}).Error
		// Comments on some issues.
		if rng.Intn(2) == 0 {
			author := users[rng.Intn(len(users))]
			c := &model.IssueComment{
				ID: ids.New(), IssueID: iss.ID, AuthorID: author.ID,
				Body: "Picked this up — the approach looks right. I'll post a PR shortly.",
			}
			if err := tx.Create(c).Error; err != nil {
				return err
			}
		}
	}

	// Seed issues in the other projects lightly.
	for _, p := range projects[1:] {
		for i := 0; i < 6; i++ {
			s := specs[rng.Intn(len(specs))]
			if s.epic {
				continue
			}
			if _, err := createIssue(tx, wsID, p, statuses[p.Key], s, int64(i+1), sprints[p.Key], users, rng, now, nil); err != nil {
				return err
			}
		}
	}
	return nil
}

func createIssue(
	tx *gorm.DB,
	wsID string,
	proj *model.Project,
	statusMap map[string]string,
	s issueSpec,
	number int64,
	sprints []*model.Sprint,
	users []*model.User,
	rng *rand.Rand,
	now time.Time,
	epicID *string,
) (*model.Issue, error) {
	if number == 0 {
		var counter model.ProjectIssueCounter
		if err := tx.Where("project_id = ?", proj.ID).Take(&counter).Error; err != nil {
			counter = model.ProjectIssueCounter{ProjectID: proj.ID, LastNumber: 0}
		}
		number = counter.LastNumber + 1
		if err := tx.Save(&model.ProjectIssueCounter{ProjectID: proj.ID, LastNumber: number}).Error; err != nil {
			return nil, err
		}
	} else {
		var counter model.ProjectIssueCounter
		if err := tx.Where("project_id = ?", proj.ID).Take(&counter).Error; err != nil {
			counter = model.ProjectIssueCounter{ProjectID: proj.ID, LastNumber: 0}
		}
		if number > counter.LastNumber {
			counter.LastNumber = number
			if err := tx.Save(&counter).Error; err != nil {
				return nil, err
			}
		}
	}

	statusID := statusMap[s.category]
	reporter := users[rng.Intn(len(users))]
	assignee := users[rng.Intn(len(users))]
	var sprintID *string
	var inBacklog = true
	if s.category != "backlog" && len(sprints) > 0 {
		if s.category == "done" {
			sprintID = &sprints[0].ID
		} else {
			sprintID = &sprints[2].ID // active sprint
		}
		inBacklog = false
	}
	var completedAt *time.Time
	if s.category == "done" {
		t := now.AddDate(0, 0, -rng.Intn(10)-1)
		completedAt = &t
	}
	var dueDate *time.Time
	if rng.Intn(3) == 0 {
		d := now.AddDate(0, 0, rng.Intn(20)-5)
		dueDate = &d
	}

	iss := &model.Issue{
		ID: ids.New(), WorkspaceID: wsID, ProjectID: proj.ID, Number: number,
		Key: fmt.Sprintf("%s-%d", proj.Key, number), Title: s.title,
		Description:     ptr("<p>" + s.title + ". Tracked as part of the " + proj.Name + " project.</p>"),
		DescriptionText: ptr(s.title + ". Tracked as part of the " + proj.Name + " project."),
		Type:            s.typ, StatusID: statusID, Priority: s.priority,
		AssigneeID: &assignee.ID, ReporterID: &reporter.ID,
		SprintID: sprintID, EpicID: epicID, StoryPoints: s.points,
		DueDate: dueDate, Position: float64(number) * 1000, InBacklog: inBacklog,
		CompletedAt: completedAt,
	}
	if err := tx.Create(iss).Error; err != nil {
		return nil, err
	}

	if sprintID != nil {
		committed := s.points
		if err := tx.Create(&model.SprintIssue{
			ID: ids.New(), SprintID: *sprintID, IssueID: iss.ID,
			AddedAfterStart: false, CommittedPoints: committed,
		}).Error; err != nil {
			return nil, err
		}
	}

	// Primary activity event.
	meta, _ := json.Marshal(map[string]any{"title": iss.Title})
	if err := tx.Create(&model.ActivityEvent{
		ID: ids.New(), WorkspaceID: wsID, ProjectID: &proj.ID, IssueID: &iss.ID,
		ActorID: &reporter.ID, EventType: "issue.created", Metadata: datatypes.JSON(meta),
	}).Error; err != nil {
		return nil, err
	}
	return iss, nil
}

func seedWiki(tx *gorm.DB, wsID string, projects []*model.Project, users []*model.User) error {
	author := users[0]
	pages := []struct {
		title  string
		body   string
		parent *string
	}{
		{"Project Home", "<h1>Welcome</h1><p>This is the home page for the Engineering project.</p>", nil},
		{"Getting Started", "<h2>Getting started</h2><p>Clone the repo, run <code>make dev</code> and open the app.</p>", nil},
		{"Architecture", "<h2>Architecture</h2><p>Modular monolith in Go with a Next.js frontend, PostgreSQL and S3-compatible storage.</p>", nil},
	}
	var rootID *string
	for i, p := range pages {
		wp := &model.WikiPage{
			ID: ids.New(), WorkspaceID: wsID, ProjectID: &projects[0].ID,
			Title: p.title, Icon: ptr("📄"), Body: ptr(p.body), BodyText: ptr(plain(p.body)),
			Position: float64(i) * 1000, AuthorID: &author.ID, LastEditorID: &author.ID, IsPublished: true,
		}
		if i > 0 {
			wp.ParentID = rootID
		}
		if err := tx.Create(wp).Error; err != nil {
			return err
		}
		if i == 0 {
			id := wp.ID
			rootID = &id
		}
	}
	// Workspace-level page (project_id NULL).
	wsPage := &model.WikiPage{
		ID: ids.New(), WorkspaceID: wsID, Title: "Company Handbook",
		Icon: ptr("📚"), Body: ptr("<p>Everything you need to know about working at Acme.</p>"),
		BodyText: ptr("Everything you need to know about working at Acme."),
		AuthorID: &author.ID, LastEditorID: &author.ID, IsPublished: true,
	}
	return tx.Create(wsPage).Error
}

func ptrF(f float64) *float64 { return &f }
func ptr(s string) *string    { return &s }

func plain(html string) string {
	out := make([]rune, 0, len(html))
	inTag := false
	for _, r := range html {
		switch {
		case r == '<':
			inTag = true
		case r == '>':
			inTag = false
		case !inTag:
			out = append(out, r)
		}
	}
	return string(out)
}
