## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.
On Windows, use `& "$env:USERPROFILE\.local\bin\graphify.exe"` when `graphify` is not on PATH.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:
- For codebase questions, first run `graphify query "<question>"` (or `& "$env:USERPROFILE\.local\bin\graphify.exe" query "<question>"`) when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `powershell -NoProfile -File scripts/update-graph.ps1` (or `graphify update .`) to keep the graph current (AST-only, no API cost).
- Set `GRAPHIFY_NO_BACKUP=1` for updates, or run `scripts/update-graph.ps1`. Keep one current graph; `.graphifyignore` excludes generated output and agent archives.
