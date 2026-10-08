// Package outbox implements the transactional outbox pattern and a PostgreSQL-backed
// worker. Domain mutations enqueue events inside their transaction; the worker claims
// and processes them asynchronously so nothing expensive runs inside a DB transaction
// or inside a webhook HTTP response.
package outbox

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/mohammadhprp/issues/internal/db"
	"github.com/mohammadhprp/issues/internal/model"
	"github.com/mohammadhprp/issues/internal/platform/log"
	"gorm.io/datatypes"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// Event types processed by the worker.
const (
	EventNotificationRequested = "notification.requested"
	EventEmailRequested        = "email.requested"
	EventIntegrationSync       = "integration.sync"
	EventSprintSnapshot        = "sprint.snapshot"
	EventWebhookReceived       = "webhook.received"
)

// Event is an outbox entry.
type Event struct {
	AggregateType string
	AggregateID   *string
	EventType     string
	Payload       map[string]any
}

// EnqueueTx writes an outbox event inside the caller's transaction.
func EnqueueTx(ctx context.Context, tx *gorm.DB, ev Event) error {
	payload := datatypes.JSON([]byte("{}"))
	if ev.Payload != nil {
		if b, err := json.Marshal(ev.Payload); err == nil {
			payload = datatypes.JSON(b)
		}
	}
	row := model.OutboxEvent{
		AggregateType: ev.AggregateType,
		AggregateID:   ev.AggregateID,
		EventType:     ev.EventType,
		Payload:       payload,
		AvailableAt:   time.Now().UTC(),
	}
	return tx.WithContext(ctx).Create(&row).Error
}

// Enqueuer is a stateful convenience wrapper.
type Enqueuer struct{}

// NewEnqueuer returns an enqueuer.
func NewEnqueuer() *Enqueuer { return &Enqueuer{} }

// Enqueue persists ev using tx.
func (e *Enqueuer) Enqueue(ctx context.Context, tx *gorm.DB, ev Event) error {
	return EnqueueTx(ctx, tx, ev)
}

// Handler processes one outbox event type.
type Handler func(ctx context.Context, payload map[string]any) error

// Worker polls the outbox and dispatches events to registered handlers.
type Worker struct {
	db         *db.DB
	handlers   map[string]Handler
	pollEvery  time.Duration
	batchSize  int
	maxAttempt int
	instanceID string
}

// NewWorker creates a worker with default polling parameters.
func NewWorker(database *db.DB) *Worker {
	return &Worker{
		db:         database,
		handlers:   map[string]Handler{},
		pollEvery:  2 * time.Second,
		batchSize:  25,
		maxAttempt: 8,
		instanceID: fmt.Sprintf("worker-%d", time.Now().UnixNano()),
	}
}

// Handle registers a handler for an event type. Safe to call during setup only.
func (w *Worker) Handle(eventType string, h Handler) { w.handlers[eventType] = h }

// Run polls until ctx is cancelled. Run it in its own goroutine.
func (w *Worker) Run(ctx context.Context) {
	log.With("instance", w.instanceID).Info("outbox worker started")
	ticker := time.NewTicker(w.pollEvery)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			log.Info("outbox worker stopped")
			return
		case <-ticker.C:
			if n, err := w.drain(ctx); err != nil {
				log.With("error", err).Error("outbox drain failed")
			} else if n > 0 {
				log.With("processed", n).Debug("outbox batch processed")
			}
		}
	}
}

func (w *Worker) drain(ctx context.Context) (int, error) {
	processed := 0
	for {
		n, err := w.claimAndProcess(ctx)
		if err != nil {
			return processed, err
		}
		processed += n
		if n < w.batchSize {
			return processed, nil
		}
	}
}

func (w *Worker) claimAndProcess(ctx context.Context) (int, error) {
	var claimed []model.OutboxEvent
	err := w.db.Tx(ctx, func(tx *gorm.DB) error {
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE", Options: "SKIP LOCKED"}).
			Where("processed_at IS NULL AND available_at <= now()").
			Order("available_at").
			Limit(w.batchSize).
			Find(&claimed).Error; err != nil {
			return err
		}
		if len(claimed) == 0 {
			return nil
		}
		// Bump attempts and push availability forward (exponential backoff), which
		// guarantees at-least-once delivery without holding locks during processing.
		// The exponent is capped so `power` can never overflow an int4 (which would
		// otherwise permanently wedge the whole outbox).
		for _, c := range claimed {
			if err := tx.Model(&model.OutboxEvent{}).Where("id = ?", c.ID).
				Updates(map[string]any{
					"attempts":     gorm.Expr("attempts + 1"),
					"available_at": gorm.Expr("now() + make_interval(secs => least(300, power(2, least(attempts, 10))::int))"),
				}).Error; err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return 0, err
	}
	if len(claimed) == 0 {
		return 0, nil
	}

	for _, c := range claimed {
		if err := w.process(ctx, c); err != nil {
			log.With("error", err, "event_type", c.EventType, "event_id", c.ID).
				Error("outbox handler failed")
			if c.Attempts+1 >= w.maxAttempt {
				// Dead-letter: stop retrying a permanently failing event so one
				// poison message can never block the rest of the queue.
				if uerr := w.db.Direct().WithContext(ctx).Model(&model.OutboxEvent{}).
					Where("id = ?", c.ID).
					Updates(map[string]any{
						"processed_at": time.Now().UTC(),
						"last_error":   err.Error(),
					}).Error; uerr != nil {
					log.With("error", uerr, "event_id", c.ID).Error("outbox dead-letter failed")
				}
			}
			continue
		}
		if err := w.db.Direct().WithContext(ctx).Model(&model.OutboxEvent{}).
			Where("id = ?", c.ID).
			Updates(map[string]any{"processed_at": time.Now().UTC(), "last_error": nil}).Error; err != nil {
			return 0, err
		}
	}
	return len(claimed), nil
}

func (w *Worker) process(ctx context.Context, c model.OutboxEvent) error {
	h, ok := w.handlers[c.EventType]
	if !ok {
		log.With("event_type", c.EventType).Warn("no outbox handler registered")
		return nil
	}
	var payload map[string]any
	if len(c.Payload) > 0 {
		if err := json.Unmarshal(c.Payload, &payload); err != nil {
			return fmt.Errorf("decode payload: %w", err)
		}
	}
	return h(ctx, payload)
}
