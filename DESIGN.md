# Anlyzr design system

<!-- impeccable:design-schema 1 -->

## Cobalt

Anlyzr is a workspace for testing business ideas. The interface leads with the current hypothesis, the evidence behind it, and the next action a founder can take. Cool paper, blue-grey ink, and thin rules connect the workspace screens. Cobalt identifies actions, focus, and selections.

## Color and surfaces

| Role | Source token | Use |
| --- | --- | --- |
| Paper | `--bg` | Workspace canvas |
| Raised paper | `--surface-solid` | Forms and interactive panels |
| Tinted paper | `--surface-subtle` | Navigation and grouped controls |
| Graphite | `--bg-elevated` | Dark brand and utility surfaces |
| Ink and secondary text | `--ink`, `--muted` | Headings, body text, and metadata |
| Rules | `--line`, `--line-strong` | Row separators and control edges |
| Cobalt | `--accent`, `--accent-soft` | Primary actions, focus rings, and current selections |
| Status | `--good`, `--warn`, `--bad` | Outcome text accompanied by its label |

Use a neutral surface step or a single hairline to group information. Use bevelled opposite corners on the composer and key panels where the browser supports corner shapes. Standard radii are 4px, 6px, and 8px.

## Typography and layout

- Familjen Grotesk for headings, IBM Plex Sans for interface copy, and JetBrains Mono for code.
- Use sentence case for labels and tabular numerals for confidence, counts, and credits.
- The desktop workspace pairs a fixed-width navigation column with a centered content area. On small screens, navigation uses a drawer and the composer and scenario rows stack.
- The home screen leads with the idea composer and a ruled list of recent scenarios. Project overview leads with the active hypothesis, its rationale, and the next test.

## Controls and motion

- Primary controls are solid cobalt keys. Secondary controls use paper and a visible edge. Current navigation uses a pale cobalt fill.
- Focus appears instantly as a visible outline. Disabled and pending controls keep an explicit state.
- Use short press feedback and honor reduced motion. The home question advances on demand.

## Exports

The semantic tokens live in `src/styles/globals.css`.
