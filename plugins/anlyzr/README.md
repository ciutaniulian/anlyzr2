# Anlyzr Plugin for Antigravity

Anlyzr is a business-validation control plane for founders, developers, and product teams. This plugin equips Antigravity with first-class hypothesis tracking, validation board orchestration, certainty scoring, and automated build specification export.

## Features

- **Autonomous Concept Deconstruction**: Turns unrefined ideas into 4 explicit, falsifiable hypotheses.
- **Validation Board Automation**: Queues durability tests and adversarial persona stress tests.
- **Mathematical Verdict Engine**: Evaluates confidence scores and gives unambiguous verdicts (`BUILD`, `PIVOT`, `TEST_MORE`, `PAUSE`, `STOP`).
- **Pivot Lineage**: Preserves historical assumptions and branches pivots cleanly.
- **Build Spec Export**: Hands off validated requirements directly to AI coding agents.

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

1. Open Anlyzr at `http://localhost:5173/settings` (or your deployed instance).
2. Go to **AI Integrations -> MCP API tokens**.
3. Create an API token (enable "Allow write actions" if you want the agent to create ideas and branch pivots).
4. Set the environment variable in your terminal or shell profile:
   ```bash
   export ANLYZR_API_KEY="anlyzr_live_YOUR_TOKEN_HERE"
   export ANLYZR_API_URL="http://localhost:8080"
   ```

## Included Tools

- `anlyzr_create_idea`: Initialize a project and generate core hypotheses.
- `anlyzr_validate_hypothesis`: Queue validation board critique.
- `anlyzr_get_verdict`: Inspect certainty score, verdict, and rationale.
- `anlyzr_inspect_project`: Full project metrics and hypothesis states.
- `anlyzr_branch_pivot`: Branch alternative positioning and ICP.
- `anlyzr_export_build_spec`: Generate markdown brief for implementation.
