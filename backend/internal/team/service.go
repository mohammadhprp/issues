package team

import (
	"context"
	"regexp"
	"strings"

	"github.com/mohammadhprp/issues/internal/activity"
	"github.com/mohammadhprp/issues/internal/db"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/ids"
	"gorm.io/gorm"
)

// Service implements team business rules.
type Service struct {
	repo *Repository
	db   *gorm.DB
	rec  *activity.Recorder
}

// NewService builds the team service. The recorder is used to write activity
// events inside the same transaction as the mutation.
func NewService(repo *Repository, database *gorm.DB, rec *activity.Recorder) *Service {
	return &Service{repo: repo, db: database, rec: rec}
}

// CreateInput carries team creation fields.
type CreateInput struct {
	Name        string
	Key         string
	Description string
	Icon        string
	LeadID      string
}

// UpdateInput carries partial team updates. A nil pointer means "unchanged".
type UpdateInput struct {
	Name        *string
	Key         *string
	Description *string
	Icon        *string
	LeadID      *string
}

// List returns the teams in a workspace.
func (s *Service) List(ctx context.Context, workspaceID string) ([]TeamDTO, error) {
	return s.repo.ListByWorkspace(ctx, workspaceID)
}

// Get loads a team as an API DTO.
func (s *Service) Get(ctx context.Context, teamID string) (*TeamDTO, error) {
	t, err := s.repo.Get(ctx, teamID)
	if err != nil {
		return nil, err
	}
	count, err := s.repo.MemberCount(ctx, teamID)
	if err != nil {
		return nil, err
	}
	return toTeamDTO(t, count), nil
}

// Create creates a team and adds the creator as its first member.
func (s *Service) Create(ctx context.Context, actorID, workspaceID string, in CreateInput) (*TeamDTO, error) {
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return nil, apperr.Invalid("invalid_name", "Team name is required")
	}
	key, err := s.resolveKey(ctx, workspaceID, in.Key, name)
	if err != nil {
		return nil, err
	}

	t := &model.Team{
		ID:          ids.New(),
		WorkspaceID: workspaceID,
		Name:        name,
		Key:         model.StrOrNil(key),
		Description: model.StrOrNil(strings.TrimSpace(in.Description)),
		Icon:        model.StrOrNil(strings.TrimSpace(in.Icon)),
	}
	if lead := strings.TrimSpace(in.LeadID); lead != "" {
		if err := s.requireWorkspaceMember(ctx, workspaceID, lead); err != nil {
			return nil, err
		}
		t.LeadID = &lead
	}

	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(t).Error; err != nil {
			if db.IsUniqueViolation(err) {
				return apperr.Conflict("key_taken", "That team key is already in use")
			}
			return err
		}
		member := &model.TeamMember{ID: ids.New(), TeamID: t.ID, UserID: actorID, Role: "member"}
		if err := tx.Create(member).Error; err != nil {
			return err
		}
		return s.rec.Record(ctx, tx, activity.Event{
			WorkspaceID: workspaceID,
			ActorID:     &actorID,
			EventType:   activity.EventMemberAdded,
			Metadata:    map[string]any{"team_id": t.ID, "user_id": actorID, "role": "member"},
		})
	})
	if err != nil {
		return nil, err
	}
	return toTeamDTO(t, 1), nil
}

// Update applies a partial update to a team.
func (s *Service) Update(ctx context.Context, teamID string, in UpdateInput) (*TeamDTO, error) {
	t, err := s.repo.Get(ctx, teamID)
	if err != nil {
		return nil, err
	}

	fields := map[string]any{}
	if in.Name != nil {
		name := strings.TrimSpace(*in.Name)
		if name == "" {
			return nil, apperr.Invalid("invalid_name", "Team name is required")
		}
		fields["name"] = name
	}
	if in.Key != nil {
		raw := strings.TrimSpace(*in.Key)
		if raw == "" {
			fields["key"] = nil
		} else {
			key, err := NormalizeTeamKey(raw)
			if err != nil {
				return nil, err
			}
			if t.Key == nil || strings.ToUpper(*t.Key) != key {
				exists, err := s.repo.KeyExists(ctx, t.WorkspaceID, key)
				if err != nil {
					return nil, err
				}
				if exists {
					return nil, apperr.Conflict("key_taken", "That team key is already in use")
				}
			}
			fields["key"] = key
		}
	}
	if in.Description != nil {
		fields["description"] = nilIfEmpty(*in.Description)
	}
	if in.Icon != nil {
		fields["icon"] = nilIfEmpty(*in.Icon)
	}
	if in.LeadID != nil {
		lead := strings.TrimSpace(*in.LeadID)
		if lead == "" {
			fields["lead_id"] = nil
		} else {
			if err := s.requireWorkspaceMember(ctx, t.WorkspaceID, lead); err != nil {
				return nil, err
			}
			fields["lead_id"] = lead
		}
	}

	if len(fields) == 0 {
		return s.Get(ctx, teamID)
	}
	if err := s.repo.Update(ctx, teamID, fields); err != nil {
		return nil, err
	}
	return s.Get(ctx, teamID)
}

// AddMember adds a workspace member to a team.
// ListMembers returns a team's roster.
func (s *Service) ListMembers(ctx context.Context, teamID string) ([]TeamMemberDTO, error) {
	return s.repo.ListMembers(ctx, teamID)
}

func (s *Service) AddMember(ctx context.Context, actorID, teamID, userID, role string) (*TeamMemberDTO, error) {
	t, err := s.repo.Get(ctx, teamID)
	if err != nil {
		return nil, err
	}
	userID = strings.TrimSpace(userID)
	if userID == "" {
		return nil, apperr.Invalid("invalid_user", "user_id is required")
	}
	if role == "" {
		role = "member"
	}
	if role != "member" && role != "lead" {
		return nil, apperr.Invalid("invalid_role", "Role must be member or lead")
	}
	if err := s.requireWorkspaceMember(ctx, t.WorkspaceID, userID); err != nil {
		return nil, err
	}

	m := &model.TeamMember{ID: ids.New(), TeamID: teamID, UserID: userID, Role: role}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(m).Error; err != nil {
			if db.IsUniqueViolation(err) {
				return apperr.Conflict("already_member", "User is already a team member")
			}
			return err
		}
		return s.rec.Record(ctx, tx, activity.Event{
			WorkspaceID: t.WorkspaceID,
			ActorID:     &actorID,
			EventType:   activity.EventMemberAdded,
			Metadata:    map[string]any{"team_id": teamID, "user_id": userID, "role": role},
		})
	})
	if err != nil {
		return nil, err
	}
	return s.repo.MemberByID(ctx, teamID, m.ID)
}

// RemoveMember removes a member from a team.
func (s *Service) RemoveMember(ctx context.Context, actorID, teamID, memberID string) error {
	t, err := s.repo.Get(ctx, teamID)
	if err != nil {
		return err
	}
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		res := tx.Where("id = ? AND team_id = ?", memberID, teamID).Delete(&model.TeamMember{})
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return apperr.NotFound("member_not_found", "Team member not found")
		}
		return s.rec.Record(ctx, tx, activity.Event{
			WorkspaceID: t.WorkspaceID,
			ActorID:     &actorID,
			EventType:   activity.EventMemberRemoved,
			Metadata:    map[string]any{"team_id": teamID, "member_id": memberID},
		})
	})
}

func (s *Service) requireWorkspaceMember(ctx context.Context, workspaceID, userID string) error {
	ok, err := s.repo.IsWorkspaceMember(ctx, workspaceID, userID)
	if err != nil {
		return err
	}
	if !ok {
		return apperr.Invalid("invalid_user", "User must be a workspace member")
	}
	return nil
}

// resolveKey validates an explicit team key or derives one from the name. A
// derived key is dropped when it is too short or already taken; team keys are
// optional so a missing key is not an error.
func (s *Service) resolveKey(ctx context.Context, workspaceID, raw, name string) (string, error) {
	if strings.TrimSpace(raw) != "" {
		key, err := NormalizeTeamKey(raw)
		if err != nil {
			return "", err
		}
		exists, err := s.repo.KeyExists(ctx, workspaceID, key)
		if err != nil {
			return "", err
		}
		if exists {
			return "", apperr.Conflict("key_taken", "That team key is already in use")
		}
		return key, nil
	}
	derived := SlugifyKey(name)
	if len(derived) < 2 {
		return "", nil
	}
	exists, err := s.repo.KeyExists(ctx, workspaceID, derived)
	if err != nil {
		return "", err
	}
	if exists {
		return "", nil
	}
	return derived, nil
}

func toTeamDTO(t *model.Team, memberCount int) *TeamDTO {
	return &TeamDTO{
		ID:          t.ID,
		WorkspaceID: t.WorkspaceID,
		Name:        t.Name,
		Key:         t.Key,
		Description: t.Description,
		Icon:        t.Icon,
		LeadID:      t.LeadID,
		MemberCount: memberCount,
		CreatedAt:   t.CreatedAt,
	}
}

var teamKeyRe = regexp.MustCompile(`^[A-Z0-9]{2,10}$`)

// NormalizeTeamKey trims and uppercases a team key, then validates that it is
// 2-10 uppercase alphanumeric characters.
func NormalizeTeamKey(raw string) (string, error) {
	key := strings.ToUpper(strings.TrimSpace(raw))
	if key == "" {
		return "", apperr.Invalid("invalid_key", "Team key is required")
	}
	if !teamKeyRe.MatchString(key) {
		return "", apperr.Invalid("invalid_key", "Team key must be 2-10 letters or digits")
	}
	return key, nil
}

// SlugifyKey derives an uppercase alphanumeric key (max 10 chars) from a display
// name. It returns "" when the name has no usable characters.
func SlugifyKey(name string) string {
	var b strings.Builder
	for _, r := range strings.ToUpper(name) {
		if (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
		}
	}
	s := b.String()
	if len(s) > 10 {
		s = s[:10]
	}
	return s
}

func nilIfEmpty(s string) any {
	s = strings.TrimSpace(s)
	if s == "" {
		return nil
	}
	return s
}
