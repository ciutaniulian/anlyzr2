ALTER TABLE users ADD COLUMN session_version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE validation_runs ADD COLUMN input_idea TEXT;
ALTER TABLE validation_runs ADD COLUMN input_target_customer TEXT;
ALTER TABLE agent_tasks ADD COLUMN iteration INTEGER NOT NULL DEFAULT 1;
ALTER TABLE agent_tasks DROP CONSTRAINT uq_agent_task_role;
ALTER TABLE agent_tasks ADD CONSTRAINT uq_agent_task_iteration_role UNIQUE (run_id, iteration, role);

-- Starting inputs cannot be reconstructed for old runs. Keep their outputs, but
-- stop unfinished work rather than mix old results with a guessed snapshot.
UPDATE validation_runs SET status = 'failed', error_code = 'input_snapshot_required',
    error_message = 'Start a new validation run to capture its starting inputs.', completed_at = CURRENT_TIMESTAMP
WHERE status IN ('queued', 'running');
UPDATE agent_tasks SET status = 'failed', lease_until = NULL, error_code = 'input_snapshot_required',
    error_message = 'Start a new validation run to capture its starting inputs.'
WHERE status IN ('queued', 'running') AND run_id IN (
    SELECT id FROM validation_runs WHERE error_code = 'input_snapshot_required'
);
