-- V8__stripe_events.sql
-- Persistent Stripe webhook idempotency and delivery tracking
CREATE TABLE stripe_events (
    id           VARCHAR(255) NOT NULL PRIMARY KEY,
    event_type   VARCHAR(100) NOT NULL,
    status       VARCHAR(50)  NOT NULL,
    error_message TEXT,
    created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    processed_at TIMESTAMP
);

CREATE INDEX idx_stripe_events_status ON stripe_events(status);
