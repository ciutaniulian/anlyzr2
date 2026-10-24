ALTER TABLE branches ADD COLUMN supporting_experiment_id VARCHAR(36);
ALTER TABLE branches ADD COLUMN supporting_evidence_id VARCHAR(36);

ALTER TABLE branches ADD CONSTRAINT fk_branch_supporting_experiment
    FOREIGN KEY (supporting_experiment_id) REFERENCES experiments(id);
ALTER TABLE branches ADD CONSTRAINT fk_branch_supporting_evidence
    FOREIGN KEY (supporting_evidence_id) REFERENCES evidence(id);
