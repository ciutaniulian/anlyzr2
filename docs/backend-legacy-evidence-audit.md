# Legacy evidence rollout audit

Flyway V20 downgrades public CTA evidence identified by its legacy source, claim, and evidence markers. Flyway V22 adds the read-only `legacy_evidence_audit` view. Neither migration changes project verdicts or historical outreach replies.

To get the affected projects and review workload:

```sql
SELECT project_id, finding_type, origin_certainty, COUNT(*) AS evidence_rows
FROM legacy_evidence_audit
GROUP BY project_id, finding_type, origin_certainty
ORDER BY project_id, finding_type;
```

For each project, inspect the row IDs without exporting contact details or reply text:

```sql
SELECT evidence_id, source_id, claim_id, finding_type, origin_certainty, evidence_status
FROM legacy_evidence_audit
WHERE project_id = :project_id
ORDER BY finding_type, evidence_id;
```

`legacy_public_cta` means the joined source, claim, and evidence text matches the old public form flow. V20 changes qualifying verified evidence to `user_supplied`/`assumption`/`weak`, linked verified claims to `user_supplied` with confidence zero, and matching verified sources to `user_supplied`. Check any project verdict or decision previously presented using those rows; the migration does not recalculate a stored verdict.

## Reconcile stored project verdicts

The `legacy-verdict-reconcile` Spring profile runs an operator command against the configured database. It selects only projects with `legacy_public_cta` rows in the V22 view. Run it with the same database connection and production profile used by the deployed backend, but with a non-web process. Restrict access to its output: the before/after system verdict text may contain customer information.

```sh
java -jar backend/target/anlyzr-backend-0.1.0.jar \
  --spring.profiles.active=prod,legacy-verdict-reconcile \
  --spring.main.web-application-type=none \
  --anlyzr.board.worker.enabled=false \
  --anlyzr.legacy-verdicts.mode=preview
```

Preview emits one JSON record per identified project and rolls back every proposed verdict change. Inspect `legacyCtaEvidenceIds`, `before`, `after`, and `manualReview`. It does not assert that the old verdict relied on the CTA. Projects with a recorded user decision, a completed experiment, or a historical reply of uncertain origin require manual evidence review; automatic apply refuses to write them. Review the linked experiment inputs and historical reply provenance before correcting these records through the normal project workflow.

For a project without those review flags, use the `updatedAt` value from the preview record to apply the current verdict evaluator to its system recommendation fields:

```sh
java -jar backend/target/anlyzr-backend-0.1.0.jar \
  --spring.profiles.active=prod,legacy-verdict-reconcile \
  --spring.main.web-application-type=none \
  --anlyzr.board.worker.enabled=false \
  --anlyzr.legacy-verdicts.mode=apply \
  --anlyzr.legacy-verdicts.project-id=<project-id> \
  --anlyzr.legacy-verdicts.expected-updated-at=<preview-updatedAt>
```

Apply checks that the project timestamp still matches preview, then rechecks the V22 evidence and manual review flags in the same transaction. A changed system verdict is saved; repeating the command with a fresh timestamp reports `changed: false` and makes no write. User decision and user provenance fields are never set by this command. Keep the preview and apply records with the operator audit log. If the timestamp is stale, preview again before applying.

`legacy_outreach_reply` means the row predates explicit origin notes and still carries a verified or contradictory status. Old owner-entered replies and authenticated inbound replies used the same source type and wording. `unknown_manual_or_inbound` is deliberate: do not bulk downgrade these rows. Review delivery receipts, inbound message records, and the original reply before deciding whether its source, claim, evidence, prospect state, `reply_insights` count, or project decision needs correction. If origin cannot be established, treat the buyer signal as unverified in any external report.

The view is an inventory, not proof that a verdict was affected. It omits new owner-reported replies, new authenticated inbound replies, and unrelated analytics events. Keep the review decision and supporting record IDs in the operator's audit log.

## Historical campaign reply review (V32)

V32 adds `legacy_reply_review_queue`, a read-only **source-centric** queue. V22's evidence-shaped filter can miss a legacy reply source when linked evidence has changed or disappeared. V32 includes every `outreach_reply` source without an explicit owner-reported or authenticated-inbound origin note, even if no evidence remains. It intentionally never classifies a source as inbound or owner-entered. It does not change production data.

Run the following on the production database using a read-only database role after migrations have completed. Keep the output inside the approved operator workspace; the queue contains IDs and counts, not reply text or email addresses.

```sql
SELECT project_id,
       COUNT(*) AS sources_to_review,
       SUM(trusted_evidence_count) AS trusted_evidence_links,
       SUM(insight_reference_count) AS insight_references
FROM legacy_reply_review_queue
GROUP BY project_id
ORDER BY sources_to_review DESC, project_id;

SELECT project_id, source_id, captured_at, source_status,
       origin_certainty, linked_evidence_count,
       trusted_evidence_count, insight_reference_count
FROM legacy_reply_review_queue
ORDER BY project_id, captured_at, source_id;
```

For each queue source, record its `project_id` and `source_id` in an access-controlled audit log. Inspect the original source note, linked claims and evidence, and any provider records in an authorized console. These queries use IDs to minimize unnecessary contact-data exposure:

```sql
SELECT s.id AS source_id, s.project_id, s.title, s.publisher, s.note,
       s.status, s.captured_at, e.id AS evidence_id, e.status AS evidence_status,
       e.summary, e.captured_at AS evidence_captured_at,
       c.id AS claim_id, c.text AS claim_text, c.status AS claim_status
FROM sources s
LEFT JOIN evidence e ON e.source_id = s.id AND e.project_id = s.project_id
LEFT JOIN claims c ON c.id = e.claim_id AND c.project_id = s.project_id
WHERE s.project_id = :project_id AND s.id = :source_id
ORDER BY e.captured_at, e.id;

SELECT ri.id, ri.label, ri.count, ri.evidence_id
FROM reply_insights ri
JOIN evidence e ON e.id = ri.evidence_id AND e.project_id = ri.project_id
WHERE e.project_id = :project_id AND e.source_id = :source_id;
```

The campaign name in `sources.publisher` is only a hint. It is not a foreign key; several campaigns may share a name. An `inbound_replies` row has a campaign ID and hashed message ID but no source or evidence ID. A delivery log proves an attempt to send, not that a specific reply was received. Find candidate campaign IDs, then compare the actual provider message, recipient, timestamps, and quoted reply in the authorized systems. Do not infer provenance from a count or name match:

```sql
SELECT c.id AS campaign_id, c.name,
       (SELECT COUNT(*) FROM inbound_replies ir
        WHERE ir.project_id = c.project_id AND ir.campaign_id = c.id) AS inbound_receipts,
       (SELECT COUNT(*) FROM outreach_delivery_log dl
        WHERE dl.project_id = c.project_id AND dl.campaign_id = c.id
          AND dl.status IN ('sent', 'opened', 'clicked')) AS send_records
FROM campaigns c
JOIN sources s ON s.project_id = c.project_id AND s.publisher = c.name
WHERE s.project_id = :project_id AND s.id = :source_id;
```

Use one audit-log row per source with: `project_id`, `source_id`, linked evidence/claim/insight IDs, reviewer, review time, determination (`provider_confirmed`, `owner_reported`, or `unresolved`), provider receipt or other supporting record IDs, applied correction IDs, and a short rationale. The log belongs in the restricted operations record, not in Git or an unrestricted export. A provider-confirmed determination requires a matching authenticated inbound event or equivalent original provider record tied to the exact reply; a sent email or aggregate receipt count alone is insufficient. If records are unavailable, keep `unresolved` and present the signal as unverified externally.

For an owner-reported finding, correct the linked source, claim, and evidence statuses and strengths, inspect any `reply_insights` aggregate and prospect state that the old path changed, and reassess the stored project decision. Make these corrections in a transaction with an operator-reviewed change set. `reply_insights` stores a count by label and at most one evidence ID, so the queue's insight reference count is **not** the total number of legacy replies that inflated an aggregate. Reconcile the full label history before changing a count. Likewise, source titles contain a company string but no prospect ID; do not reset a prospect solely from a name match. Keep an evidence-backed correction record in the audit log. Re-run the queue and reconcile every source against the log before rollout; an unresolved source remains in the queue by design.

## Promoted branches created before V38

V38 added supporting experiment and evidence references for new branch promotions. It deliberately leaves historical promotions unlinked because the previous schema cannot identify which experiment justified a particular change. After migrating a production copy, list the branches requiring review:

```sql
SELECT b.project_id, b.id AS branch_id, b.name, b.created_at,
       b.supporting_experiment_id, b.supporting_evidence_id
FROM branches b
WHERE b.status = 'promoted'
  AND (b.supporting_experiment_id IS NULL OR b.supporting_evidence_id IS NULL)
ORDER BY b.project_id, b.created_at;
```

Record the reviewer, original decision record, exact experiment/result and evidence IDs, and the basis for relating them to the branch in the restricted operations log. If the supporting pair cannot be established, keep the branch unlinked; the UI labels it as historical evidence not reviewed. Do not infer a pair from matching project IDs or update these columns automatically. Review any project with multiple `promoted` branches to identify the current direction before changing status; preserve every prior branch and its history.
