ALTER TABLE validation_runs ADD COLUMN autonomous_goal VARCHAR(50);
ALTER TABLE validation_runs ADD COLUMN autonomous_max_iterations INTEGER;
ALTER TABLE validation_runs ADD COLUMN autonomous_constraints TEXT;
CREATE INDEX idx_validation_runs_autonomous_project ON validation_runs(project_id, user_id, autonomous_goal, created_at);
