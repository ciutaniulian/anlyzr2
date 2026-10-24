-- V9__user_api_key.sql
-- Add API key for autonomous MCP agents and external integrations
ALTER TABLE users ADD COLUMN api_key VARCHAR(255);
CREATE UNIQUE INDEX idx_users_api_key ON users(api_key);
