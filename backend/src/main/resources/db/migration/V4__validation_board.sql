-- The validation board is intentionally append-only at the result boundary.  A board
-- is a record of what agents concluded at a point in time, not a mutable chat log.
ALTER TABLE agent_tasks ADD COLUMN phase VARCHAR(32) NOT NULL DEFAULT 'investigation';
ALTER TABLE agent_tasks ADD COLUMN lease_until TIMESTAMP;
ALTER TABLE agent_tasks ADD COLUMN claimed_at TIMESTAMP;
ALTER TABLE agent_tasks ADD COLUMN input_tokens BIGINT NOT NULL DEFAULT 0;
ALTER TABLE agent_tasks ADD COLUMN output_tokens BIGINT NOT NULL DEFAULT 0;
ALTER TABLE agent_tasks ADD COLUMN latency_ms BIGINT NOT NULL DEFAULT 0;

ALTER TABLE run_artifacts ADD COLUMN content_json TEXT;

CREATE TABLE agent_task_dependencies (
    task_id VARCHAR(36) NOT NULL,
    depends_on_task_id VARCHAR(36) NOT NULL,
    PRIMARY KEY (task_id, depends_on_task_id),
    CONSTRAINT fk_task_dependency_task FOREIGN KEY (task_id) REFERENCES agent_tasks(id) ON DELETE CASCADE,
    CONSTRAINT fk_task_dependency_parent FOREIGN KEY (depends_on_task_id) REFERENCES agent_tasks(id) ON DELETE CASCADE
);
CREATE INDEX idx_agent_task_dependencies_parent ON agent_task_dependencies(depends_on_task_id);

CREATE TABLE validation_board_arguments (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    run_id VARCHAR(36) NOT NULL,
    task_id VARCHAR(36) NOT NULL,
    kind VARCHAR(32) NOT NULL,
    target_claim_id VARCHAR(36),
    statement TEXT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'open',
    evidence_json TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_board_argument_run FOREIGN KEY (run_id) REFERENCES validation_runs(id) ON DELETE CASCADE,
    CONSTRAINT fk_board_argument_task FOREIGN KEY (task_id) REFERENCES agent_tasks(id) ON DELETE CASCADE,
    CONSTRAINT fk_board_argument_claim FOREIGN KEY (target_claim_id) REFERENCES claims(id) ON DELETE SET NULL
);
CREATE INDEX idx_board_arguments_run ON validation_board_arguments(run_id, created_at);
