CREATE TABLE ai_call_budget (
    id INTEGER PRIMARY KEY,
    paused BOOLEAN NOT NULL DEFAULT FALSE
);
INSERT INTO ai_call_budget (id, paused) VALUES (1, FALSE);

CREATE TABLE ai_call_usage (
    id VARCHAR(36) PRIMARY KEY,
    provider VARCHAR(40) NOT NULL,
    model VARCHAR(200) NOT NULL,
    status VARCHAR(20) NOT NULL,
    started_at TIMESTAMP NOT NULL,
    completed_at TIMESTAMP,
    input_tokens BIGINT NOT NULL DEFAULT 0,
    output_tokens BIGINT NOT NULL DEFAULT 0,
    tool_calls INTEGER NOT NULL DEFAULT 0,
    usage_known BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX idx_ai_call_usage_active ON ai_call_usage (status, started_at);
