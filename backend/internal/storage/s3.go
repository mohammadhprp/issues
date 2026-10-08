// Package storage implements S3-compatible presigned uploads and file metadata:
// validate the request, generate a presigned PUT for a deterministic object key,
// record the file row, and later confirm the upload and attach it to an entity.
package storage

import (
	"context"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/mohammadhprp/issues/internal/config"
)

// UploadURLTTL is the lifetime of a presigned PUT URL.
const UploadURLTTL = 15 * time.Minute

// DownloadURLTTL is the lifetime of a presigned GET URL.
const DownloadURLTTL = 5 * time.Minute

// S3 wraps an S3-compatible client and presigner. A nil or unconfigured S3 is a
// valid state; callers must check Configured before use.
type S3 struct {
	client     *s3.Client
	presigner  *s3.PresignClient
	bucket     string
	configured bool
}

// NewS3 builds the S3 client from config. It returns an unconfigured client
// (without error) when S3 settings are absent so the API can boot without storage.
func NewS3(ctx context.Context, cfg *config.Config) (*S3, error) {
	if cfg == nil || (cfg.S3Endpoint == "" && cfg.S3AccessKey == "") {
		return &S3{}, nil
	}
	region := cfg.S3Region
	if region == "" {
		region = "us-east-1"
	}
	opts := []func(*awsconfig.LoadOptions) error{awsconfig.WithRegion(region)}
	if cfg.S3AccessKey != "" {
		opts = append(opts, awsconfig.WithCredentialsProvider(
			credentials.NewStaticCredentialsProvider(cfg.S3AccessKey, cfg.S3SecretKey, "")))
	} else {
		opts = append(opts, awsconfig.WithCredentialsProvider(aws.AnonymousCredentials{}))
	}
	awsCfg, err := awsconfig.LoadDefaultConfig(ctx, opts...)
	if err != nil {
		return nil, err
	}
	client := s3.NewFromConfig(awsCfg, func(o *s3.Options) {
		o.UsePathStyle = cfg.S3ForcePathStyle
		if cfg.S3Endpoint != "" {
			o.BaseEndpoint = aws.String(cfg.S3Endpoint)
		}
	})
	// Presigned URLs must be reachable by the browser, which usually cannot
	// resolve the internal service name. Sign with a public endpoint when set.
	presignClient := client
	if cfg.S3PublicEndpoint != "" && cfg.S3PublicEndpoint != cfg.S3Endpoint {
		presignClient = s3.NewFromConfig(awsCfg, func(o *s3.Options) {
			o.UsePathStyle = cfg.S3ForcePathStyle
			o.BaseEndpoint = aws.String(cfg.S3PublicEndpoint)
		})
	}
	return &S3{
		client:     client,
		presigner:  s3.NewPresignClient(presignClient),
		bucket:     cfg.S3Bucket,
		configured: true,
	}, nil
}

// Configured reports whether S3 settings were supplied.
func (s *S3) Configured() bool { return s != nil && s.configured }

// PresignPut returns a presigned PUT URL and the headers the client must send.
func (s *S3) PresignPut(ctx context.Context, key, contentType string, expires time.Duration) (string, map[string]string, error) {
	in := &s3.PutObjectInput{Bucket: aws.String(s.bucket), Key: aws.String(key)}
	if contentType != "" {
		in.ContentType = aws.String(contentType)
	}
	req, err := s.presigner.PresignPutObject(ctx, in, func(o *s3.PresignOptions) { o.Expires = expires })
	if err != nil {
		return "", nil, err
	}
	headers := map[string]string{}
	if contentType != "" {
		headers["Content-Type"] = contentType
	}
	return req.URL, headers, nil
}

// DeleteObject removes an object from the bucket. It is a no-op when storage is
// not configured.
func (s *S3) DeleteObject(ctx context.Context, key string) error {
	if !s.Configured() {
		return nil
	}
	_, err := s.client.DeleteObject(ctx, &s3.DeleteObjectInput{Bucket: aws.String(s.bucket), Key: aws.String(key)})
	return err
}

// PresignGet returns a presigned GET URL for an object key.
func (s *S3) PresignGet(ctx context.Context, key string, expires time.Duration) (string, error) {
	req, err := s.presigner.PresignGetObject(ctx,
		&s3.GetObjectInput{Bucket: aws.String(s.bucket), Key: aws.String(key)},
		func(o *s3.PresignOptions) { o.Expires = expires })
	if err != nil {
		return "", err
	}
	return req.URL, nil
}
