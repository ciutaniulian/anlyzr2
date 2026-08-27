---
trigger: always_on
description: Consult the graphify knowledge graph at graphify-out/ for codebase and architecture questions.
---

## graphify

This project has a graphify knowledge graph at graphify-out/.
On Windows, use `C:\Users\ciuta\.local\bin\graphify.exe` when `graphify` is not on PATH.

Rules:
- For codebase or architecture questions, when `graphify-out/graph.json` exists, first run `C:\Users\ciuta\.local\bin\graphify.exe query "<question>"` (CLI) or `query_graph` (MCP). Use `C:\Users\ciuta\.local\bin\graphify.exe path "<A>" "<B>"` / `shortest_path` for relationships and `C:\Users\ciuta\.local\bin\graphify.exe explain "<concept>"` / `get_node` for focused concepts. These return a scoped subgraph, usually much smaller than `GRAPH_REPORT.md` or raw grep output.
- If graphify-out/wiki/index.md exists, navigate it instead of reading raw files
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context
- After modifying code files in this session, run `C:\Users\ciuta\.local\bin\graphify.exe update .` to keep the graph current (AST-only, no API cost)
