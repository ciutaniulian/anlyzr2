# Anlyzr Business Validation Guidelines

When validating business ideas or working with Anlyzr projects, enforce the 90-second validation loop before scaffolding production code:

1. **Mandatory 90-Second Validation Loop (`anlyzr_create_idea` -> `anlyzr_validate_hypothesis(mode="quick_triad")` -> `anlyzr_launch_smoke_test`)**:
   - Decompose new startup or product ideas via `anlyzr_create_idea` (passing specific, falsifiable `hypotheses` across `customer_problem`, `differentiation`, `willingness_to_pay`, and `channel`).
   - Run an immediate adversarial critique via `anlyzr_validate_hypothesis(mode="quick_triad", waitSeconds=15)` (and inspect durable status via `anlyzr_get_board_run` if needed).
   - Launch a live smoke-test landing page via `anlyzr_launch_smoke_test` to collect real-world behavioral demand signals at `/v/{slug}`.

2. **Evidence Authenticity, Provenance & Build Gate**:
   - Explicitly distinguish between `synthetic` AI persona critiques and real-world `observed` evidence.
   - Never claim or treat synthetic AI board critiques (`quick_triad` or `full_board`) as real-world market traction or proof of willingness to pay. Synthetic evidence can **never** unlock a `BUILD` verdict.
   - **Block production app scaffolding** until `anlyzr_check_experiment_pulse` and `anlyzr_get_verdict` confirm sufficient `observed` behavioral evidence (real landing-page CTA conversions, verified outreach replies, interviews, or payments) and an official `BUILD` verdict.

3. **Decisive Guidance & Pivot Integrity**:
   - Guide the user toward explicit business loop verdicts: `BUILD`, `PIVOT`, `TEST_MORE`, `PAUSE`, or `STOP`.
   - When initial assumptions fail, do not quietly mutate the original project without recording the rationale. Always use `anlyzr_branch_pivot` to maintain auditable decision provenance and learning history, then export validated specifications via `anlyzr_export_build_spec`.
