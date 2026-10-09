// Command api runs the Issues backend. Usage:
//
//	api [serve|worker|migrate|seed]
//
// The default command is serve. serve also runs an embedded worker unless
// WORKER_ENABLED is false.
package main

import (
	"context"
	"errors"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/mohammadhprp/issues/internal/admin"
	"github.com/mohammadhprp/issues/internal/auth"
	"github.com/mohammadhprp/issues/internal/config"
	"github.com/mohammadhprp/issues/internal/db"
	"github.com/mohammadhprp/issues/internal/outbox"
	"github.com/mohammadhprp/issues/internal/platform/log"
	"github.com/mohammadhprp/issues/internal/rbac"
	"github.com/mohammadhprp/issues/internal/seed"
	"github.com/mohammadhprp/issues/internal/server"
	"github.com/mohammadhprp/issues/internal/settings"
	"github.com/mohammadhprp/issues/internal/storage"
	"github.com/mohammadhprp/issues/internal/workspace"
)

func main() {
	command := "serve"
	if len(os.Args) > 1 && os.Args[1] != "" {
		command = os.Args[1]
	}

	cfg, err := config.Load()
	if err != nil {
		log.Info("configuration error: " + err.Error())
		os.Exit(1)
	}
	log.Init(os.Getenv("LOG_LEVEL"), cfg.IsProduction())
	log.Info("starting issues", "command", command, "env", cfg.AppEnv)

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	database, err := db.Open(ctx, cfg.DatabaseURL, os.Getenv("GORM_DEBUG") == "true", cfg.IsProduction())
	if err != nil {
		log.Error("database connection failed", "error", err)
		os.Exit(1)
	}
	defer database.Close()

	if err := db.Migrate(ctx, database); err != nil {
		log.Error("migration failed", "error", err)
		os.Exit(1)
	}

	// Promote any accounts listed in SUPER_ADMIN_EMAILS. Idempotent and additive:
	// removing an email from the list never demotes an existing super admin.
	if err := syncSuperAdmins(ctx, cfg, database); err != nil {
		log.Warn("could not sync super admins from SUPER_ADMIN_EMAILS", "error", err)
	}

	switch command {
	case "migrate":
		log.Info("migrations complete")
		return
	case "seed":
		if err := seed.Run(ctx, database.G); err != nil {
			log.Error("seed failed", "error", err)
			os.Exit(1)
		}
		log.Info("seed complete")
		return
	case "worker":
		worker := wireWorker(cfg, database)
		worker.Run(ctx)
		return
	default:
		runServer(ctx, cfg, database)
	}
}

func runServer(ctx context.Context, cfg *config.Config, database *db.DB) {
	deps := wire(ctx, cfg, database)

	worker := wireWorker(cfg, database)
	if cfg.WorkerEnabled {
		go worker.Run(ctx)
	}

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           server.NewRouter(deps),
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	go func() {
		log.Info("http server listening", "port", cfg.Port)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Error("http server error", "error", err)
			os.Exit(1)
		}
	}()

	<-ctx.Done()
	log.Info("shutting down")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Error("graceful shutdown failed", "error", err)
	}
}

// wire constructs all services and handlers.
func wire(ctx context.Context, cfg *config.Config, database *db.DB) server.Deps {
	checker := rbac.NewChecker(database.G)
	enqueuer := outbox.NewEnqueuer()
	settingsSvc := settings.New(database.G, cfg)

	authRepo := auth.NewRepository(database.G)
	authSvc := auth.NewService(authRepo, cfg, enqueuer, settingsSvc)
	authHandler := auth.NewHandler(authSvc, cfg)

	wsRepo := workspace.NewRepository(database.G)
	s3, _ := storage.NewS3(ctx, cfg)
	wsSvc := workspace.NewService(wsRepo, database.G, cfg, enqueuer, settingsSvc, s3)
	wsHandler := workspace.NewHandler(wsSvc, checker)

	adminSvc := admin.NewService(admin.NewRepository(database.G), settingsSvc, wsSvc)
	adminHandler := admin.NewHandler(adminSvc)

	deps := server.Deps{
		DB:        database,
		Cfg:       cfg,
		Auth:      authHandler,
		Workspace: wsHandler,
	}
	deps.ExtraRoutes, deps.PublicRoutes = registerDomains(ctx, database, cfg, checker, enqueuer)
	deps.ExtraRoutes = append(deps.ExtraRoutes, func(r chi.Router) { adminHandler.Routes(r) })
	deps.PublicRoutes = append(deps.PublicRoutes, func(r chi.Router) { adminHandler.PublicRoutes(r) })
	return deps
}

// syncSuperAdmins grants super-admin access to accounts listed in SUPER_ADMIN_EMAILS.
func syncSuperAdmins(ctx context.Context, cfg *config.Config, database *db.DB) error {
	if len(cfg.SuperAdminEmails) == 0 {
		return nil
	}
	n, err := admin.NewRepository(database.G).SyncSuperAdmins(ctx, cfg.SuperAdminEmails)
	if err != nil {
		return err
	}
	if n > 0 {
		log.Info("granted super admin access", "count", n)
	}
	return nil
}

// wireWorker constructs the outbox worker and registers handlers.
func wireWorker(cfg *config.Config, database *db.DB) *outbox.Worker {
	worker := outbox.NewWorker(database)
	registerWorkerHandlers(cfg, worker, database)
	return worker
}

func portFromEnv(def int) int {
	if v := os.Getenv("PORT"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return def
}
