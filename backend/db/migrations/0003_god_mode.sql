-- 0003_god_mode.sql — platform super admins and runtime platform settings.
-- Applied by the embedded migrator (internal/db/migrate.go). Every statement ends
-- with a semicolon on its own line.

ALTER TABLE users ADD COLUMN IF NOT EXISTS is_super_admin boolean NOT NULL DEFAULT false;

-- Key/value settings edited from the super-admin panel. A missing row means the
-- value comes from the environment default (see internal/settings).
CREATE TABLE IF NOT EXISTS platform_settings (
    key        text PRIMARY KEY,
    value      jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    updated_by uuid NULL REFERENCES users(id) ON DELETE SET NULL
);
