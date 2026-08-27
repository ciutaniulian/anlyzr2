# Graph Report - anlyzr2  (2026-08-27)

## Corpus Check
- 95 files · ~203,879 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 555 nodes · 740 edges · 61 communities (43 shown, 18 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 5 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a068aeeb`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- compilerOptions
- analysis.ts
- scripts
- analysisService.ts
- What You Must Do When Invoked
- compilerOptions
- What You Must Do When Invoked
- Analyzr Product Definition
- graphify reference: extra exports and benchmark
- graphify reference: extra exports and benchmark
- Design System
- graphify reference: query, path, explain
- Anlyzr2 Frontend Rules
- graphify reference: query, path, explain
- Frontend Architecture
- Reference Extraction
- App.tsx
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
- project.ts
- AppShell
- devDependencies
- ExportModal
- projectService.ts
- Backend Requirements For The Frontend
- State Model
- Frontend QA
- Component System
- Frontend Architecture
- Demand Validation
- Evidence Model
- Routing
- BRANCH_MODEL.md
- EXPERIMENT_MODEL.md
- PROJECT_MODEL.md
- VALIDATION_ROUTER.md

## God Nodes (most connected - your core abstractions)
1. `Analysis` - 25 edges
2. `BusinessProject` - 16 edges
3. `compilerOptions` - 16 edges
4. `Badge()` - 15 edges
5. `Button()` - 14 edges
6. `What You Must Do When Invoked` - 12 edges
7. `What You Must Do When Invoked` - 12 edges
8. `useProjects()` - 11 edges
9. `mockDelay()` - 11 edges
10. `scripts` - 10 edges

## Surprising Connections (you probably didn't know these)
- `App()` --calls--> `useProjects()`  [EXTRACTED]
  src/app/App.tsx → src/hooks/useProjects.ts
- `App()` --calls--> `useSubscription()`  [EXTRACTED]
  src/app/App.tsx → src/hooks/useSubscription.ts
- `CompetitorDetailModalProps` --references--> `Competitor`  [EXTRACTED]
  src/components/analysis/CompetitorDetailModal.tsx → src/types/analysis.ts
- `ExportModalProps` --references--> `Analysis`  [EXTRACTED]
  src/components/analysis/ExportModal.tsx → src/types/analysis.ts
- `ReportHeaderProps` --references--> `Analysis`  [EXTRACTED]
  src/components/analysis/ReportHeader.tsx → src/types/analysis.ts

## Import Cycles
- None detected.

## Communities (61 total, 18 thin omitted)

### Community 0 - "compilerOptions"
Cohesion: 0.09
Nodes (21): DOM, DOM.Iterable, ES2022, src, compilerOptions, allowJs, allowSyntheticDefaultImports, esModuleInterop (+13 more)

### Community 1 - "analysis.ts"
Cohesion: 0.05
Nodes (52): CompetitorDetailModal(), CompetitorDetailModalProps, CompetitorListProps, ExportModalProps, ReportHeader(), ReportHeaderProps, SourceDetailModal(), SourceDetailModalProps (+44 more)

### Community 2 - "scripts"
Cohesion: 0.09
Nodes (21): lucide-react, dependencies, lucide-react, react, react-dom, name, private, scripts (+13 more)

### Community 3 - "analysisService.ts"
Cohesion: 0.12
Nodes (13): AnalysisComposer(), AnalysisComposerProps, PRESET_PROMPTS, mockAnalyses, pipelineSteps, delay(), listAnalyses(), runMockAnalysis() (+5 more)

### Community 4 - "What You Must Do When Invoked"
Cohesion: 0.08
Nodes (24): For /graphify add and --watch, For /graphify query, For the commit hook and native CLAUDE.md integration, For --update and --cluster-only, /graphify, Honesty Rules, Interpreter guard for subcommands, Part A - Structural extraction for code files (+16 more)

### Community 5 - "compilerOptions"
Cohesion: 0.20
Nodes (9): node, vite.config.ts, compilerOptions, allowSyntheticDefaultImports, composite, module, moduleResolution, types (+1 more)

### Community 6 - "What You Must Do When Invoked"
Cohesion: 0.08
Nodes (24): For /graphify add and --watch, For /graphify query, For the commit hook and native CLAUDE.md integration, For --update and --cluster-only, /graphify, Honesty Rules, Interpreter guard for subcommands, Part A - Structural extraction for code files (+16 more)

### Community 7 - "Analyzr Product Definition"
Cohesion: 0.25
Nodes (7): Analyzr Product Definition, Frontend Scope, Lifecycle, Mock Truth, Product Hierarchy, Readiness Bar, Users

### Community 9 - "graphify reference: extra exports and benchmark"
Cohesion: 0.22
Nodes (8): graphify reference: extra exports and benchmark, Step 6b - Wiki (only if --wiki flag), Step 7 - Neo4j export (only if --neo4j or --neo4j-push flag), Step 7a - FalkorDB export (only if --falkordb or --falkordb-push flag), Step 7b - SVG export (only if --svg flag), Step 7c - GraphML export (only if --graphml flag), Step 7d - MCP server (only if --mcp flag), Step 8 - Token reduction benchmark (only if total_words > 5000)

### Community 10 - "graphify reference: extra exports and benchmark"
Cohesion: 0.22
Nodes (8): graphify reference: extra exports and benchmark, Step 6b - Wiki (only if --wiki flag), Step 7 - Neo4j export (only if --neo4j or --neo4j-push flag), Step 7a - FalkorDB export (only if --falkordb or --falkordb-push flag), Step 7b - SVG export (only if --svg flag), Step 7c - GraphML export (only if --graphml flag), Step 7d - MCP server (only if --mcp flag), Step 8 - Token reduction benchmark (only if total_words > 5000)

### Community 11 - "Design System"
Cohesion: 0.40
Nodes (4): Design System, Motion, Principles, Tokens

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

### Community 17 - "App.tsx"
Cohesion: 0.07
Nodes (18): App(), handleCreateProject(), navigate(), notify(), decisionLabel(), NewProjectForm(), nextAction(), Overview() (+10 more)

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

### Community 40 - "project.ts"
Cohesion: 0.08
Nodes (34): BusinessCategory, Campaign, Contact, IcpProfile, OutreachMessage, Prospect, ProspectState, ReplyInsight (+26 more)

### Community 42 - "devDependencies"
Cohesion: 0.05
Nodes (37): eslint, @eslint/js, eslint-plugin-jsx-a11y, eslint-plugin-react-hooks, eslint-plugin-react-refresh, jsdom, devDependencies, eslint (+29 more)

### Community 44 - "projectService.ts"
Cohesion: 0.15
Nodes (25): ProjectDraft, Subscription, SubscriptionLimit, SubscriptionTier, useProjects(), useSubscription(), setTier(), createMockProject() (+17 more)

### Community 45 - "Backend Requirements For The Frontend"
Cohesion: 0.29
Nodes (6): B2C Validation, Backend Requirements For The Frontend, Core APIs, Demand Validation, Diagnosis, Platform

### Community 46 - "State Model"
Cohesion: 0.33
Nodes (5): Form State, Hook State, Server-Like Mock State, State Model, UI State

### Community 47 - "Frontend QA"
Cohesion: 0.33
Nodes (5): Automated Gates, Browser Coverage, Frontend QA, Manual Visual QA, Unit Coverage

### Community 48 - "Component System"
Cohesion: 0.40
Nodes (4): Accessibility Baseline, Active Primitives, Component System, Required Durable Primitives

### Community 49 - "Frontend Architecture"
Cohesion: 0.40
Nodes (4): Boundaries, Deferred, Frontend Architecture, Source Shape

### Community 50 - "Demand Validation"
Cohesion: 0.50
Nodes (3): B2B, B2C, Demand Validation

### Community 51 - "Evidence Model"
Cohesion: 0.50
Nodes (3): Entities, Evidence Model, Statuses

## Knowledge Gaps
- **246 isolated node(s):** `name`, `private`, `version`, `type`, `dev` (+241 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **18 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `devDependencies` connect `devDependencies` to `scripts`?**
  _High betweenness centrality (0.009) - this node is a cross-community bridge._
- **Why does `Analysis` connect `analysis.ts` to `analysisService.ts`?**
  _High betweenness centrality (0.008) - this node is a cross-community bridge._
- **Why does `Button()` connect `analysis.ts` to `analysisService.ts`?**
  _High betweenness centrality (0.004) - this node is a cross-community bridge._
- **What connects `name`, `private`, `version` to the rest of the system?**
  _246 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `compilerOptions` be split into smaller, more focused modules?**
  _Cohesion score 0.09090909090909091 - nodes in this community are weakly interconnected._
- **Should `analysis.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05093632958801498 - nodes in this community are weakly interconnected._
- **Should `scripts` be split into smaller, more focused modules?**
  _Cohesion score 0.09090909090909091 - nodes in this community are weakly interconnected._