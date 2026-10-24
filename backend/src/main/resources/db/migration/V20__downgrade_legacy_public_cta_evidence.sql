-- Public CTA submissions were previously recorded as verified demand evidence.
-- Match the legacy source, claim and evidence wording together so unrelated
-- analytics events and manually linked evidence remain untouched.
UPDATE evidence e
SET status = 'user_supplied', evidence_kind = 'assumption', strength = 'weak'
WHERE e.status = 'verified'
  AND e.dimension = 'demand'
  AND EXISTS (
      SELECT 1 FROM sources s JOIN claims c ON c.id = e.claim_id
      WHERE s.id = e.source_id
        AND s.project_id = e.project_id AND c.project_id = e.project_id
        AND s.type = 'analytics_event' AND c.assumption_type = 'demand'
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
  );

UPDATE claims c
SET status = 'user_supplied', confidence = 0
WHERE c.status = 'verified'
  AND c.assumption_type = 'demand'
  AND EXISTS (
      SELECT 1 FROM evidence e JOIN sources s ON s.id = e.source_id
      WHERE e.claim_id = c.id
        AND e.project_id = c.project_id AND s.project_id = c.project_id
        AND e.status = 'user_supplied' AND e.evidence_kind = 'assumption'
        AND e.dimension = 'demand' AND s.type = 'analytics_event'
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
  );

UPDATE sources s
SET status = 'user_supplied'
WHERE s.status = 'verified'
  AND s.type = 'analytics_event'
  AND EXISTS (
      SELECT 1 FROM evidence e JOIN claims c ON c.id = e.claim_id
      WHERE e.source_id = s.id
        AND e.project_id = s.project_id AND c.project_id = s.project_id
        AND e.status = 'user_supplied' AND e.evidence_kind = 'assumption'
        AND e.dimension = 'demand' AND c.assumption_type = 'demand'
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
  );
