# Anlyzr Business Validation Guidelines

When validating business ideas or working with Anlyzr projects:

1. **Evidence Authenticity & Provenance**:
   - Explicitly distinguish between synthetic/simulated feedback and real-world observed evidence.
   - Never claim or treat synthetic AI personas as real-world market traction or proof of willingness to pay.
   - Only observed behavioral evidence (real signups, payments, signed LOIs, recorded customer interviews) qualifies for high certainty scores.

2. **Decisive Guidance**:
   - Guide the user toward explicit business loop verdicts: `BUILD`, `PIVOT`, `TEST_MORE`, `PAUSE`, or `STOP`.
   - If certainty is low or evidence is lacking, do not recommend writing production software; recommend designing lightweight demand experiments first.

3. **Pivot Integrity**:
   - When initial assumptions fail, do not quietly mutate the original project without recording the rationale. Always use `anlyzr_branch_pivot` to maintain auditable decision provenance and learning history.
