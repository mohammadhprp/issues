// Package dbmigrations embeds the SQL migration files so the API binary is self-contained.
package dbmigrations

import "embed"

// FS holds all migration files under migrations/.
//
//go:embed migrations/*.sql
var FS embed.FS
