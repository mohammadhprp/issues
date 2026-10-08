package main

import (
	"context"

	"github.com/go-chi/chi/v5"

	"github.com/mohammadhprp/issues/internal/activity"
	"github.com/mohammadhprp/issues/internal/config"
	"github.com/mohammadhprp/issues/internal/db"
	"github.com/mohammadhprp/issues/internal/integration"
	"github.com/mohammadhprp/issues/internal/issue"
	"github.com/mohammadhprp/issues/internal/notification"
	"github.com/mohammadhprp/issues/internal/outbox"
	"github.com/mohammadhprp/issues/internal/project"
	"github.com/mohammadhprp/issues/internal/rbac"
	"github.com/mohammadhprp/issues/internal/report"
	"github.com/mohammadhprp/issues/internal/search"
	"github.com/mohammadhprp/issues/internal/sprint"
	"github.com/mohammadhprp/issues/internal/storage"
	"github.com/mohammadhprp/issues/internal/team"
	"github.com/mohammadhprp/issues/internal/wiki"
)

// registerDomains returns the authenticated and public route registrars for all
// domain handlers. Each returned function is called with the router already
// wrapped in auth (ExtraRoutes) or without auth (PublicRoutes).
func registerDomains(
	ctx context.Context,
	database *db.DB,
	cfg *config.Config,
	checker *rbac.Checker,
	enqueuer *outbox.Enqueuer,
) (extra []func(chi.Router), public []func(chi.Router)) {
	g := database.G
	rec := activity.NewRecorder()

	// Teams.
	teamHandler := team.NewHandler(team.NewService(team.NewRepository(g), g, rec), checker)
	// Projects (statuses, labels, members).
	projectHandler := project.NewHandler(project.NewService(project.NewRepository(g), g, rec), checker)
	// Issues + board.
	issueHandler := issue.NewHandler(issue.NewService(issue.NewRepository(g), g, rec, enqueuer), checker)
	// Sprints.
	sprintHandler := sprint.NewHandler(sprint.NewService(sprint.NewRepository(g), g, rec, enqueuer), checker)
	// Wiki.
	wikiHandler := wiki.NewHandler(wiki.NewService(wiki.NewRepository(g), g, rec), checker)
	// Global + wiki search.
	searchHandler := search.NewHandler(search.NewService(g), checker)
	// Reports.
	reportHandler := report.NewHandler(report.NewService(report.NewRepository(g)), checker)
	// Notifications + SMTP.
	notificationHandler := notification.NewHandler(notification.NewService(notification.NewRepository(g), g, cfg), checker)
	// Storage (S3). A nil client means storage is not configured; endpoints then
	// return a clear error instead of using the SDK.
	s3, _ := storage.NewS3(ctx, cfg)
	storageHandler := storage.NewHandler(storage.NewService(storage.NewRepository(g), g, cfg, s3), checker)
	// GitHub / GitLab integrations.
	integrationHandler := integration.NewHandler(integration.NewService(integration.NewRepository(g), g, cfg), checker)

	extra = append(extra,
		func(r chi.Router) { teamHandler.Routes(r) },
		func(r chi.Router) { projectHandler.Routes(r) },
		func(r chi.Router) { issueHandler.Routes(r) },
		func(r chi.Router) { issueHandler.ProjectRoutes(r) },
		func(r chi.Router) { sprintHandler.Routes(r) },
		func(r chi.Router) { wikiHandler.Routes(r) },
		func(r chi.Router) { searchHandler.Routes(r) },
		func(r chi.Router) { reportHandler.Routes(r) },
		func(r chi.Router) { notificationHandler.Routes(r) },
		func(r chi.Router) { storageHandler.Routes(r) },
		func(r chi.Router) { integrationHandler.Routes(r) },
	)

	// Public webhook endpoints (signature-verified inside the handler).
	public = append(public,
		func(r chi.Router) { integrationHandler.PublicRoutes(r) },
	)
	return extra, public
}

// registerWorkerHandlers wires outbox event handlers for notifications and
// integrations. The services are stateless wrappers, so constructing them here is
// independent of the HTTP wiring.
func registerWorkerHandlers(cfg *config.Config, w *outbox.Worker, database *db.DB) {
	notification.NewService(notification.NewRepository(database.G), database.G, cfg).RegisterOutboxHandlers(w)
	integration.NewService(integration.NewRepository(database.G), database.G, cfg).RegisterOutboxHandlers(w)
}
