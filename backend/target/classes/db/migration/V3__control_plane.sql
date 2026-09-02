-- Durable control plane. Runs are owned by the same user/project boundary as projects.

CREATE TABLE validation_runs (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    project_id VARCHAR(36) NOT NULL,
    user_id VARCHAR(36) NOT NULL,
    status VARCHAR(32) NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    pipeline_version VARCHAR(100) NOT NULL,
    provider VARCHAR(100),
    model VARCHAR(200),
    attempt_count INTEGER NOT NULL DEFAULT 0,
    idempotency_key VARCHAR(255) NOT NULL,
    input_artifact_id VARCHAR(36),
    output_artifact_id VARCHAR(36),
    error_code VARCHAR(100),
    error_message TEXT,
    cancel_requested_at TIMESTAMP,
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_validation_run_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_validation_run_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT uq_validation_runs_user_idempotency UNIQUE (user_id, idempotency_key)
);
CREATE INDEX idx_validation_runs_project_user ON validation_runs(project_id, user_id, created_at);

CREATE TABLE agent_tasks (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    run_id VARCHAR(36) NOT NULL,
    role VARCHAR(100) NOT NULL,
    status VARCHAR(32) NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    provider VARCHAR(100),
    model VARCHAR(200),
    attempt_count INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 2,
    input_artifact_id VARCHAR(36),
    output_artifact_id VARCHAR(36),
    token_usage BIGINT NOT NULL DEFAULT 0,
    tool_calls BIGINT NOT NULL DEFAULT 0,
    cost_micros BIGINT NOT NULL DEFAULT 0,
    error_code VARCHAR(100),
    error_message TEXT,
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_agent_task_run FOREIGN KEY (run_id) REFERENCES validation_runs(id) ON DELETE CASCADE,
    CONSTRAINT uq_agent_task_role UNIQUE (run_id, role)
);
CREATE INDEX idx_agent_tasks_run ON agent_tasks(run_id, created_at);

CREATE TABLE run_artifacts (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    run_id VARCHAR(36) NOT NULL,
    task_id VARCHAR(36),
    artifact_type VARCHAR(100) NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    content_hash VARCHAR(128),
    storage_key VARCHAR(1000),
    media_type VARCHAR(100),
    provenance_json TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_run_artifact_run FOREIGN KEY (run_id) REFERENCES validation_runs(id) ON DELETE CASCADE,
    CONSTRAINT fk_run_artifact_task FOREIGN KEY (task_id) REFERENCES agent_tasks(id) ON DELETE SET NULL
);
CREATE INDEX idx_run_artifacts_run ON run_artifacts(run_id, created_at);

CREATE TABLE run_events (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    run_id VARCHAR(36) NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    actor_type VARCHAR(50) NOT NULL,
    actor_id VARCHAR(36),
    payload_json TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_run_event_run FOREIGN KEY (run_id) REFERENCES validation_runs(id) ON DELETE CASCADE
);
CREATE INDEX idx_run_events_run ON run_events(run_id, created_at);

CREATE TABLE approval_requests (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    project_id VARCHAR(36) NOT NULL,
    run_id VARCHAR(36),
    user_id VARCHAR(36) NOT NULL,
    action VARCHAR(100) NOT NULL,
    status VARCHAR(32) NOT NULL,
    reason TEXT,
    decided_by VARCHAR(36),
    decided_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_approval_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_approval_run FOREIGN KEY (run_id) REFERENCES validation_runs(id) ON DELETE CASCADE,
    CONSTRAINT fk_approval_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE usage_ledger (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    run_id VARCHAR(36),
    entry_type VARCHAR(50) NOT NULL,
    credits_delta INTEGER NOT NULL DEFAULT 0,
    token_usage BIGINT NOT NULL DEFAULT 0,
    tool_calls BIGINT NOT NULL DEFAULT 0,
    cost_micros BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_usage_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_usage_run FOREIGN KEY (run_id) REFERENCES validation_runs(id) ON DELETE SET NULL
);
CREATE INDEX idx_usage_ledger_user ON usage_ledger(user_id, created_at);

CREATE TABLE implementation_handoffs (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    project_id VARCHAR(36) NOT NULL,
    run_id VARCHAR(36) NOT NULL,
    version INTEGER NOT NULL,
    status VARCHAR(32) NOT NULL,
    content_hash VARCHAR(128) NOT NULL,
    artifact_id VARCHAR(36),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_handoff_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_handoff_run FOREIGN KEY (run_id) REFERENCES validation_runs(id) ON DELETE RESTRICT,
    CONSTRAINT fk_handoff_artifact FOREIGN KEY (artifact_id) REFERENCES run_artifacts(id) ON DELETE SET NULL,
    CONSTRAINT uq_handoff_run_version UNIQUE (run_id, version)
);

CREATE TABLE audit_events (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    user_id VARCHAR(36),
    project_id VARCHAR(36),
    run_id VARCHAR(36),
    action VARCHAR(100) NOT NULL,
    request_id VARCHAR(100),
    idempotency_key VARCHAR(255),
    payload_hash VARCHAR(128),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_audit_events_project ON audit_events(project_id, created_at);
