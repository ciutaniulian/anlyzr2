CREATE TABLE mcp_session_relay_lock (id INTEGER PRIMARY KEY);
INSERT INTO mcp_session_relay_lock (id) VALUES (1);

CREATE TABLE mcp_sessions (
    id VARCHAR(80) PRIMARY KEY,
    owner_id VARCHAR(80) NOT NULL,
    user_id VARCHAR(36) NOT NULL,
    token_id VARCHAR(36),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX idx_mcp_sessions_user_expiry ON mcp_sessions (user_id, expires_at);

CREATE TABLE mcp_relay_messages (
    id VARCHAR(36) PRIMARY KEY,
    session_id VARCHAR(80) NOT NULL REFERENCES mcp_sessions(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    state VARCHAR(12) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX idx_mcp_relay_messages_session_created ON mcp_relay_messages (session_id, created_at);

CREATE TABLE mcp_rate_windows (
    ip_hash VARCHAR(64) PRIMARY KEY,
    window_start TIMESTAMP WITH TIME ZONE NOT NULL,
    request_count INTEGER NOT NULL
);
CREATE INDEX idx_mcp_rate_windows_start ON mcp_rate_windows (window_start);
