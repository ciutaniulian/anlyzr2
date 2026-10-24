-- Replace recoverable user API keys with scoped, expiring token hashes.
CREATE TABLE mcp_api_tokens (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    name VARCHAR(100) NOT NULL,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    scopes VARCHAR(100) NOT NULL,
    created_at TIMESTAMP NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    revoked_at TIMESTAMP,
    CONSTRAINT fk_mcp_api_token_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX idx_mcp_api_tokens_user ON mcp_api_tokens(user_id);

-- Existing plaintext credentials cannot be safely displayed or scoped, so revoke them.
DROP INDEX idx_users_api_key;
ALTER TABLE users DROP COLUMN api_key;
