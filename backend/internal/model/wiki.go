package model

import (
	"database/sql/driver"
	"fmt"
	"strings"
	"time"

	"github.com/mohammadhprp/issues/internal/platform/ids"
	"gorm.io/gorm"
)

// StringArray maps a PostgreSQL text[] column. pgx's database/sql driver does not
// decode arrays into a plain []string, so this type implements driver.Valuer and
// sql.Scanner using the standard text array literal format.
type StringArray []string

// Value encodes the slice as a PostgreSQL array literal. A nil slice becomes '{}' so
// the NOT NULL column default is never violated.
func (a StringArray) Value() (driver.Value, error) {
	if len(a) == 0 {
		return "{}", nil
	}
	var b strings.Builder
	b.WriteByte('{')
	for i, e := range a {
		if i > 0 {
			b.WriteByte(',')
		}
		b.WriteByte('"')
		b.WriteString(strings.NewReplacer(`\`, `\\`, `"`, `\"`).Replace(e))
		b.WriteByte('"')
	}
	b.WriteByte('}')
	return b.String(), nil
}

// Scan decodes a PostgreSQL array literal into the slice. A NULL or empty array yields
// a non-nil empty slice so JSON output is always an array.
func (a *StringArray) Scan(src any) error {
	var s string
	switch v := src.(type) {
	case nil:
		*a = StringArray{}
		return nil
	case string:
		s = v
	case []byte:
		s = string(v)
	default:
		return fmt.Errorf("unsupported scan type %T into StringArray", src)
	}
	return a.parse(s)
}

func (a *StringArray) parse(s string) error {
	if s == "" || s == "{}" {
		*a = StringArray{}
		return nil
	}
	if len(s) < 2 || s[0] != '{' || s[len(s)-1] != '}' {
		return fmt.Errorf("invalid array literal %q", s)
	}
	inner := s[1 : len(s)-1]

	out := StringArray{}
	var cur strings.Builder
	has := false
	inQuotes := false
	escaped := false
	for i := 0; i < len(inner); i++ {
		c := inner[i]
		if escaped {
			cur.WriteByte(c)
			escaped = false
			continue
		}
		if inQuotes {
			switch c {
			case '\\':
				escaped = true
			case '"':
				inQuotes = false
			default:
				cur.WriteByte(c)
			}
			continue
		}
		switch c {
		case '"':
			inQuotes = true
			has = true
		case '\\':
			escaped = true
			has = true
		case ',':
			out = append(out, cur.String())
			cur.Reset()
			has = false
		default:
			cur.WriteByte(c)
			has = true
		}
	}
	if has {
		out = append(out, cur.String())
	}
	*a = out
	return nil
}

func miniStringArrayPool() StringArray { return StringArray{} }

// WikiPage is a documentation page or folder. project_id NULL means a workspace-level
// page. kind is 'page' or 'folder'; folders have no body.
type WikiPage struct {
	Base
	WorkspaceID  string      `gorm:"column:workspace_id;type:uuid;not null" json:"workspace_id"`
	ProjectID    *string     `gorm:"column:project_id;type:uuid" json:"project_id"`
	ParentID     *string     `gorm:"column:parent_id;type:uuid" json:"parent_id"`
	Title        string      `gorm:"column:title;not null" json:"title"`
	Icon         *string     `gorm:"column:icon" json:"icon"`
	Body         *string     `gorm:"column:body" json:"body"`
	BodyText     *string     `gorm:"column:body_text" json:"-"`
	Position     float64     `gorm:"column:position;not null;default:1000" json:"position"`
	AuthorID     *string     `gorm:"column:author_id;type:uuid" json:"author_id"`
	LastEditorID *string     `gorm:"column:last_editor_id;type:uuid" json:"last_editor_id"`
	IsPublished  bool        `gorm:"column:is_published;not null;default:true" json:"is_published"`
	Kind         string      `gorm:"column:kind;type:text;not null;default:'page'" json:"kind"`
	Tags         StringArray `gorm:"column:tags;type:text[];not null;default:'{}'" json:"tags"`
	Visibility   string      `gorm:"column:visibility;type:text;not null;default:'workspace'" json:"visibility"`
	DeletedAt    *time.Time  `gorm:"column:deleted_at" json:"deleted_at"`
}

// TableName pins the table name.
func (WikiPage) TableName() string { return "wiki_pages" }

// WikiPageShare grants a user or team access to a wiki page. The table has no
// updated_at column, so it does not embed Base.
type WikiPageShare struct {
	ID          string    `gorm:"column:id;type:uuid;primaryKey" json:"id"`
	PageID      string    `gorm:"column:page_id;type:uuid;not null" json:"page_id"`
	SubjectType string    `gorm:"column:subject_type;type:text;not null" json:"subject_type"`
	SubjectID   string    `gorm:"column:subject_id;type:uuid;not null" json:"subject_id"`
	Access      string    `gorm:"column:access;type:text;not null;default:'view'" json:"access"`
	CreatedBy   *string   `gorm:"column:created_by;type:uuid" json:"created_by"`
	CreatedAt   time.Time `gorm:"column:created_at;autoCreateTime" json:"created_at"`
}

// BeforeCreate assigns a UUID when the caller did not set one.
func (s *WikiPageShare) BeforeCreate(tx *gorm.DB) error {
	if s.ID == "" {
		s.ID = ids.New()
	}
	return nil
}

// TableName pins the table name.
func (WikiPageShare) TableName() string { return "wiki_page_shares" }
