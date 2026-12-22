# Graphify project map

This project has a Graphify knowledge graph in `graphify-out/`.

Before broad source searches or reading many files, prefer querying the graph:

```powershell
& "$env:USERPROFILE\.local\bin\graphify.exe" query "<question>"
& "$env:USERPROFILE\.local\bin\graphify.exe" explain "<concept>"
& "$env:USERPROFILE\.local\bin\graphify.exe" path "<A>" "<B>"
```

Use `graphify-out/GRAPH_REPORT.md` for broad architecture review, and use
`graphify-out/graph.html` when a visual graph helps.

After modifying code, refresh the local graph:

```powershell
powershell -NoProfile -File scripts/update-graph.ps1
```

If no LLM API key is configured, use code-only indexing:

```powershell
& "$env:USERPROFILE\.local\bin\graphify.exe" . --code-only
```
