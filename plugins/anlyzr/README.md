# Anlyzr Plugin for Antigravity

Anlyzr is a business-validation control plane for founders, developers, and product teams. This plugin equips Antigravity with a 90-second validation loop: domain-specific hypothesis decomposition, fast triad validation board critique, one-call live smoke-test landing page deployment, real-time experiment telemetry, and evidence-gated build specification export.

## Features

- **Zero-Friction Browser Device Auth**: Automatically opens `/mcp-auth?code=...` on your first tool call and persists a scoped token to `~/.anlyzr/credentials.json` (`0600`) without restarting your IDE.
- **Autonomous Concept Deconstruction**: Turns unrefined ideas into 4 domain-specific, falsifiable hypotheses (or accepts agent-authored `hypotheses`).
- **90-Second Fast Triad Validation Board**: Runs `quick_triad` (`customer_skeptic`, `prosecutor`, `chief_strategist`) and returns structured synthetic critique in a single tool call, while preserving the 10-role `full_board` mode for deep reviews.
- **Instant Live Smoke Tests**: Publishes a hosted validation landing page (`/v/{slug}`) and links a running experiment in one call via `anlyzr_launch_smoke_test`.
- **Observed-Evidence Pulse & Verdict Gate**: Tracks live visitor views, CTA conversions, and outreach replies via `anlyzr_check_experiment_pulse`, blocking production app scaffolding until real `observed` evidence supports a `BUILD` verdict.
- **Pivot Lineage & Build Spec Export**: Preserves historical assumptions across pivots (`anlyzr_branch_pivot`) and hands off validated briefs (`anlyzr_export_build_spec`).

## Installation

### Option 1: Global Installation (All Workspaces)
Link or copy this directory into your Antigravity global plugins directory:

```bash
# Windows PowerShell
New-Item -ItemType SymbolicLink -Path "$HOME\.gemini\config\plugins\anlyzr" -Target (Get-Item ".\plugins\anlyzr").FullName
```

```bash
# macOS / Linux
ln -s "$(pwd)/plugins/anlyzr" "$HOME/.gemini/config/plugins/anlyzr"
```

Restart Antigravity after installing the directory.

### Option 2: Active Workspace Installation
Copy the plugin folder into `.agents/plugins/anlyzr` within your project root:

```bash
mkdir -p .agents/plugins/anlyzr
cp -r plugins/anlyzr/* .agents/plugins/anlyzr/
```

## Authentication

### Automatic Browser Device Login (Recommended)
1. Start Anlyzr (`http://localhost:8080` backend and `http://localhost:5173` frontend).
2. Invoke any Anlyzr tool (or `anlyzr_auth_status`) from your IDE.
3. The bridge automatically opens `http://localhost:5173/mcp-auth?code=XXXX-XXXX` in your browser.
4. Click **Approve** once — your scoped `anlyzr_...` token is saved to `~/.anlyzr/credentials.json` (`0600`) and your pending tool call executes immediately.

### Manual Environment Variable (Optional)
You can also create an API token in **Settings -> AI Integrations -> MCP API tokens** and set:
```bash
export ANLYZR_API_KEY="anlyzr_live_YOUR_TOKEN_HERE"
export ANLYZR_API_URL="http://localhost:8080"
```

## Included Tools

- `anlyzr_auth_status`: Check MCP authentication status or trigger browser device-code login.
- `anlyzr_create_idea`: Initialize a project with custom or domain-specific falsifiable `hypotheses`.
- `anlyzr_validate_hypothesis`: Run `quick_triad` (3-role fast triad) or `full_board` (10-role courtroom) validation board critique with bounded `waitSeconds`.
- `anlyzr_get_board_run`: Inspect validation board run status, role arguments, prosecutor objections, and recommended experiments.
- `anlyzr_launch_smoke_test`: Atomically create a running smoke-test experiment and publish a live validation landing page at `/v/{slug}`.
- `anlyzr_check_experiment_pulse`: Check live landing-page telemetry (`visitors`, `ctaSubmissions`, `conversionRate`), outreach replies, `observed` vs. `synthetic` evidence, and `BUILD` readiness.
- `anlyzr_get_verdict`: Inspect certainty score, official verdict (`BUILD`, `PIVOT`, `TEST_MORE`, `PAUSE`, `STOP`), and rationale.
- `anlyzr_inspect_project`: Full project metrics and hypothesis states.
- `anlyzr_branch_pivot`: Branch alternative positioning and ICP with versioned lineage.
- `anlyzr_export_build_spec`: Generate an evidence-backed markdown or JSON brief for implementation.
