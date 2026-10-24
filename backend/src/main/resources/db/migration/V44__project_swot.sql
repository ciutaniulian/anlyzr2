CREATE TABLE project_swot (
    id VARCHAR(36) PRIMARY KEY,
    project_id VARCHAR(36) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    category VARCHAR(20) NOT NULL CHECK (category IN ('strength', 'weakness', 'opportunity', 'threat')),
    statement VARCHAR(2000) NOT NULL,
    evidence_id VARCHAR(36) REFERENCES evidence(id) ON DELETE SET NULL,
    version BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX idx_project_swot_project ON project_swot(project_id);
