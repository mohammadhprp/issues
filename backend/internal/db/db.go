// Package db owns the GORM connection, transactions and health checks.
//
// Schema is defined by the SQL migrations in db/migrations (the single source of
// truth). GORM is used for all data access and never runs AutoMigrate.
package db

import (
	"context"
	"database/sql"
	"fmt"
	"time"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	gormlogger "gorm.io/gorm/logger"
)

// DB wraps the GORM handle and the underlying *sql.DB (for pooling and health).
type DB struct {
	G     *gorm.DB
	sqlDB *sql.DB
}

// Open connects to PostgreSQL via GORM and verifies connectivity.
func Open(ctx context.Context, url string, debug bool, production bool) (*DB, error) {
	level := gormlogger.Warn
	if debug {
		level = gormlogger.Info
	}
	if production {
		level = gormlogger.Error
	}

	g, err := gorm.Open(postgres.Open(url), &gorm.Config{
		Logger:                 gormlogger.Default.LogMode(level),
		NowFunc:                func() time.Time { return time.Now().UTC() },
		SkipDefaultTransaction: true,
		TranslateError:         true,
	})
	if err != nil {
		return nil, fmt.Errorf("open gorm: %w", err)
	}

	sqlDB, err := g.DB()
	if err != nil {
		return nil, err
	}
	sqlDB.SetMaxOpenConns(25)
	sqlDB.SetMaxIdleConns(5)
	sqlDB.SetConnMaxLifetime(time.Hour)
	sqlDB.SetConnMaxIdleTime(30 * time.Minute)

	pingCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if err := sqlDB.PingContext(pingCtx); err != nil {
		return nil, fmt.Errorf("ping: %w", err)
	}
	return &DB{G: g, sqlDB: sqlDB}, nil
}

// Close releases the connection pool.
func (d *DB) Close() {
	if d.sqlDB != nil {
		_ = d.sqlDB.Close()
	}
}

// Ping verifies database reachability.
func (d *DB) Ping(ctx context.Context) error {
	if d.sqlDB == nil {
		return fmt.Errorf("no database")
	}
	return d.sqlDB.PingContext(ctx)
}

// SQL exposes the underlying *sql.DB.
func (d *DB) SQL() *sql.DB { return d.sqlDB }

// Tx runs fn inside a transaction.
func (d *DB) Tx(ctx context.Context, fn func(tx *gorm.DB) error) error {
	return d.G.WithContext(ctx).Transaction(fn)
}

// Direct is the base handle (no transaction).
func (d *DB) Direct() *gorm.DB { return d.G }

// IsUniqueViolation reports whether err is a unique-constraint violation.
func IsUniqueViolation(err error) bool {
	return err != nil && (gormErrf(err, "23505") || containsAny(err.Error(), "duplicate key value", "unique constraint", "already exists"))
}

// IsForeignKeyViolation reports whether err is a foreign-key violation.
func IsForeignKeyViolation(err error) bool {
	return err != nil && (gormErrf(err, "23503") || containsAny(err.Error(), "foreign key constraint"))
}

func containsAny(s string, subs ...string) bool {
	for _, sub := range subs {
		if len(sub) > 0 && contains(s, sub) {
			return true
		}
	}
	return false
}

func contains(s, sub string) bool {
	return len(s) >= len(sub) && indexOf(s, sub) >= 0
}

func indexOf(s, sub string) int {
	for i := 0; i+len(sub) <= len(s); i++ {
		if s[i:i+len(sub)] == sub {
			return i
		}
	}
	return -1
}

func gormErrf(err error, code string) bool {
	type sqlStater interface{ SQLState() string }
	if e, ok := err.(sqlStater); ok {
		return e.SQLState() == code
	}
	return false
}
