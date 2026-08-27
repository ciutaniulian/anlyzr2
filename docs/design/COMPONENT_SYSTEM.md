# Component System

The current foundation keeps primitives lightweight inside `src/app/App.tsx` while the domain structure stabilizes. These primitives should be extracted into `src/components/ui` as the next implementation step.

## Active Primitives

- Navigation button
- Status badge
- Metric
- Panel header
- Empty state
- Inline empty state
- Command palette
- Project tab bar
- Score meter
- Project row

## Required Durable Primitives

The frontend contract calls for Button, IconButton, Input, Textarea, Select, Checkbox, Radio, SegmentedControl, Tabs, Badge, Status, Tooltip, Popover, Modal, Drawer, CommandPalette, Panel, Table, DataRow, SearchInput, FilterBar, EmptyState, ErrorState, Skeleton, Progress, Toast, Metric, EvidenceIndicator, SourceStatus, ConfidenceIndicator, Timeline, and Breadcrumbs.

## Accessibility Baseline

Controls must be keyboard reachable, focus visible, and named by action. The command palette supports Ctrl/Cmd+K, Escape, ArrowUp, ArrowDown, and Enter in the rebuilt app.
