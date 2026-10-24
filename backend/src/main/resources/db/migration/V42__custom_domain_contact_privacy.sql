-- Only app-generated conversion triples backed by a retained contact submission
-- qualify. Owner-written evidence and private contact submissions stay intact.
CREATE TEMPORARY TABLE generated_domain_contact_evidence AS
SELECT DISTINCT e.id, e.source_id
FROM evidence e
JOIN sources s ON s.id = e.source_id AND s.project_id = e.project_id
JOIN claims c ON c.id = e.claim_id AND c.project_id = e.project_id
JOIN landing_pages p ON p.project_id = e.project_id
JOIN public_cta_submissions sub ON sub.page_id = p.id
WHERE e.dimension = 'demand' AND c.assumption_type = 'demand'
  AND s.type = 'analytics_event'
  AND s.publisher = 'Custom Domain (' || sub.custom_domain || ')'
  AND s.url = 'https://' || sub.custom_domain
  AND sub.email IS NOT NULL AND sub.custom_domain IS NOT NULL
  AND (
    (c.text = 'Unverified visitor submitted a public form on ' || sub.custom_domain || ' (' || sub.action || ')'
     AND POSITION('Unverified public form submission by ' || sub.email || ' on custom domain ' || sub.custom_domain || ' for ' IN e.summary) = 1)
    OR
    (c.text = 'Verified custom domain visitor converted on ' || sub.custom_domain || ' (' || sub.action || ')'
     AND POSITION('High-intent waitlist signup by ' || sub.email || ' on custom domain ' || sub.custom_domain || ' for ' IN e.summary) = 1)
  );

-- Snapshots are immutable. Revoke matching links before scrubbing their source
-- rows; do not rewrite any shared or owner-written report text.
UPDATE report_shares r
SET revoked_at = CURRENT_TIMESTAMP
WHERE r.revoked_at IS NULL
  AND EXISTS (SELECT 1 FROM generated_domain_contact_evidence e
              WHERE POSITION(e.id IN r.snapshot_json) > 0);

UPDATE evidence e
SET summary = 'Unverified public form submission on a custom domain; contact details are stored separately.'
WHERE EXISTS (SELECT 1 FROM generated_domain_contact_evidence identified WHERE identified.id = e.id);

UPDATE sources s
SET note = 'Unverified public form submission on a custom domain; contact details are stored separately.'
WHERE EXISTS (SELECT 1 FROM generated_domain_contact_evidence identified WHERE identified.source_id = s.id)
  AND EXISTS (
    SELECT 1 FROM landing_pages p JOIN public_cta_submissions sub ON sub.page_id = p.id
    WHERE p.project_id = s.project_id
      AND s.publisher = 'Custom Domain (' || sub.custom_domain || ')'
      AND s.note = 'Unverified public form submission via ''' || sub.action || ''' by ' || sub.email || ' on custom domain ' || sub.custom_domain
  );

UPDATE timeline_events t
SET detail = 'Visitor converted on a custom domain; contact details are stored separately.'
WHERE t.label = 'Custom domain conversion' AND t.type = 'experiment'
  AND EXISTS (
    SELECT 1 FROM landing_pages p JOIN public_cta_submissions sub ON sub.page_id = p.id
    WHERE p.project_id = t.project_id
      AND sub.email IS NOT NULL AND sub.custom_domain IS NOT NULL
      AND t.detail = 'Visitor converted on ' || sub.custom_domain || ' (' || sub.email || ')'
  );

DROP TABLE generated_domain_contact_evidence;
