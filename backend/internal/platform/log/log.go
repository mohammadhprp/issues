// Package log provides structured JSON logging.
package log

import (
	"log/slog"
	"os"
	"strings"
)

// Logger is the process-wide structured logger.
var Logger *slog.Logger

// Init configures the global logger.
func Init(level string, production bool) {
	var lvl slog.Level
	switch strings.ToLower(level) {
	case "debug":
		lvl = slog.LevelDebug
	case "warn":
		lvl = slog.LevelWarn
	case "error":
		lvl = slog.LevelError
	default:
		lvl = slog.LevelInfo
	}
	opts := &slog.HandlerOptions{Level: lvl}
	var h slog.Handler
	if production {
		h = slog.NewJSONHandler(os.Stdout, opts)
	} else {
		h = slog.NewTextHandler(os.Stdout, opts)
	}
	Logger = slog.New(h)
	slog.SetDefault(Logger)
}

// With returns a logger with additional structured attributes.
func With(args ...any) *slog.Logger {
	if Logger == nil {
		Init("info", false)
	}
	return Logger.With(args...)
}

// Info logs at info level with structured attributes.
func Info(msg string, args ...any) { With().Info(msg, args...) }

// Warn logs at warn level with structured attributes.
func Warn(msg string, args ...any) { With().Warn(msg, args...) }

// Error logs at error level with structured attributes.
func Error(msg string, args ...any) { With().Error(msg, args...) }

// Debug logs at debug level with structured attributes.
func Debug(msg string, args ...any) { With().Debug(msg, args...) }
