# Anlyzr2 Design System

## Design Thesis

Analyzr should feel like a premium business research workspace: quiet, precise, evidence-aware, and built for repeated use. The interface uses density and alignment as its luxury signal rather than spectacle.

## Visual Language

- Neutral-first surfaces with a warm white page and charcoal text.
- Restrained blue accent for primary action, focus, and selected state.
- Muted amber and green only for semantic SWOT and confidence signals.
- Thin borders define structure; shadows are soft and rare.
- Compact controls and panels use 8px to 12px radii.
- Avoid nested cards. Use panels for major zones and rows/lists inside them.
- Reference-inspired workspace rhythm: fixed pale sidebar, compact utility buttons, centered task statement, command-style composer, and small operational status modules.

## Tokens

```css
--bg: #f7f7f4;
--surface: #ffffff;
--surface-subtle: #f0f1ee;
--ink: #151719;
--muted: #697078;
--faint: #9aa1a8;
--line: #dedfda;
--line-strong: #c8cac4;
--accent: #1f5eff;
--accent-ink: #ffffff;
--accent-soft: #e8efff;
--good: #16805a;
--risk: #b45309;
--bad: #b42318;
--radius-sm: 8px;
--radius-md: 10px;
--radius-lg: 12px;
--shadow-soft: 0 18px 45px rgba(20, 24, 30, 0.08);
```

## Typography

- Font: Aptos / Segoe UI Variable / system sans stack.
- Base body: 14px to 15px, 1.45 line-height.
- Workspace labels: 11px to 12px, medium weight, uppercase only when useful for compact metadata.
- Panel headings: 14px to 18px, semibold.
- Main title: 28px to 36px desktop, 22px to 26px mobile.
- Use tabular numerals for counts, confidence, and source years.

## Interaction

- Buttons are compact, with visible focus rings.
- Hover states should change background or border subtly.
- Loading states should show staged progress, not vague spinners.
- Error states should name recovery and preserve user input.
- History items should be reopenable and visibly selected.
- Composer controls should feel like a research command surface, not a chat box.
- Motion is background-first and restrained: the research field breathes slowly, the dotted signal map drifts behind content, and the composer edge scans quietly. Reduced-motion users get the static composition.
