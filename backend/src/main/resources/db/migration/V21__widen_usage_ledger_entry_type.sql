-- Board entries include a role, provider, and model; 50 characters truncates valid entries.
ALTER TABLE usage_ledger ALTER COLUMN entry_type TYPE VARCHAR(512);
