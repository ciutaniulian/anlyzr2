CREATE TABLE outreach_tracking_preferences (
    campaign_id VARCHAR(36) PRIMARY KEY REFERENCES campaigns(id) ON DELETE CASCADE,
    enabled BOOLEAN NOT NULL DEFAULT FALSE
);

-- One first-observation event per opaque token; no IP, recipient or user-agent storage.
CREATE TABLE outreach_tracking_tokens (
    token VARCHAR(64) PRIMARY KEY,
    delivery_id VARCHAR(36) NOT NULL REFERENCES outreach_delivery_log(id) ON DELETE CASCADE,
    kind VARCHAR(5) NOT NULL CHECK (kind IN ('open', 'click')),
    destination VARCHAR(2048),
    expires_at TIMESTAMP NOT NULL,
    first_observed_at TIMESTAMP
);
CREATE INDEX idx_tracking_delivery ON outreach_tracking_tokens(delivery_id);
