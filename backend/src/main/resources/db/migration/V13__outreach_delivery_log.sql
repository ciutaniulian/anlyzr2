-- V13__outreach_delivery_log.sql
-- Per-recipient delivery tracking for outreach campaign dispatch
-- Compatible with H2 (dev/test) and PostgreSQL (prod)

CREATE TABLE outreach_delivery_log (
    id                   VARCHAR(36)   NOT NULL PRIMARY KEY,
    outreach_message_id  VARCHAR(36)   NOT NULL,
    campaign_id          VARCHAR(36)   NOT NULL,
    project_id           VARCHAR(36)   NOT NULL,
    to_email             VARCHAR(500)  NOT NULL,
    status               VARCHAR(50)   NOT NULL DEFAULT 'queued',
    idempotency_key      VARCHAR(128)  NOT NULL,
    provider             VARCHAR(50),
    attempt_count        INTEGER       NOT NULL DEFAULT 0,
    last_attempted_at    TIMESTAMP,
    delivered_at         TIMESTAMP,
    error_message        TEXT,
    open_count           INTEGER       NOT NULL DEFAULT 0,
    click_count          INTEGER       NOT NULL DEFAULT 0,
    created_at           TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_delivery_log_message
        FOREIGN KEY (outreach_message_id) REFERENCES outreach_messages(id) ON DELETE CASCADE,
    CONSTRAINT uq_delivery_idempotency_key UNIQUE (idempotency_key)
);

CREATE INDEX idx_delivery_log_campaign_status
    ON outreach_delivery_log (campaign_id, status);

CREATE INDEX idx_delivery_log_project
    ON outreach_delivery_log (project_id);
