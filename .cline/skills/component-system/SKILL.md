# component-system

Use this skill when creating or changing reusable UI components in Anlyzr2.

## Component Rules

- Components should be typed, focused, and named for their product role.
- Keep primitives minimal: button, input, badge, progress, panel, navigation item, and section header.
- Keep domain components separate from primitives: SWOT, competitors, sources, history, analysis composer, and loading pipeline.
- Prefer props that describe state and intent rather than visual one-offs.
- Do not introduce a new visual treatment unless it can be documented in `docs/design/COMPONENT_INVENTORY.md`.
