-- V53__mcp_device_auth.sql
-- Short-lived OAuth-style device authorization challenges for zero-copy MCP IDE onboarding.
-- Never stores plaintext device codes or plaintext MCP API tokens.
CREATE TABLE mcp_device_auth_challenges (
    id                  VARCHAR(36)  NOT NULL PRIMARY KEY,
    device_code_hash    VARCHAR(64)  NOT NULL UNIQUE,
    user_code           VARCHAR(32)  NOT NULL UNIQUE,
    client_name         VARCHAR(120) NOT NULL,
    requested_scopes    VARCHAR(255) NOT NULL DEFAULT 'mcp:read,mcp:write',
    status              VARCHAR(24)  NOT NULL DEFAULT 'pending',
    approved_by_user_id VARCHAR(36),
    issued_token_id     VARCHAR(36),
    created_at          TIMESTAMP    NOT NULL,
    expires_at          TIMESTAMP    NOT NULL,
    approved_at         TIMESTAMP,
    redeemed_at         TIMESTAMP,
    CONSTRAINT fk_mcp_device_auth_user FOREIGN KEY (approved_by_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_mcp_device_auth_user_code ON mcp_device_auth_challenges(user_code);
CREATE INDEX idx_mcp_device_auth_expires_at ON mcp_device_auth_challenges(expires_at);
