ALTER TABLE audit_events ADD COLUMN resource_type VARCHAR(40);
ALTER TABLE audit_events ADD COLUMN resource_id VARCHAR(100);
ALTER TABLE audit_events ADD COLUMN outcome VARCHAR(20);
CREATE INDEX idx_audit_events_user ON audit_events(user_id, created_at);
CREATE INDEX idx_audit_events_action ON audit_events(action, created_at);
