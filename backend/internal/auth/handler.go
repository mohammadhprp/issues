package auth

import (
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/mohammadhprp/issues/internal/config"
	"github.com/mohammadhprp/issues/internal/platform/httpx"
)

// Handler exposes auth endpoints.
type Handler struct {
	svc *Service
	cfg *config.Config
}

// NewHandler builds the auth handler.
func NewHandler(svc *Service, cfg *config.Config) *Handler {
	return &Handler{svc: svc, cfg: cfg}
}

// Service exposes the underlying service (for middleware construction).
func (h *Handler) Service() *Service { return h.svc }

// Config exposes the config.
func (h *Handler) Config() *config.Config { return h.cfg }

// Routes registers auth endpoints under /auth.
func (h *Handler) Routes(r chi.Router) {
	r.Post("/register", h.Register)
	r.Post("/login", h.Login)
	r.Post("/logout", h.Logout)
	r.Post("/forgot-password", h.ForgotPassword)
	r.Post("/reset-password", h.ResetPassword)
	r.With(RequireAuth(h.svc, h.cfg)).Get("/me", h.Me)
	r.With(RequireAuth(h.svc, h.cfg)).Get("/pending-invites", h.PendingInvites)
	r.With(RequireAuth(h.svc, h.cfg)).Post("/pending-invites/accept", h.AcceptPendingInvites)
}

type registerRequest struct {
	Email    string `json:"email"`
	Name     string `json:"name"`
	Password string `json:"password"`
}

type loginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
	Remember bool   `json:"remember"`
}

type forgotRequest struct {
	Email string `json:"email"`
}

type resetRequest struct {
	Token    string `json:"token"`
	Password string `json:"password"`
}

func (h *Handler) Register(w http.ResponseWriter, r *http.Request) {
	var req registerRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	user, sess, err := h.svc.Register(r.Context(), req.Email, req.Name, req.Password)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	h.setSessionCookie(w, sess)
	workspaces, _ := h.svc.Workspaces(r.Context(), user.ID)
	httpx.JSON(w, http.StatusCreated, map[string]any{"user": user.DTO(), "workspaces": workspaces})
}

func (h *Handler) Login(w http.ResponseWriter, r *http.Request) {
	var req loginRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	user, sess, err := h.svc.Login(r.Context(), req.Email, req.Password)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	h.setSessionCookie(w, sess)
	workspaces, _ := h.svc.Workspaces(r.Context(), user.ID)
	httpx.JSON(w, http.StatusOK, map[string]any{"user": user.DTO(), "workspaces": workspaces})
}

func (h *Handler) Logout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie(h.cfg.SessionCookieName); err == nil {
		_ = h.svc.Logout(r.Context(), c.Value)
	}
	http.SetCookie(w, &http.Cookie{
		Name:     h.cfg.SessionCookieName,
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   h.cfg.CookieSecure(),
		SameSite: http.SameSiteLaxMode,
	})
	httpx.NoContent(w)
}

func (h *Handler) Me(w http.ResponseWriter, r *http.Request) {
	user := MustUser(r.Context())
	workspaces, err := h.svc.Workspaces(r.Context(), user.ID)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"user": user.DTO(), "workspaces": workspaces})
}

func (h *Handler) PendingInvites(w http.ResponseWriter, r *http.Request) {
	user := MustUser(r.Context())
	items, err := h.svc.PendingInvites(r.Context(), user.Email)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"data": items})
}

func (h *Handler) AcceptPendingInvites(w http.ResponseWriter, r *http.Request) {
	user := MustUser(r.Context())
	accepted, err := h.svc.AcceptPendingInvites(r.Context(), user.ID, user.Email)
	if err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"accepted": accepted})
}

func (h *Handler) ForgotPassword(w http.ResponseWriter, r *http.Request) {
	var req forgotRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	_ = h.svc.ForgotPassword(r.Context(), req.Email)
	httpx.JSON(w, http.StatusAccepted, map[string]any{
		"message": "If an account exists for that email, a reset link has been sent.",
	})
}

func (h *Handler) ResetPassword(w http.ResponseWriter, r *http.Request) {
	var req resetRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, r, err)
		return
	}
	if err := h.svc.ResetPassword(r.Context(), req.Token, req.Password); err != nil {
		httpx.Error(w, r, err)
		return
	}
	httpx.NoContent(w)
}

func (h *Handler) setSessionCookie(w http.ResponseWriter, sess *Session) {
	http.SetCookie(w, &http.Cookie{
		Name:     h.cfg.SessionCookieName,
		Value:    sess.Token,
		Path:     "/",
		Expires:  sess.ExpiresAt,
		MaxAge:   int(time.Until(sess.ExpiresAt).Seconds()),
		HttpOnly: true,
		Secure:   h.cfg.CookieSecure(),
		SameSite: http.SameSiteLaxMode,
	})
}
