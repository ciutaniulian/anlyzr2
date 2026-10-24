-- Source-centric inventory for rollout review. A legacy outreach_reply source has
-- no immutable origin marker. Neither a delivery log nor an inbound receipt can
-- be joined to a source ID, so this view intentionally makes no origin claim.
-- No historical evidence, counts, prospect states, or decisions are changed.
CREATE VIEW legacy_reply_review_queue AS
SELECT s.project_id,
       s.id AS source_id,
       s.captured_at,
       s.status AS source_status,
       'unknown_manual_or_inbound' AS origin_certainty,
       COUNT(DISTINCT e.id) AS linked_evidence_count,
       COUNT(DISTINCT CASE WHEN e.status IN ('verified', 'contradictory') THEN e.id END) AS trusted_evidence_count,
       COUNT(ri.id) AS insight_reference_count
FROM sources s
LEFT JOIN evidence e ON e.source_id = s.id AND e.project_id = s.project_id
LEFT JOIN reply_insights ri ON ri.evidence_id = e.id AND ri.project_id = s.project_id
WHERE s.type = 'outreach_reply'
  AND (s.note IS NULL OR (s.note NOT LIKE 'Owner-reported reply, not independently verified: %'
      AND s.note NOT LIKE 'Authenticated inbound reply: %'))
GROUP BY s.project_id, s.id, s.captured_at, s.status;
