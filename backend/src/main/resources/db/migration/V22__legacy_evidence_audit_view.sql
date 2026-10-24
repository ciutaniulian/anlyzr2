-- Read-only rollout inventory. Legacy CTA origin is identifiable from three
-- independent markers. Legacy reply origin is not: owner-entered and inbound
-- replies shared the same schema and wording, so every matching row needs review.
CREATE VIEW legacy_evidence_audit AS
SELECT e.project_id, e.id AS evidence_id, e.source_id, e.claim_id,
       'legacy_public_cta' AS finding_type,
       'identified' AS origin_certainty,
       e.status AS evidence_status
FROM evidence e
JOIN sources s ON s.id = e.source_id AND s.project_id = e.project_id
JOIN claims c ON c.id = e.claim_id AND c.project_id = e.project_id
WHERE s.type = 'analytics_event' AND c.assumption_type = 'demand' AND e.dimension = 'demand'
  AND (
    (s.title LIKE 'Landing Page Conversion: %'
     AND s.publisher LIKE 'Public Landing Page (/v/%'
     AND s.url LIKE '/v/%'
     AND c.text LIKE 'Organic/referral visitor converted on %'
     AND e.summary LIKE 'Visitor completed % on the published landing page.')
    OR
    (s.title LIKE 'Custom Domain Conversion: %'
     AND s.publisher LIKE 'Custom Domain (%'
     AND s.url LIKE 'https://%'
     AND c.text LIKE 'Verified custom domain visitor converted on %'
     AND e.summary LIKE 'High-intent waitlist signup by % on custom domain % for %')
  )
UNION ALL
SELECT e.project_id, e.id AS evidence_id, e.source_id, e.claim_id,
       'legacy_outreach_reply' AS finding_type,
       'unknown_manual_or_inbound' AS origin_certainty,
       e.status AS evidence_status
FROM evidence e
JOIN sources s ON s.id = e.source_id AND s.project_id = e.project_id
JOIN claims c ON c.id = e.claim_id AND c.project_id = e.project_id
WHERE s.type = 'outreach_reply'
  AND s.title LIKE 'Outreach Reply: %'
  AND (s.note IS NULL OR (s.note NOT LIKE 'Owner-reported reply, not independently verified: %'
      AND s.note NOT LIKE 'Authenticated inbound reply: %'))
  AND (c.text LIKE 'Customer quote%' OR c.text LIKE 'Customer reply classified as %')
  AND (e.summary LIKE 'Quote%' OR e.summary LIKE 'Inbound signal (%')
  AND e.status IN ('verified', 'contradictory');
