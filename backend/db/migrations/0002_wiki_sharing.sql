-- 0002_wiki_sharing.sql — wiki folders, tags, project linking and sharing/visibility.
-- Applied by the embedded migrator (internal/db/migrate.go). The migrator splits
-- statements on trailing semicolons, so every statement ends with a semicolon on its
-- own line and explanatory comments live on their own lines.

-- kind: 'page' | 'folder'
ALTER TABLE wiki_pages ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'page';
ALTER TABLE wiki_pages ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}';
-- visibility: 'workspace' | 'private' | 'team' | 'users'
ALTER TABLE wiki_pages ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'workspace';

CREATE TABLE IF NOT EXISTS wiki_page_shares (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    page_id uuid NOT NULL REFERENCES wiki_pages(id) ON DELETE CASCADE,
    -- subject_type: 'user' | 'team'
    subject_type text NOT NULL,
    subject_id uuid NOT NULL,
    -- access: 'view' | 'edit'
    access text NOT NULL DEFAULT 'view',
    created_by uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS wiki_page_shares_uidx ON wiki_page_shares (page_id, subject_type, subject_id);
CREATE INDEX IF NOT EXISTS wiki_page_shares_page_idx ON wiki_page_shares (page_id);
