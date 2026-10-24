-- Additive fields for the evidence-backed B2B validation loop.  Legacy text
-- targets/results remain in place so existing clients and persisted projects
-- continue to work while they migrate to structured measurements.
ALTER TABLE hypotheses ADD COLUMN is_riskiest BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE hypotheses ADD COLUMN risk_rationale TEXT;

ALTER TABLE experiments ADD COLUMN threshold_operator VARCHAR(8);
ALTER TABLE experiments ADD COLUMN threshold_value NUMERIC(19,4);
ALTER TABLE experiments ADD COLUMN actual_value NUMERIC(19,4);
ALTER TABLE experiments ADD COLUMN result_outcome VARCHAR(32) NOT NULL DEFAULT 'pending';
ALTER TABLE experiments ADD COLUMN decision VARCHAR(50);
ALTER TABLE experiments ADD COLUMN rationale TEXT;
ALTER TABLE experiments ADD COLUMN evidence_kind VARCHAR(50);
ALTER TABLE experiments ADD COLUMN completed_at TIMESTAMP;
ALTER TABLE experiments ADD COLUMN success_threshold NUMERIC(19,4);
ALTER TABLE experiments ADD COLUMN failure_threshold NUMERIC(19,4);
ALTER TABLE experiments ADD COLUMN minimum_sample_size INTEGER;
ALTER TABLE experiments ADD COLUMN metric_unit VARCHAR(16);
ALTER TABLE experiments ADD COLUMN observed_sample_size INTEGER;

ALTER TABLE evidence ADD COLUMN evidence_kind VARCHAR(50) NOT NULL DEFAULT 'manual_observation';

CREATE INDEX idx_hypotheses_project_riskiest ON hypotheses(project_id, is_riskiest);
