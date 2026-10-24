-- Durable MCP access trail. Never store plaintext credentials or tool arguments.
CREATE TABLE mcp_audit_events (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    token_id VARCHAR(36),
    session_id VARCHAR(48),
    event_type VARCHAR(32) NOT NULL,
    tool_name VARCHAR(100),
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_mcp_audit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX idx_mcp_audit_user_time ON mcp_audit_events(user_id, created_at);
CREATE INDEX idx_mcp_audit_token_time ON mcp_audit_events(token_id, created_at);
CREATE INDEX idx_mcp_audit_created_at ON mcp_audit_events(created_at);
