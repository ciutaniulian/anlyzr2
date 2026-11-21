-- V52__performance_indexes.sql
-- High-frequency query indexes for control-plane polling, autonomous runs, landing page submissions, and outreach lookups
-- Compatible with H2 (dev/test) and PostgreSQL (prod)

CREATE INDEX IF NOT EXISTS idx_agent_tasks_status_lease_until
    ON agent_tasks(status, lease_until);

CREATE INDEX IF NOT EXISTS idx_validation_runs_status
    ON validation_runs(status);

CREATE INDEX IF NOT EXISTS idx_validation_runs_project_goal_created
    ON validation_runs(project_id, autonomous_goal, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_public_cta_submissions_page_created
    ON public_cta_submissions(page_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_outreach_messages_project_campaign
    ON outreach_messages(project_id, campaign_id);

CREATE INDEX IF NOT EXISTS idx_outreach_messages_project_prospect
    ON outreach_messages(project_id, prospect_id);

CREATE INDEX IF NOT EXISTS idx_delivery_log_campaign_email_created
    ON outreach_delivery_log(campaign_id, to_email, created_at DESC);
