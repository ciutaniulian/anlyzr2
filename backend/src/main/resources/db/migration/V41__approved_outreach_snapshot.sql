ALTER TABLE outreach_delivery_log ADD COLUMN approved_subject TEXT;
ALTER TABLE outreach_delivery_log ADD COLUMN approved_body TEXT;

-- Existing mutable message text cannot establish what the founder approved.
UPDATE outreach_delivery_log
SET status = 'failed', error_message = 'Legacy queued email has no approved content snapshot; review and create a new message before sending.'
WHERE status = 'queued';
