# Component Inventory

## Primitives

- `Button`: compact command button with primary, secondary, ghost, and danger variants.
- `Badge`: small status or category marker.
- `Panel`: flat white workspace zone with subtle border and optional header.
- `TextField` and `TextArea`: compact form controls with strong focus state.
- `ProgressStep`: staged analysis pipeline row.

## Shell Components

- `AppShell`: responsive app frame with sidebar, top utility row, main workspace, and right insight rail.
- `Sidebar`: brand, primary navigation, compact workspace status, and history preview.
- `ResearchChecklist`: compact sidebar readiness module inspired by the reference dashboard's setup card, translated to analysis workflow language.
- `MobileTopbar`: small-screen navigation and current context.

## Domain Components

- `AnalysisComposer`: captures business idea and target market, supports mock loading and error.
- `LoadingPipeline`: staged research progress with source discovery, competitor mapping, SWOT synthesis, and report assembly.
- `ReportHeader`: current analysis metadata, confidence, source count, and actions.
- `SwotGrid`: four-quadrant SWOT summary.
- `CompetitorList`: competitor rows with website, summary, strengths, weaknesses, and relevance.
- `SourceList`: evidence rows with source type, publisher, year, confidence, and citation availability.
- `HistoryRail`: saved analyses and reopen controls.
- `EmptyState`: quiet first-run state for no active report.
- `ErrorNotice`: recoverable mock failure state.
