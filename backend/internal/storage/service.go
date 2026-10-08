package storage

import (
	"context"
	"errors"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/mohammadhprp/issues/internal/config"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/ids"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// MaxUploadBytes is the upload size policy (25 MB).
const MaxUploadBytes int64 = 25 << 20

// Repository is the GORM persistence layer for files and attachments.
type Repository struct {
	db *gorm.DB
}

// NewRepository builds the storage repository.
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// CreateFile inserts a pending file row.
func (r *Repository) CreateFile(ctx context.Context, f *model.File) error {
	return r.db.WithContext(ctx).Create(f).Error
}

// GetFile loads a file by id.
func (r *Repository) GetFile(ctx context.Context, id string) (*model.File, error) {
	var f model.File
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&f).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("file_not_found", "File not found")
	}
	return &f, err
}

// MarkUploaded flags a file as uploaded.
func (r *Repository) MarkUploaded(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Model(&model.File{}).
		Where("id = ?", id).Update("uploaded", true).Error
}

// AttachIssue links a file to an issue, ignoring duplicates. It reports whether a
// new attachment row was created.
func (r *Repository) AttachIssue(ctx context.Context, a *model.IssueAttachment) (bool, error) {
	res := r.db.WithContext(ctx).Clauses(clause.OnConflict{DoNothing: true}).Create(a)
	if res.Error != nil {
		return false, res.Error
	}
	return res.RowsAffected > 0, nil
}

// GetIssue loads an issue to derive its project/workspace context.
func (r *Repository) GetIssue(ctx context.Context, id string) (*model.Issue, error) {
	var i model.Issue
	err := r.db.WithContext(ctx).Where("id = ? AND deleted_at IS NULL", id).Take(&i).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperr.NotFound("issue_not_found", "Issue not found")
	}
	return &i, err
}

// UsersByIDs batch-loads uploader profiles.
func (r *Repository) UsersByIDs(ctx context.Context, userIDs []string) (map[string]model.UserDTO, error) {
	out := map[string]model.UserDTO{}
	if len(userIDs) == 0 {
		return out, nil
	}
	var users []model.User
	if err := r.db.WithContext(ctx).Where("id IN ?", userIDs).Find(&users).Error; err != nil {
		return nil, err
	}
	for i := range users {
		out[users[i].ID] = users[i].DTO()
	}
	return out, nil
}

// ---------------------------------------------------------------- types -----

// PresignInput carries a presign request.
type PresignInput struct {
	Filename    string `json:"filename"`
	MimeType    string `json:"mime_type"`
	Size        int64  `json:"size"`
	EntityType  string `json:"entity_type"`
	EntityID    string `json:"entity_id"`
	ProjectID   string `json:"project_id"`
	WorkspaceID string `json:"workspace_id"`
}

// PresignResult is returned to the client so it can PUT directly to storage.
type PresignResult struct {
	UploadURL string            `json:"upload_url"`
	ObjectKey string            `json:"object_key"`
	FileID    string            `json:"file_id"`
	Headers   map[string]string `json:"headers"`
}

// FileDTO is the API representation of an uploaded file.
type FileDTO struct {
	ID          string         `json:"id"`
	WorkspaceID string         `json:"workspace_id"`
	ProjectID   *string        `json:"project_id"`
	Filename    string         `json:"filename"`
	MimeType    string         `json:"mime_type"`
	SizeBytes   int64          `json:"size_bytes"`
	ObjectKey   string         `json:"object_key"`
	EntityType  *string        `json:"entity_type"`
	EntityID    *string        `json:"entity_id"`
	UploadedBy  *model.UserDTO `json:"uploaded_by"`
	URL         string         `json:"url"`
	Uploaded    bool           `json:"uploaded"`
	CreatedAt   time.Time      `json:"created_at"`
}

// Service implements the storage business rules.
type Service struct {
	repo *Repository
	db   *gorm.DB
	cfg  *config.Config
	s3   *S3
}

// NewService builds the storage service.
func NewService(repo *Repository, db *gorm.DB, cfg *config.Config, s3 *S3) *Service {
	return &Service{repo: repo, db: db, cfg: cfg, s3: s3}
}

// ------------------------------------------------------------------ policy ---

var allowedExactMIME = map[string]bool{
	"application/pdf":              true,
	"application/zip":              true,
	"application/x-zip-compressed": true,
	"application/gzip":             true,
	"application/x-gzip":           true,
	"application/msword":           true,
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document": true,
	"application/vnd.ms-excel": true,
	"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":         true,
	"application/vnd.ms-powerpoint":                                             true,
	"application/vnd.openxmlformats-officedocument.presentationml.presentation": true,
	"application/vnd.oasis.opendocument.text":                                   true,
	"application/vnd.oasis.opendocument.spreadsheet":                            true,
	"application/vnd.oasis.opendocument.presentation":                           true,
}

// AllowedMIME reports whether a MIME type is inside the upload policy: images,
// PDF, text, office documents and archives.
func AllowedMIME(mime string) bool {
	m := strings.ToLower(strings.TrimSpace(mime))
	if i := strings.IndexByte(m, ';'); i >= 0 {
		m = strings.TrimSpace(m[:i])
	}
	switch {
	case strings.HasPrefix(m, "image/"):
		return true
	case strings.HasPrefix(m, "text/"):
		return true
	default:
		return allowedExactMIME[m]
	}
}

// ValidateUpload enforces the filename, MIME and size policy.
func ValidateUpload(filename, mime string, size int64) error {
	if strings.TrimSpace(filename) == "" {
		return apperr.Invalid("invalid_filename", "filename is required")
	}
	if size <= 0 {
		return apperr.Invalid("invalid_size", "size must be greater than zero")
	}
	if size > MaxUploadBytes {
		return apperr.Invalid("file_too_large", "Files may be at most 25 MB")
	}
	if !AllowedMIME(mime) {
		return apperr.Invalid("unsupported_file_type", "This file type is not allowed")
	}
	return nil
}

var unsafeNameChars = regexp.MustCompile(`[^A-Za-z0-9._-]+`)

// SanitizeFilename strips any directory component and unsafe characters so a
// user-supplied name can never influence the object path.
func SanitizeFilename(name string) string {
	name = strings.ReplaceAll(name, "\\", "/")
	name = filepath.Base(name)
	name = unsafeNameChars.ReplaceAllString(name, "-")
	name = strings.Trim(name, ".- ")
	if name == "" || name == "." || name == ".." {
		name = "file"
	}
	if len(name) > 100 {
		ext := filepath.Ext(name)
		if len(ext) > 10 {
			ext = ""
		}
		base := strings.TrimSuffix(name, ext)
		if len(base) > 100-len(ext) {
			base = base[:100-len(ext)]
		}
		name = base + ext
	}
	return name
}

var unsafeSegmentChars = regexp.MustCompile(`[^A-Za-z0-9-]+`)

func safeSegment(s string) string {
	s = unsafeSegmentChars.ReplaceAllString(s, "")
	if s == "" {
		s = "unknown"
	}
	return s
}

// BuildObjectKey builds a deterministic, path-safe object key:
//
//	workspaces/{ws}/projects/{project}/issues/{issue}/{uuid}-{safe-filename}
//
// Project and issue segments are omitted when empty. The user-supplied filename
// only ever contributes a sanitized final segment.
func BuildObjectKey(workspaceID, projectID, issueID, filename string) string {
	var b strings.Builder
	b.WriteString("workspaces/")
	b.WriteString(safeSegment(workspaceID))
	if projectID != "" {
		b.WriteString("/projects/")
		b.WriteString(safeSegment(projectID))
	}
	if issueID != "" {
		b.WriteString("/issues/")
		b.WriteString(safeSegment(issueID))
	}
	b.WriteString("/")
	b.WriteString(ids.New())
	b.WriteString("-")
	b.WriteString(SanitizeFilename(filename))
	return b.String()
}

// ---------------------------------------------------------------- service ----

// IssueContext resolves the project and workspace for an issue.
func (s *Service) IssueContext(ctx context.Context, issueID string) (projectID, workspaceID string, err error) {
	issue, err := s.repo.GetIssue(ctx, issueID)
	if err != nil {
		return "", "", err
	}
	return issue.ProjectID, issue.WorkspaceID, nil
}

// GetFile loads file metadata.
func (s *Service) GetFile(ctx context.Context, id string) (*model.File, error) {
	return s.repo.GetFile(ctx, id)
}

// Presign validates the request, records a pending file and returns a presigned PUT.
func (s *Service) Presign(ctx context.Context, actorID string, in PresignInput) (*PresignResult, error) {
	if in.WorkspaceID == "" {
		return nil, apperr.Invalid("invalid_workspace", "workspace_id is required")
	}
	if !s.s3.Configured() {
		return nil, apperr.Invalid("storage_not_configured", "Object storage is not configured")
	}
	if err := ValidateUpload(in.Filename, in.MimeType, in.Size); err != nil {
		return nil, err
	}
	entityType := strings.TrimSpace(in.EntityType)
	switch entityType {
	case "issue", "wiki_page", "comment":
	case "":
		return nil, apperr.Invalid("invalid_entity_type", "entity_type is required")
	default:
		return nil, apperr.Invalid("invalid_entity_type", "Unsupported entity_type")
	}

	issueID := ""
	if entityType == "issue" {
		issueID = in.EntityID
	}
	objectKey := BuildObjectKey(in.WorkspaceID, in.ProjectID, issueID, in.Filename)

	uploadURL, headers, err := s.s3.PresignPut(ctx, objectKey, in.MimeType, UploadURLTTL)
	if err != nil {
		return nil, err
	}

	file := &model.File{
		WorkspaceID:      in.WorkspaceID,
		ObjectKey:        objectKey,
		OriginalFilename: filepath.Base(strings.ReplaceAll(in.Filename, "\\", "/")),
		MimeType:         in.MimeType,
		SizeBytes:        in.Size,
		UploaderID:       &actorID,
		Uploaded:         false,
	}
	if in.ProjectID != "" {
		file.ProjectID = &in.ProjectID
	}
	if entityType != "" {
		file.EntityType = &entityType
	}
	if in.EntityID != "" {
		file.EntityID = &in.EntityID
	}
	if err := s.repo.CreateFile(ctx, file); err != nil {
		return nil, err
	}
	return &PresignResult{
		UploadURL: uploadURL, ObjectKey: objectKey, FileID: file.ID, Headers: headers,
	}, nil
}

// Complete marks a file uploaded and attaches it to an issue when applicable.
func (s *Service) Complete(ctx context.Context, actorID, fileID string) (*FileDTO, error) {
	file, err := s.repo.GetFile(ctx, fileID)
	if err != nil {
		return nil, err
	}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&model.File{}).Where("id = ?", file.ID).Update("uploaded", true).Error; err != nil {
			return err
		}
		if file.EntityType != nil && *file.EntityType == "issue" && file.EntityID != nil {
			att := &model.IssueAttachment{
				IssueID: *file.EntityID, FileID: file.ID, CreatedBy: &actorID,
			}
			if err := tx.Clauses(clause.OnConflict{DoNothing: true}).Create(att).Error; err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	file.Uploaded = true
	return s.fileDTO(ctx, file), nil
}

// DownloadURL returns a short-lived presigned GET URL for a file.
func (s *Service) DownloadURL(ctx context.Context, fileID string) (string, error) {
	file, err := s.repo.GetFile(ctx, fileID)
	if err != nil {
		return "", err
	}
	return s.PresignedGetURL(ctx, file.ObjectKey)
}

// PresignedGetURL is the S3-backed convenience other handlers use to build a
// short-lived presigned GET URL for an object key.
func (s *Service) PresignedGetURL(ctx context.Context, objectKey string) (string, error) {
	if !s.s3.Configured() {
		return "", apperr.Invalid("storage_not_configured", "Object storage is not configured")
	}
	return s.s3.PresignGet(ctx, objectKey, DownloadURLTTL)
}

func (s *Service) fileDTO(ctx context.Context, f *model.File) *FileDTO {
	dto := &FileDTO{
		ID: f.ID, WorkspaceID: f.WorkspaceID, ProjectID: f.ProjectID,
		Filename: f.OriginalFilename, MimeType: f.MimeType, SizeBytes: f.SizeBytes,
		ObjectKey: f.ObjectKey, EntityType: f.EntityType, EntityID: f.EntityID,
		URL: "/api/v1/files/" + f.ID + "/download", Uploaded: f.Uploaded, CreatedAt: f.CreatedAt,
	}
	if f.UploaderID != nil {
		if users, err := s.repo.UsersByIDs(ctx, []string{*f.UploaderID}); err == nil {
			if u, ok := users[*f.UploaderID]; ok {
				uu := u
				dto.UploadedBy = &uu
			}
		}
	}
	return dto
}
