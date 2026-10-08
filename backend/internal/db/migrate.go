package db

import (
	"context"
	"fmt"
	"io/fs"
	"sort"
	"strings"

	dbmigrations "github.com/mohammadhprp/issues/db"
	"github.com/mohammadhprp/issues/internal/platform/log"
)

// Migrate applies all pending SQL migrations in lexical order, recording each in
// schema_migrations. Already-applied files are skipped. Each file is applied inside
// a transaction so a failure leaves no partial schema.
func Migrate(ctx context.Context, d *DB) error {
	sqlDB := d.SQL()
	if _, err := sqlDB.ExecContext(ctx, `
		CREATE TABLE IF NOT EXISTS schema_migrations (
			version    text PRIMARY KEY,
			applied_at timestamptz NOT NULL DEFAULT now()
		)`); err != nil {
		return fmt.Errorf("create schema_migrations: %w", err)
	}

	entries, err := fs.Glob(dbmigrations.FS, "migrations/*.sql")
	if err != nil {
		return err
	}
	sort.Strings(entries)

	for _, entry := range entries {
		version := strings.TrimPrefix(entry, "migrations/")

		var exists bool
		if err := sqlDB.QueryRowContext(ctx,
			`SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE version = $1)`, version,
		).Scan(&exists); err != nil {
			return err
		}
		if exists {
			continue
		}

		raw, err := dbmigrations.FS.ReadFile(entry)
		if err != nil {
			return err
		}

		tx, err := sqlDB.BeginTx(ctx, nil)
		if err != nil {
			return err
		}
		for i, stmt := range SplitSQL(string(raw)) {
			if _, err := tx.ExecContext(ctx, stmt); err != nil {
				_ = tx.Rollback()
				preview := stmt
				if len(preview) > 80 {
					preview = preview[:80]
				}
				return fmt.Errorf("apply %s [stmt %d: %s]: %w", version, i, preview, err)
			}
		}
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO schema_migrations (version) VALUES ($1)`, version); err != nil {
			_ = tx.Rollback()
			return err
		}
		if err := tx.Commit(); err != nil {
			return err
		}
		log.With("version", version).Info("migration applied")
	}
	return nil
}

// SplitSQL splits a migration file into individual statements. The migration files
// contain only plain DDL (no dollar-quoted bodies), so a line-oriented split on
// trailing semicolons is sufficient and safe.
func SplitSQL(text string) []string {
	var out []string
	var buf strings.Builder
	for _, line := range strings.Split(text, "\n") {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || strings.HasPrefix(trimmed, "--") {
			continue
		}
		buf.WriteString(line)
		buf.WriteString("\n")
		if strings.HasSuffix(trimmed, ";") {
			stmt := strings.TrimSpace(buf.String())
			stmt = strings.TrimSuffix(stmt, ";")
			if strings.TrimSpace(stmt) != "" {
				out = append(out, stmt)
			}
			buf.Reset()
		}
	}
	if rest := strings.TrimSpace(buf.String()); rest != "" {
		out = append(out, rest)
	}
	return out
}
