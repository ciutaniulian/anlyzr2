# Graph Report - anlyzr2  (2026-08-27)

## Corpus Check
- 67 files · ~194,736 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 382 nodes · 529 edges · 44 communities (32 shown, 12 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 4 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- compilerOptions
- analysis.ts
- package.json
- App.tsx
- What You Must Do When Invoked
- compilerOptions
- What You Must Do When Invoked
- Product
- graphify reference: extra exports and benchmark
- graphify reference: extra exports and benchmark
- Anlyzr2 Design System
- graphify reference: query, path, explain
- Anlyzr2 Frontend Rules
- graphify reference: query, path, explain
- Frontend Architecture
- Reference Extraction
- Component Inventory
- MCP, Plugins, and Tools
- graphify reference: add a URL and watch a folder
- graphify reference: commit hook and native CLAUDE.md integration
- graphify reference: incremental update and cluster-only
- frontend-design
- responsive-qa
- visual-audit
- graphify reference: add a URL and watch a folder
- graphify reference: commit hook and native CLAUDE.md integration
- graphify reference: incremental update and cluster-only
- Visual QA Checklist
- graphify reference: GitHub clone and cross-repo merge
- graphify reference: transcribe video and audio
- component-system
- graphify reference: GitHub clone and cross-repo merge
- graphify reference: transcribe video and audio
- AGENTS.md
- rules/graphify.md
- .agents/skills/graphify/references/extraction-spec.md
- workflows/graphify.md
- .clinerules/graphify.md
- .codex/skills/graphify/references/extraction-spec.md
- WorkshopModal.tsx
- Analysis
- AnalysisComposer.tsx
- ExportModal

## God Nodes (most connected - your core abstractions)
1. `Analysis` - 26 edges
2. `Badge()` - 16 edges
3. `compilerOptions` - 16 edges
4. `Button()` - 14 edges
5. `What You Must Do When Invoked` - 12 edges
6. `What You Must Do When Invoked` - 12 edges
7. `Product` - 12 edges
8. `/graphify` - 10 edges
9. `/graphify` - 10 edges
10. `Source` - 9 edges

## Surprising Connections (you probably didn't know these)
- `handleSubmit()` --calls--> `runMockAnalysis()`  [EXTRACTED]
  src/app/App.tsx → src/services/analysisService.ts
- `AnalysisComposerProps` --references--> `AnalysisDraft`  [EXTRACTED]
  src/components/analysis/AnalysisComposer.tsx → src/types/analysis.ts
- `CompetitorDetailModalProps` --references--> `Competitor`  [EXTRACTED]
  src/components/analysis/CompetitorDetailModal.tsx → src/types/analysis.ts
- `CompetitorListProps` --references--> `Analysis`  [EXTRACTED]
  src/components/analysis/CompetitorList.tsx → src/types/analysis.ts
- `ExportModalProps` --references--> `Analysis`  [EXTRACTED]
  src/components/analysis/ExportModal.tsx → src/types/analysis.ts

## Import Cycles
- None detected.

## Communities (44 total, 12 thin omitted)

### Community 0 - "compilerOptions"
Cohesion: 0.09
Nodes (21): DOM, DOM.Iterable, ES2022, src, compilerOptions, allowJs, allowSyntheticDefaultImports, esModuleInterop (+13 more)

### Community 1 - "analysis.ts"
Cohesion: 0.11
Nodes (28): CompetitorDetailModalProps, CompetitorList(), CompetitorListProps, SourceDetailModalProps, SourceList(), SourceListProps, categories, Badge() (+20 more)

### Community 2 - "package.json"
Cohesion: 0.07
Nodes (28): lucide-react, dependencies, lucide-react, react, react-dom, devDependencies, @types/node, @types/react (+20 more)

### Community 3 - "App.tsx"
Cohesion: 0.09
Nodes (19): App(), handleSubmit(), CompetitorDetailModal(), LoadingPipeline(), ReportHeader(), SourceDetailModal(), SwotAddModal(), SwotAddModalProps (+11 more)

### Community 4 - "What You Must Do When Invoked"
Cohesion: 0.08
Nodes (24): For /graphify add and --watch, For /graphify query, For the commit hook and native CLAUDE.md integration, For --update and --cluster-only, /graphify, Honesty Rules, Interpreter guard for subcommands, Part A - Structural extraction for code files (+16 more)

### Community 5 - "compilerOptions"
Cohesion: 0.20
Nodes (9): node, vite.config.ts, compilerOptions, allowSyntheticDefaultImports, composite, module, moduleResolution, types (+1 more)

### Community 6 - "What You Must Do When Invoked"
Cohesion: 0.08
Nodes (24): For /graphify add and --watch, For /graphify query, For the commit hook and native CLAUDE.md integration, For --update and --cluster-only, /graphify, Honesty Rules, Interpreter guard for subcommands, Part A - Structural extraction for code files (+16 more)

### Community 7 - "Product"
Cohesion: 0.15
Nodes (12): Accessibility & Inclusion, Brand Commitments, Capabilities and Constraints, Evidence on Hand, Operating Context, Platform, Positioning, Product (+4 more)

### Community 9 - "graphify reference: extra exports and benchmark"
Cohesion: 0.22
Nodes (8): graphify reference: extra exports and benchmark, Step 6b - Wiki (only if --wiki flag), Step 7 - Neo4j export (only if --neo4j or --neo4j-push flag), Step 7a - FalkorDB export (only if --falkordb or --falkordb-push flag), Step 7b - SVG export (only if --svg flag), Step 7c - GraphML export (only if --graphml flag), Step 7d - MCP server (only if --mcp flag), Step 8 - Token reduction benchmark (only if total_words > 5000)

### Community 10 - "graphify reference: extra exports and benchmark"
Cohesion: 0.22
Nodes (8): graphify reference: extra exports and benchmark, Step 6b - Wiki (only if --wiki flag), Step 7 - Neo4j export (only if --neo4j or --neo4j-push flag), Step 7a - FalkorDB export (only if --falkordb or --falkordb-push flag), Step 7b - SVG export (only if --svg flag), Step 7c - GraphML export (only if --graphml flag), Step 7d - MCP server (only if --mcp flag), Step 8 - Token reduction benchmark (only if total_words > 5000)

### Community 11 - "Anlyzr2 Design System"
Cohesion: 0.29
Nodes (6): Anlyzr2 Design System, Design Thesis, Interaction, Tokens, Typography, Visual Language

### Community 12 - "graphify reference: query, path, explain"
Cohesion: 0.33
Nodes (5): For /graphify explain, For /graphify path, graphify reference: query, path, explain, Step 0 — Constrained query expansion (REQUIRED before traversal), Step 1 — Traversal

### Community 13 - "Anlyzr2 Frontend Rules"
Cohesion: 0.33
Nodes (5): Anlyzr2 Frontend Rules, Architecture, Design Direction, Product, QA

### Community 14 - "graphify reference: query, path, explain"
Cohesion: 0.33
Nodes (5): For /graphify explain, For /graphify path, graphify reference: query, path, explain, Step 0 — Constrained query expansion (REQUIRED before traversal), Step 1 — Traversal

### Community 15 - "Frontend Architecture"
Cohesion: 0.33
Nodes (5): Boundaries, Deferred Integrations, Frontend Architecture, Source Structure, Stack

### Community 16 - "Reference Extraction"
Cohesion: 0.33
Nodes (5): Extracted Patterns, Reference Extraction, Requested References, Translation for Analyzr, What Not To Copy

### Community 17 - "Component Inventory"
Cohesion: 0.40
Nodes (4): Component Inventory, Domain Components, Primitives, Shell Components

### Community 18 - "MCP, Plugins, and Tools"
Cohesion: 0.40
Nodes (4): Available But Not Needed For This Phase, Enabled and Used, Integration Constraint, MCP, Plugins, and Tools

### Community 19 - "graphify reference: add a URL and watch a folder"
Cohesion: 0.50
Nodes (3): For /graphify add, For --watch, graphify reference: add a URL and watch a folder

### Community 20 - "graphify reference: commit hook and native CLAUDE.md integration"
Cohesion: 0.50
Nodes (3): For git commit hook, For native CLAUDE.md integration, graphify reference: commit hook and native CLAUDE.md integration

### Community 21 - "graphify reference: incremental update and cluster-only"
Cohesion: 0.50
Nodes (3): For --cluster-only, For --update (incremental re-extraction), graphify reference: incremental update and cluster-only

### Community 22 - "frontend-design"
Cohesion: 0.50
Nodes (3): frontend-design, Process, Rules

### Community 23 - "responsive-qa"
Cohesion: 0.50
Nodes (3): Breakpoints, Checks, responsive-qa

### Community 24 - "visual-audit"
Cohesion: 0.50
Nodes (3): Audit Targets, Required Viewports, visual-audit

### Community 25 - "graphify reference: add a URL and watch a folder"
Cohesion: 0.50
Nodes (3): For /graphify add, For --watch, graphify reference: add a URL and watch a folder

### Community 26 - "graphify reference: commit hook and native CLAUDE.md integration"
Cohesion: 0.50
Nodes (3): For git commit hook, For native CLAUDE.md integration, graphify reference: commit hook and native CLAUDE.md integration

### Community 27 - "graphify reference: incremental update and cluster-only"
Cohesion: 0.50
Nodes (3): For --cluster-only, For --update (incremental re-extraction), graphify reference: incremental update and cluster-only

### Community 28 - "Visual QA Checklist"
Cohesion: 0.50
Nodes (3): Required Widths, Review Criteria, Visual QA Checklist

### Community 40 - "WorkshopModal.tsx"
Cohesion: 0.29
Nodes (4): RoadmapTool(), WorkshopModal(), WorkshopModalProps, WorkshopToolType

### Community 41 - "Analysis"
Cohesion: 0.13
Nodes (18): ExportModalProps, ReportHeaderProps, SwotGridProps, AppShell(), AppShellProps, ResearchBackdrop(), signals, Sidebar() (+10 more)

### Community 42 - "AnalysisComposer.tsx"
Cohesion: 0.22
Nodes (6): AnalysisComposer(), AnalysisComposerProps, PRESET_PROMPTS, AnalysisDraft, AttachedFile, ResearchFocusMode

## Knowledge Gaps
- **184 isolated node(s):** `name`, `private`, `version`, `type`, `dev` (+179 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Analysis` connect `Analysis` to `WorkshopModal.tsx`, `analysis.ts`, `App.tsx`?**
  _High betweenness centrality (0.011) - this node is a cross-community bridge._
- **Why does `AnalysisComposer()` connect `AnalysisComposer.tsx` to `App.tsx`?**
  _High betweenness centrality (0.005) - this node is a cross-community bridge._
- **What connects `name`, `private`, `version` to the rest of the system?**
  _184 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `compilerOptions` be split into smaller, more focused modules?**
  _Cohesion score 0.09090909090909091 - nodes in this community are weakly interconnected._
- **Should `analysis.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1109936575052854 - nodes in this community are weakly interconnected._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.06896551724137931 - nodes in this community are weakly interconnected._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08901515151515152 - nodes in this community are weakly interconnected._