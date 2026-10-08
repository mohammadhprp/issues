package wiki

import (
	"context"
	"encoding/json"
	"errors"
	"html"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/mohammadhprp/issues/internal/activity"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"gorm.io/gorm"
)

// Page kinds.
const (
	KindPage   = "page"
	KindFolder = "folder"
)

// Page visibility scopes.
const (
	VisibilityWorkspace = "workspace"
	VisibilityPrivate   = "private"
	VisibilityTeam      = "team"
	VisibilityUsers     = "users"
)

// Share subjects and access levels.
const (
	SubjectUser = "user"
	SubjectTeam = "team"
	AccessView  = "view"
	AccessEdit  = "edit"
)

// Service implements wiki page rules: trees, nesting, autosave, sharing and search.
type Service struct {
	repo     *Repository
	db       *gorm.DB
	activity *activity.Recorder
}

// NewService builds the wiki service.
func NewService(repo *Repository, db *gorm.DB, recorder *activity.Recorder) *Service {
	return &Service{repo: repo, db: db, activity: recorder}
}

// Viewer identifies the caller for visibility decisions. IsAdmin is true for workspace
// owners/admins, who can see and manage every page in the workspace.
type Viewer struct {
	UserID  string
	IsAdmin bool
}

// PageAuthor is the author/editor reference returned with a page.
type PageAuthor struct {
	ID        string  `json:"id"`
	Name      string  `json:"name"`
	AvatarURL *string `json:"avatar_url"`
}

// PageSummary is the list/tree representation of a wiki page.
type PageSummary struct {
	ID          string        `json:"id"`
	WorkspaceID string        `json:"workspace_id"`
	ProjectID   *string       `json:"project_id"`
	Title       string        `json:"title"`
	Icon        *string       `json:"icon"`
	ParentID    *string       `json:"parent_id"`
	Position    float64       `json:"position"`
	Kind        string        `json:"kind"`
	Tags        []string      `json:"tags"`
	Visibility  string        `json:"visibility"`
	IsPublished bool          `json:"is_published"`
	Author      *PageAuthor   `json:"author"`
	UpdatedAt   time.Time     `json:"updated_at"`
	Children    []PageSummary `json:"children,omitempty"`
}

// PageDetail is the full representation of a wiki page.
type PageDetail struct {
	PageSummary
	Body       *string     `json:"body"`
	LastEditor *PageAuthor `json:"last_editor"`
}

// CreateInput carries the fields accepted when creating a page or folder.
type CreateInput struct {
	Title      string
	Icon       string
	Body       string
	ParentID   *string
	Kind       string
	Tags       []string
	Visibility string
}

// PatchInput carries the mutable fields of a wiki page. A non-nil ParentID with an
// empty string moves the page to the root. ProjectID is a raw JSON value so that an
// omitted field is distinguishable from an explicit null/"" (move to workspace wiki).
type PatchInput struct {
	Title       *string         `json:"title"`
	Body        *string         `json:"body"`
	Icon        *string         `json:"icon"`
	ParentID    *string         `json:"parent_id"`
	IsPublished *bool           `json:"is_published"`
	Kind        *string         `json:"kind"`
	Tags        *[]string       `json:"tags"`
	Visibility  *string         `json:"visibility"`
	ProjectID   json.RawMessage `json:"project_id"`
}

// ShareInput is the body accepted when granting page access.
type ShareInput struct {
	SubjectType string `json:"subject_type"`
	SubjectID   string `json:"subject_id"`
	Access      string `json:"access"`
}

// ProjectWorkspace resolves the workspace owning a project.
func (s *Service) ProjectWorkspace(ctx context.Context, projectID string) (string, error) {
	return s.repo.ProjectScope(ctx, projectID)
}

// Scope returns the workspace and project a page belongs to, without visibility checks.
func (s *Service) Scope(ctx context.Context, pageID string) (string, *string, error) {
	p, err := s.repo.GetPage(ctx, pageID)
	if err != nil {
		return "", nil, err
	}
	return p.WorkspaceID, p.ProjectID, nil
}

// ListTree returns a project tree or, when projectID is nil, the workspace-root tree.
// Pages the viewer cannot see are omitted; a visible child of a hidden page becomes a
// root so the tree stays connected.
func (s *Service) ListTree(ctx context.Context, workspaceID string, projectID *string, viewer Viewer) ([]PageSummary, error) {
	var pages []model.WikiPage
	var err error
	if projectID != nil {
		pages, err = s.repo.ListByProject(ctx, *projectID)
	} else {
		pages, err = s.repo.ListWorkspaceRoot(ctx, workspaceID)
	}
	if err != nil {
		return nil, err
	}
	pages, err = s.filterVisible(ctx, workspaceID, pages, viewer)
	if err != nil {
		return nil, err
	}
	users, err := s.repo.UsersByIDs(ctx, authorIDs(pages))
	if err != nil {
		return nil, err
	}
	return BuildTree(pages, users), nil
}

// Get returns a page with its direct visible children, enforcing visibility. A page the
// viewer cannot see is reported as not found so its existence is not leaked.
func (s *Service) Get(ctx context.Context, pageID string, viewer Viewer) (*PageDetail, error) {
	return s.buildDetail(ctx, pageID, &viewer)
}

// detail builds a page response without visibility filtering, for mutation responses.
func (s *Service) detail(ctx context.Context, pageID string) (*PageDetail, error) {
	return s.buildDetail(ctx, pageID, nil)
}

func (s *Service) buildDetail(ctx context.Context, pageID string, viewer *Viewer) (*PageDetail, error) {
	p, err := s.repo.GetPage(ctx, pageID)
	if err != nil {
		return nil, err
	}
	children, err := s.repo.Children(ctx, pageID)
	if err != nil {
		return nil, err
	}
	if viewer != nil {
		children, err = s.filterVisible(ctx, p.WorkspaceID, append([]model.WikiPage{*p}, children...), *viewer)
		if err != nil {
			return nil, err
		}
		if len(children) == 0 || children[0].ID != p.ID {
			return nil, apperr.NotFound("not_found", "Wiki page not found")
		}
		children = children[1:]
	}
	ids := authorIDs(children)
	if p.AuthorID != nil {
		ids = append(ids, *p.AuthorID)
	}
	if p.LastEditorID != nil {
		ids = append(ids, *p.LastEditorID)
	}
	users, err := s.repo.UsersByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	detail := PageDetail{
		PageSummary: summaryOf(*p, users),
		Body:        p.Body,
	}
	if p.LastEditorID != nil {
		detail.LastEditor = authorRef(users, *p.LastEditorID)
	}
	for _, c := range children {
		detail.Children = append(detail.Children, summaryOf(c, users))
	}
	return &detail, nil
}

// Create adds a page or folder to a project wiki or the workspace root wiki.
func (s *Service) Create(ctx context.Context, actorID, workspaceID string, projectID *string, in CreateInput) (*PageDetail, error) {
	title := strings.TrimSpace(in.Title)
	if title == "" {
		return nil, apperr.Invalid("invalid_title", "Page title is required")
	}
	kind := strings.TrimSpace(in.Kind)
	if kind == "" {
		kind = KindPage
	}
	if kind != KindPage && kind != KindFolder {
		return nil, apperr.Invalid("invalid_kind", "Kind must be 'page' or 'folder'")
	}
	visibility := strings.TrimSpace(in.Visibility)
	if visibility == "" {
		visibility = VisibilityWorkspace
	}
	if !validVisibility(visibility) {
		return nil, apperr.Invalid("invalid_visibility", "Invalid visibility")
	}
	if in.ParentID != nil {
		parent, err := s.repo.GetPage(ctx, *in.ParentID)
		if err != nil {
			return nil, err
		}
		if parent.WorkspaceID != workspaceID || !SameProject(parent.ProjectID, projectID) {
			return nil, apperr.Invalid("invalid_parent", "Parent page is in a different wiki")
		}
	}
	pos, err := s.repo.NextPosition(ctx, workspaceID, projectID, in.ParentID)
	if err != nil {
		return nil, err
	}
	p := &model.WikiPage{
		WorkspaceID: workspaceID, ProjectID: projectID, ParentID: in.ParentID,
		Title: title, Position: pos, AuthorID: &actorID, LastEditorID: &actorID,
		IsPublished: true, Kind: kind, Tags: model.StringArray(normalizeTags(in.Tags)), Visibility: visibility,
	}
	if in.Icon != "" {
		p.Icon = &in.Icon
	}
	if kind == KindPage && in.Body != "" {
		body := in.Body
		p.Body = &body
		text := HTMLToText(body)
		p.BodyText = &text
	}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := s.repo.WithTx(tx).CreatePage(ctx, p); err != nil {
			return err
		}
		return s.activity.Record(ctx, tx, activity.Event{
			WorkspaceID: workspaceID, ProjectID: projectID, ActorID: &actorID,
			EventType: activity.EventWikiPageCreated,
			Metadata:  map[string]any{"page_id": p.ID, "title": title},
		})
	})
	if err != nil {
		return nil, err
	}
	return s.detail(ctx, p.ID)
}

// Patch applies autosave-friendly partial updates, including cycle-safe reparenting,
// project moves and visibility changes. Only the author or a workspace admin may change
// visibility.
func (s *Service) Patch(ctx context.Context, pageID string, in PatchInput, viewer Viewer) (*PageDetail, error) {
	p, err := s.repo.GetPage(ctx, pageID)
	if err != nil {
		return nil, err
	}
	fields := map[string]any{"last_editor_id": viewer.UserID}
	if in.Title != nil {
		t := strings.TrimSpace(*in.Title)
		if t == "" {
			return nil, apperr.Invalid("invalid_title", "Page title is required")
		}
		fields["title"] = t
	}
	if in.Icon != nil {
		fields["icon"] = *in.Icon
	}
	if in.IsPublished != nil {
		fields["is_published"] = *in.IsPublished
	}
	if in.Body != nil {
		fields["body"] = *in.Body
		fields["body_text"] = HTMLToText(*in.Body)
	}
	if in.Kind != nil {
		k := strings.TrimSpace(*in.Kind)
		if k != KindPage && k != KindFolder {
			return nil, apperr.Invalid("invalid_kind", "Kind must be 'page' or 'folder'")
		}
		fields["kind"] = k
		if k == KindFolder {
			fields["body"] = nil
			fields["body_text"] = nil
		}
	}
	if in.Tags != nil {
		fields["tags"] = model.StringArray(normalizeTags(*in.Tags))
	}
	if in.Visibility != nil {
		v := strings.TrimSpace(*in.Visibility)
		if !validVisibility(v) {
			return nil, apperr.Invalid("invalid_visibility", "Invalid visibility")
		}
		if !canManage(*p, viewer) {
			return nil, apperr.Forbidden("forbidden", "Only the author or a workspace admin can change visibility")
		}
		fields["visibility"] = v
	}
	if in.ParentID != nil {
		newParent := *in.ParentID
		if newParent == "" {
			fields["parent_id"] = nil
		} else {
			if err := s.assertNoCycle(ctx, p, newParent); err != nil {
				return nil, err
			}
			fields["parent_id"] = newParent
		}
	}
	present, target, err := ParseProjectID(in.ProjectID)
	if err != nil {
		return nil, err
	}
	if present {
		if target != nil {
			ws, err := s.repo.ProjectScope(ctx, *target)
			if err != nil {
				return nil, err
			}
			if ws != p.WorkspaceID {
				return nil, apperr.Invalid("invalid_project", "Project is in a different workspace")
			}
			fields["project_id"] = *target
			if p.ProjectID == nil || *p.ProjectID != *target {
				fields["parent_id"] = nil
			}
		} else {
			fields["project_id"] = nil
			if p.ProjectID != nil {
				fields["parent_id"] = nil
			}
		}
	}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := s.repo.WithTx(tx).UpdatePage(ctx, pageID, fields); err != nil {
			return err
		}
		return s.activity.Record(ctx, tx, activity.Event{
			WorkspaceID: p.WorkspaceID, ProjectID: p.ProjectID, ActorID: &viewer.UserID,
			EventType: activity.EventWikiPageUpdated,
			Metadata:  map[string]any{"page_id": pageID},
		})
	})
	if err != nil {
		return nil, err
	}
	return s.detail(ctx, pageID)
}

// Delete soft-deletes a page.
func (s *Service) Delete(ctx context.Context, actorID, pageID string) error {
	p, err := s.repo.GetPage(ctx, pageID)
	if err != nil {
		return err
	}
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := s.repo.WithTx(tx).SoftDelete(ctx, pageID); err != nil {
			return err
		}
		return s.activity.Record(ctx, tx, activity.Event{
			WorkspaceID: p.WorkspaceID, ProjectID: p.ProjectID, ActorID: &actorID,
			EventType: activity.EventWikiPageDeleted,
			Metadata:  map[string]any{"page_id": pageID, "title": p.Title},
		})
	})
}

// ListShares returns a page's shares with subject names. Only the author or a
// workspace admin may list them.
func (s *Service) ListShares(ctx context.Context, pageID string, viewer Viewer) ([]ShareRow, error) {
	p, err := s.repo.GetPage(ctx, pageID)
	if err != nil {
		return nil, err
	}
	if !canManage(*p, viewer) {
		return nil, apperr.Forbidden("forbidden", "Only the author or a workspace admin can manage shares")
	}
	return s.repo.ShareRows(ctx, pageID)
}

// CreateShare grants a user or team access to a page.
func (s *Service) CreateShare(ctx context.Context, pageID string, in ShareInput, viewer Viewer) (*ShareRow, error) {
	p, err := s.repo.GetPage(ctx, pageID)
	if err != nil {
		return nil, err
	}
	if !canManage(*p, viewer) {
		return nil, apperr.Forbidden("forbidden", "Only the author or a workspace admin can manage shares")
	}
	subjectType := strings.TrimSpace(in.SubjectType)
	if subjectType != SubjectUser && subjectType != SubjectTeam {
		return nil, apperr.Invalid("invalid_subject_type", "subject_type must be 'user' or 'team'")
	}
	subjectID := strings.TrimSpace(in.SubjectID)
	if subjectID == "" {
		return nil, apperr.Invalid("invalid_subject", "subject_id is required")
	}
	access := strings.TrimSpace(in.Access)
	if access == "" {
		access = AccessView
	}
	if access != AccessView && access != AccessEdit {
		return nil, apperr.Invalid("invalid_access", "access must be 'view' or 'edit'")
	}
	if subjectType == SubjectUser {
		ok, err := s.repo.UserInWorkspace(ctx, p.WorkspaceID, subjectID)
		if err != nil {
			return nil, err
		}
		if !ok {
			return nil, apperr.Invalid("invalid_subject", "User is not a member of this workspace")
		}
	} else {
		ok, err := s.repo.TeamInWorkspace(ctx, p.WorkspaceID, subjectID)
		if err != nil {
			return nil, err
		}
		if !ok {
			return nil, apperr.Invalid("invalid_subject", "Team is not in this workspace")
		}
	}
	share := &model.WikiPageShare{
		PageID: pageID, SubjectType: subjectType, SubjectID: subjectID,
		Access: access, CreatedBy: &viewer.UserID,
	}
	if err := s.repo.CreateShare(ctx, share); err != nil {
		if errors.Is(err, gorm.ErrDuplicatedKey) {
			return nil, apperr.Conflict("share_exists", "This subject already has access to the page")
		}
		return nil, err
	}
	rows, err := s.repo.ShareRows(ctx, pageID)
	if err != nil {
		return nil, err
	}
	for i := range rows {
		if rows[i].ID == share.ID {
			return &rows[i], nil
		}
	}
	return nil, apperr.Internal(errors.New("created share not found"))
}

// DeleteShare revokes a share from a page.
func (s *Service) DeleteShare(ctx context.Context, pageID, shareID string, viewer Viewer) error {
	p, err := s.repo.GetPage(ctx, pageID)
	if err != nil {
		return err
	}
	if !canManage(*p, viewer) {
		return apperr.Forbidden("forbidden", "Only the author or a workspace admin can manage shares")
	}
	return s.repo.DeleteShare(ctx, pageID, shareID)
}

// Search runs PostgreSQL full-text search over wiki pages in a scope.
func (s *Service) Search(ctx context.Context, q, workspaceID string, projectID *string, limit int) ([]WikiSearchRow, error) {
	q = strings.TrimSpace(q)
	if q == "" {
		return []WikiSearchRow{}, nil
	}
	if limit <= 0 || limit > 50 {
		limit = 20
	}
	if projectID != nil {
		return s.repo.SearchProject(ctx, q, workspaceID, *projectID, limit)
	}
	return s.repo.SearchWorkspace(ctx, q, workspaceID, limit)
}

// filterVisible drops pages the viewer cannot see.
func (s *Service) filterVisible(ctx context.Context, workspaceID string, pages []model.WikiPage, viewer Viewer) ([]model.WikiPage, error) {
	if viewer.IsAdmin {
		return pages, nil
	}
	ids := make([]string, 0, len(pages))
	for _, p := range pages {
		ids = append(ids, p.ID)
	}
	shares, err := s.repo.SharesForPages(ctx, ids)
	if err != nil {
		return nil, err
	}
	teams, err := s.repo.UserTeamIDs(ctx, workspaceID, viewer.UserID)
	if err != nil {
		return nil, err
	}
	teamSet := make(map[string]bool, len(teams))
	for _, id := range teams {
		teamSet[id] = true
	}
	byPage := sharesByPage(shares)
	out := make([]model.WikiPage, 0, len(pages))
	for _, p := range pages {
		if canViewPage(p, byPage[p.ID], teamSet, viewer) {
			out = append(out, p)
		}
	}
	return out, nil
}

// assertNoCycle rejects reparenting a page under itself or one of its descendants.
func (s *Service) assertNoCycle(ctx context.Context, p *model.WikiPage, newParentID string) error {
	parent, err := s.repo.GetPage(ctx, newParentID)
	if err != nil {
		return err
	}
	if parent.WorkspaceID != p.WorkspaceID || !SameProject(parent.ProjectID, p.ProjectID) {
		return apperr.Invalid("invalid_parent", "Parent page is in a different wiki")
	}
	var pages []model.WikiPage
	if p.ProjectID != nil {
		pages, err = s.repo.ListByProject(ctx, *p.ProjectID)
	} else {
		pages, err = s.repo.ListWorkspaceRoot(ctx, p.WorkspaceID)
	}
	if err != nil {
		return err
	}
	if WouldCycle(pages, p.ID, newParentID) {
		return apperr.Invalid("cycle_detected", "A page cannot be nested under itself or its descendants")
	}
	return nil
}

// ParseProjectID interprets a raw project_id value: absent, null/"" (workspace wiki),
// or a project id.
func ParseProjectID(raw json.RawMessage) (bool, *string, error) {
	if len(raw) == 0 {
		return false, nil, nil
	}
	if string(raw) == "null" {
		return true, nil, nil
	}
	var s string
	if err := json.Unmarshal(raw, &s); err != nil {
		return false, nil, apperr.Invalid("invalid_project", "project_id must be a string or null")
	}
	if s == "" {
		return true, nil, nil
	}
	return true, &s, nil
}

func canManage(p model.WikiPage, v Viewer) bool {
	if v.IsAdmin {
		return true
	}
	return p.AuthorID != nil && *p.AuthorID == v.UserID
}

func canViewPage(p model.WikiPage, shares []model.WikiPageShare, viewerTeams map[string]bool, v Viewer) bool {
	if v.IsAdmin {
		return true
	}
	if p.AuthorID != nil && *p.AuthorID == v.UserID {
		return true
	}
	switch p.Visibility {
	case VisibilityPrivate, VisibilityUsers:
		return hasUserShare(shares, v.UserID)
	case VisibilityTeam:
		for _, s := range shares {
			if s.SubjectType == SubjectTeam && viewerTeams[s.SubjectID] {
				return true
			}
		}
		return false
	default:
		return true
	}
}

func hasUserShare(shares []model.WikiPageShare, userID string) bool {
	for _, s := range shares {
		if s.SubjectType == SubjectUser && s.SubjectID == userID {
			return true
		}
	}
	return false
}

func sharesByPage(shares []model.WikiPageShare) map[string][]model.WikiPageShare {
	out := make(map[string][]model.WikiPageShare, len(shares))
	for _, s := range shares {
		out[s.PageID] = append(out[s.PageID], s)
	}
	return out
}

func validVisibility(v string) bool {
	switch v {
	case VisibilityWorkspace, VisibilityPrivate, VisibilityTeam, VisibilityUsers:
		return true
	}
	return false
}

func normalizeTags(in []string) []string {
	out := make([]string, 0, len(in))
	seen := make(map[string]bool, len(in))
	for _, t := range in {
		t = strings.TrimSpace(t)
		if t == "" || seen[t] {
			continue
		}
		seen[t] = true
		out = append(out, t)
	}
	return out
}

// BuildTree assembles a parent/child tree from a flat, pre-sorted page list.
func BuildTree(pages []model.WikiPage, users map[string]UserRef) []PageSummary {
	byID := make(map[string]model.WikiPage, len(pages))
	order := make(map[string]int, len(pages))
	children := map[string][]string{}
	var roots []string
	for i, p := range pages {
		byID[p.ID] = p
		order[p.ID] = i
	}
	for _, p := range pages {
		if p.ParentID != nil {
			if _, ok := byID[*p.ParentID]; ok {
				children[*p.ParentID] = append(children[*p.ParentID], p.ID)
				continue
			}
		}
		roots = append(roots, p.ID)
	}
	sortIDs := func(ids []string) {
		sort.SliceStable(ids, func(a, b int) bool { return order[ids[a]] < order[ids[b]] })
	}
	sortIDs(roots)

	var build func(id string) PageSummary
	build = func(id string) PageSummary {
		s := summaryOf(byID[id], users)
		kids := children[id]
		sortIDs(kids)
		for _, k := range kids {
			s.Children = append(s.Children, build(k))
		}
		return s
	}
	out := make([]PageSummary, 0, len(roots))
	for _, id := range roots {
		out = append(out, build(id))
	}
	return out
}

// WouldCycle reports whether making newParentID the parent of pageID would create a
// cycle (the page becoming its own ancestor).
func WouldCycle(pages []model.WikiPage, pageID, newParentID string) bool {
	if pageID == "" || newParentID == "" {
		return false
	}
	if pageID == newParentID {
		return true
	}
	parent := make(map[string]*string, len(pages))
	for _, p := range pages {
		parent[p.ID] = p.ParentID
	}
	cur := newParentID
	for i := 0; i <= len(pages); i++ {
		par, ok := parent[cur]
		if !ok || par == nil {
			return false
		}
		if *par == pageID {
			return true
		}
		cur = *par
	}
	return false
}

var (
	dropBlockRe = regexp.MustCompile(`(?is)<(?:script|style)[^>]*>.*?</(?:script|style)>`)
	dropTagRe   = regexp.MustCompile(`(?s)<[^>]*>`)
	spaceRe     = regexp.MustCompile(`\s+`)
)

// HTMLToText strips HTML tags and decodes entities so body_text can feed full-text
// search (spec §13).
func HTMLToText(in string) string {
	s := dropBlockRe.ReplaceAllString(in, " ")
	s = dropTagRe.ReplaceAllString(s, " ")
	s = html.UnescapeString(s)
	s = strings.ReplaceAll(s, "\u00a0", " ")
	s = spaceRe.ReplaceAllString(s, " ")
	return strings.TrimSpace(s)
}

func summaryOf(p model.WikiPage, users map[string]UserRef) PageSummary {
	kind := p.Kind
	if kind == "" {
		kind = KindPage
	}
	tags := []string(p.Tags)
	if tags == nil {
		tags = []string{}
	}
	visibility := p.Visibility
	if visibility == "" {
		visibility = VisibilityWorkspace
	}
	s := PageSummary{
		ID: p.ID, WorkspaceID: p.WorkspaceID, ProjectID: p.ProjectID, Title: p.Title,
		Icon: p.Icon, ParentID: p.ParentID, Position: p.Position,
		Kind: kind, Tags: tags, Visibility: visibility,
		IsPublished: p.IsPublished, UpdatedAt: p.UpdatedAt,
	}
	if p.AuthorID != nil {
		s.Author = authorRef(users, *p.AuthorID)
	}
	return s
}

func authorRef(users map[string]UserRef, id string) *PageAuthor {
	if u, ok := users[id]; ok {
		return &PageAuthor{ID: u.ID, Name: u.Name, AvatarURL: u.AvatarURL}
	}
	return &PageAuthor{ID: id}
}

func authorIDs(pages []model.WikiPage) []string {
	seen := map[string]struct{}{}
	var out []string
	for _, p := range pages {
		if p.AuthorID != nil {
			if _, ok := seen[*p.AuthorID]; !ok {
				seen[*p.AuthorID] = struct{}{}
				out = append(out, *p.AuthorID)
			}
		}
	}
	return out
}

// SameProject reports whether two optional project IDs are both nil or equal.
func SameProject(a, b *string) bool {
	if a == nil || b == nil {
		return a == nil && b == nil
	}
	return *a == *b
}

// LikePattern builds a case-insensitive contains pattern for the trigram fallback.
func LikePattern(q string) string {
	q = strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(q)
	return "%" + q + "%"
}
