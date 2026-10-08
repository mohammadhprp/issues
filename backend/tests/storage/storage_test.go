package storage_test

import (
	"strings"
	"testing"

	"github.com/mohammadhprp/issues/internal/storage"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestAllowedMIME(t *testing.T) {
	allowed := []string{
		"image/png", "image/jpeg", "image/svg+xml",
		"application/pdf", "application/zip", "application/x-zip-compressed",
		"application/gzip",
		"text/plain", "text/csv", "text/markdown; charset=utf-8",
		"application/msword",
		"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
		"application/vnd.ms-excel",
		"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
		"application/vnd.ms-powerpoint",
		"application/vnd.openxmlformats-officedocument.presentationml.presentation",
	}
	for _, m := range allowed {
		assert.Truef(t, storage.AllowedMIME(m), "expected %q allowed", m)
	}
	denied := []string{
		"", "application/octet-stream", "application/x-msdownload",
		"application/x-executable", "application/json", "video/mp4",
	}
	for _, m := range denied {
		assert.Falsef(t, storage.AllowedMIME(m), "expected %q denied", m)
	}
}

func TestValidateUpload(t *testing.T) {
	require.NoError(t, storage.ValidateUpload("report.pdf", "application/pdf", 1024))
	require.NoError(t, storage.ValidateUpload("photo.png", "image/png", storage.MaxUploadBytes))

	require.Error(t, storage.ValidateUpload("", "image/png", 10))
	require.Error(t, storage.ValidateUpload("x", "image/png", 0))
	require.Error(t, storage.ValidateUpload("x", "image/png", -1))
	require.Error(t, storage.ValidateUpload("big.zip", "application/zip", storage.MaxUploadBytes+1))
	require.Error(t, storage.ValidateUpload("evil.exe", "application/x-msdownload", 10))
}

func TestSanitizeFilename(t *testing.T) {
	assert.Equal(t, "passwd", storage.SanitizeFilename("../../etc/passwd"))
	assert.Equal(t, "evil.exe", storage.SanitizeFilename(`..\..\evil.exe`))
	assert.Equal(t, "a-b.txt", storage.SanitizeFilename("a b.txt"))
	assert.Equal(t, "a-b.txt", storage.SanitizeFilename("dir/a b.txt"))
	assert.Equal(t, "file", storage.SanitizeFilename("..."))
	assert.Equal(t, "file", storage.SanitizeFilename(""))
}

func TestBuildObjectKeyPathSafety(t *testing.T) {
	key := storage.BuildObjectKey("ws1", "proj1", "issue1", "../../etc/passwd")
	assert.True(t, strings.HasPrefix(key, "workspaces/ws1/projects/proj1/issues/issue1/"), "key=%s", key)
	assert.NotContains(t, key, "..")
	assert.NotContains(t, key, "//")
	assert.False(t, strings.Contains(key, "/etc/"))
	assert.True(t, strings.HasSuffix(key, "-passwd"), "key=%s", key)

	// A user-supplied absolute path cannot escape its prefix.
	key = storage.BuildObjectKey("ws", "", "", "/etc/shadow")
	assert.True(t, strings.HasPrefix(key, "workspaces/ws/"), "key=%s", key)
	assert.NotContains(t, key, "/etc/")

	// Unsafe workspace/project/issue segments are stripped too.
	key = storage.BuildObjectKey("../../w", "p/1", "i/1", "x.png")
	assert.True(t, strings.HasPrefix(key, "workspaces/w/projects/p1/issues/i1/"), "key=%s", key)
	assert.NotContains(t, key, "..")
}

func TestBuildObjectKeyOmitsEmptySegmentsAndIsUnique(t *testing.T) {
	k1 := storage.BuildObjectKey("ws", "", "", "note.txt")
	k2 := storage.BuildObjectKey("ws", "", "", "note.txt")
	assert.True(t, strings.HasPrefix(k1, "workspaces/ws/"))
	assert.NotContains(t, k1, "/projects/")
	assert.NotContains(t, k1, "/issues/")
	assert.NotEqual(t, k1, k2, "each upload must get a unique uuid prefix")
}
