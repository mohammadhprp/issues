package auth

import (
	"context"
	"errors"
	"net/mail"
	"strings"
	"time"

	"github.com/mohammadhprp/issues/internal/config"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/outbox"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/crypto"
	"github.com/mohammadhprp/issues/internal/platform/ids"
	"github.com/mohammadhprp/issues/internal/platform/jwtutil"
	"github.com/mohammadhprp/issues/internal/platform/log"
	"github.com/mohammadhprp/issues/internal/settings"
	"gorm.io/gorm"
)

// Service implements authentication business rules. Sessions are JWT bearer tokens
// (also delivered as HttpOnly cookies); each token carries a session id that is
// recorded server-side so logout can revoke it.
type Service struct {
	repo     *Repository
	cfg      *config.Config
	outbox   *outbox.Enqueuer
	settings *settings.Service
	signer   *jwtutil.Signer
}

// NewService builds the auth service.
func NewService(repo *Repository, cfg *config.Config, enq *outbox.Enqueuer, st *settings.Service) *Service {
	return &Service{
		repo:     repo,
		cfg:      cfg,
		outbox:   enq,
		settings: st,
		signer:   jwtutil.New(cfg.JWTSecret, "issues", cfg.JWTTTL),
	}
}

// Session contains the issued session token.
type Session struct {
	Token     string
	ExpiresAt time.Time
}

// Register creates a user account and an initial session.
func (s *Service) Register(ctx context.Context, email, name, password string) (*model.User, *Session, error) {
	vals, err := s.settings.Get(ctx)
	if err != nil {
		return nil, nil, err
	}
	if !vals.RegistrationEnabled {
		return nil, nil, apperr.Forbidden("registration_disabled", "New account registration is disabled")
	}
	email = strings.ToLower(strings.TrimSpace(email))
	name = strings.TrimSpace(name)
	if _, err := mail.ParseAddress(email); err != nil {
		return nil, nil, apperr.Invalid("invalid_email", "Enter a valid email address")
	}
	if name == "" {
		return nil, nil, apperr.Invalid("invalid_name", "Name is required")
	}
	if len(password) < 8 {
		return nil, nil, apperr.Invalid("weak_password", "Password must be at least 8 characters")
	}
	if _, err := s.repo.UserByEmail(ctx, email); err == nil {
		return nil, nil, apperr.Conflict("email_taken", "An account with this email already exists")
	} else if !errors.Is(err, ErrNotFound) {
		return nil, nil, err
	}
	hash, err := crypto.HashPassword(password)
	if err != nil {
		return nil, nil, err
	}
	u := &model.User{
		Email: email, Name: name, PasswordHash: hash, Timezone: "UTC", IsActive: true,
		IsSuperAdmin: s.cfg.IsSuperAdminEmail(email),
	}
	if err := s.repo.CreateUser(ctx, u); err != nil {
		return nil, nil, err
	}
	// If this email was invited to any workspaces, join them now so the new
	// account lands straight in the workspace it was invited to.
	if _, err := s.repo.AcceptPendingInvites(ctx, u.ID, u.Email); err != nil {
		log.With("error", err, "user_id", u.ID).Warn("could not accept pending invites on register")
	}
	sess, err := s.newSession(ctx, u.ID, u.Email)
	if err != nil {
		return nil, nil, err
	}
	return u, sess, nil
}

// Login verifies credentials and issues a session.
func (s *Service) Login(ctx context.Context, email, password string) (*model.User, *Session, error) {
	u, err := s.repo.UserByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			return nil, nil, apperr.Unauthorized("Incorrect email or password")
		}
		return nil, nil, err
	}
	if !u.IsActive {
		return nil, nil, apperr.Forbidden("inactive", "This account is disabled")
	}
	if !crypto.VerifyPassword(password, u.PasswordHash) {
		return nil, nil, apperr.Unauthorized("Incorrect email or password")
	}
	// Catch invitations created after the account existed.
	if _, err := s.repo.AcceptPendingInvites(ctx, u.ID, u.Email); err != nil {
		log.With("error", err, "user_id", u.ID).Warn("could not accept pending invites on login")
	}
	sess, err := s.newSession(ctx, u.ID, u.Email)
	if err != nil {
		return nil, nil, err
	}
	return u, sess, nil
}

// Logout invalidates a session by token.
func (s *Service) Logout(ctx context.Context, token string) error {
	if token == "" {
		return nil
	}
	if claims, err := s.signer.Parse(token); err == nil && claims.SessionID != "" {
		return s.repo.DeleteSessionByID(ctx, claims.SessionID)
	}
	return s.repo.DeleteSession(ctx, crypto.HashToken(token))
}

// UserForToken resolves a JWT to a user, verifying the session is still valid.
func (s *Service) UserForToken(ctx context.Context, token string) (*model.User, error) {
	if token == "" {
		return nil, ErrNotFound
	}
	claims, err := s.signer.Parse(token)
	if err != nil {
		return nil, ErrNotFound
	}
	sess, err := s.repo.SessionByID(ctx, claims.SessionID)
	if err != nil {
		return nil, ErrNotFound
	}
	if sess.UserID != claims.UserID || time.Now().UTC().After(sess.ExpiresAt) {
		_ = s.repo.DeleteSessionByID(ctx, sess.ID)
		return nil, ErrNotFound
	}
	u, err := s.repo.UserByID(ctx, sess.UserID)
	if err != nil {
		return nil, err
	}
	if !u.IsActive {
		return nil, ErrNotFound
	}
	_ = s.repo.TouchSession(ctx, sess.ID)
	return u, nil
}

// ForgotPassword issues a reset token and enqueues the reset email. It always
// returns nil so callers cannot enumerate accounts.
func (s *Service) ForgotPassword(ctx context.Context, email string) error {
	u, err := s.repo.UserByEmail(ctx, email)
	if err != nil {
		return nil // generic response
	}
	token, hash := crypto.RandomToken(32)
	reset := &model.PasswordReset{
		UserID:    u.ID,
		TokenHash: hash,
		ExpiresAt: time.Now().UTC().Add(2 * time.Hour),
	}
	if err := s.repo.CreatePasswordReset(ctx, reset); err != nil {
		return err
	}
	link := strings.TrimRight(s.cfg.AppURL, "/") + "/reset-password?token=" + token
	return s.outbox.Enqueue(ctx, s.dbForOutbox(ctx), outbox.Event{
		AggregateType: "user",
		AggregateID:   &u.ID,
		EventType:     outbox.EventEmailRequested,
		Payload: map[string]any{
			"to":       u.Email,
			"template": "password_reset",
			"vars":     map[string]any{"link": link, "name": u.Name},
		},
	})
}

// ResetPassword consumes a reset token and sets a new password.
func (s *Service) ResetPassword(ctx context.Context, token, password string) error {
	if len(password) < 8 {
		return apperr.Invalid("weak_password", "Password must be at least 8 characters")
	}
	reset, err := s.repo.PasswordResetByHash(ctx, crypto.HashToken(token))
	if err != nil {
		return apperr.Invalid("invalid_token", "This reset link is invalid or has expired")
	}
	hash, err := crypto.HashPassword(password)
	if err != nil {
		return err
	}
	if err := s.repo.ConsumePasswordReset(ctx, reset.ID, reset.UserID, hash); err != nil {
		if errors.Is(err, ErrNotFound) {
			return apperr.Invalid("invalid_token", "This reset link is invalid or has expired")
		}
		return err
	}
	return nil
}

// Workspaces lists the caller's workspaces.
func (s *Service) Workspaces(ctx context.Context, userID string) ([]model.WorkspaceDTO, error) {
	rows, err := s.repo.WorkspacesForUser(ctx, userID)
	if err != nil {
		return nil, err
	}
	out := make([]model.WorkspaceDTO, 0, len(rows))
	for _, r := range rows {
		out = append(out, r.DTO())
	}
	return out, nil
}

// PendingInvites lists workspace invitations addressed to an email.
func (s *Service) PendingInvites(ctx context.Context, email string) ([]PendingInvite, error) {
	return s.repo.PendingInvitesForEmail(ctx, email)
}

// AcceptPendingInvites joins the user to any workspaces they were invited to.
func (s *Service) AcceptPendingInvites(ctx context.Context, userID, email string) (int, error) {
	return s.repo.AcceptPendingInvites(ctx, userID, email)
}

func (s *Service) newSession(ctx context.Context, userID, email string) (*Session, error) {
	sid := ids.New()
	token, exp, err := s.signer.Sign(userID, email, sid)
	if err != nil {
		return nil, err
	}
	sess := &model.Session{
		ID:        sid,
		UserID:    userID,
		TokenHash: crypto.HashToken(sid),
		ExpiresAt: exp,
	}
	if err := s.repo.CreateSession(ctx, sess); err != nil {
		return nil, err
	}
	return &Session{Token: token, ExpiresAt: exp}, nil
}

// dbForOutbox exposes the repository's DB handle to enqueue transactional outbox rows.
func (s *Service) dbForOutbox(_ context.Context) *gorm.DB { return s.repo.db }
