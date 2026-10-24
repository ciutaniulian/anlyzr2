CREATE TABLE marketing_iterations (
    id VARCHAR(36) PRIMARY KEY,
    project_id VARCHAR(36) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    experiment_id VARCHAR(36) REFERENCES experiments(id) ON DELETE SET NULL,
    previous_message TEXT,
    new_hypothesis TEXT NOT NULL,
    new_positioning TEXT,
    headline TEXT NOT NULL,
    value_proposition TEXT,
    cta TEXT,
    channel TEXT,
    expected_effect TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_marketing_iterations_project_created ON marketing_iterations(project_id, created_at);
