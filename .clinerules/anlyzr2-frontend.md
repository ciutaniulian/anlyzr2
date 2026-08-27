# Anlyzr2 Frontend Rules

This project is a fresh premium frontend implementation for Analyzr. Do not inherit old Analyzr UI code or visual habits unless the user explicitly asks.

## Product

- Analyzr validates rough business ideas for a target market.
- The core workspace returns SWOT, competitors, sources, and analysis history.
- Current phase is frontend-first only with typed mock data and mock services.
- Do not integrate Spring Boot, JWT, Tavily, OpenAI, or a database in this phase.

## Design Direction

- Build a premium professional research workspace, not a chatbot and not a generic SaaS dashboard.
- Keep the interface calm, precise, medium-high density, neutral-first, and restrained.
- Use compact controls, subtle borders, minimal shadows, strong alignment, and clear hierarchy.
- Avoid excessive cards, nested cards, oversized rounded panels, glowing UI, generic AI gradients, fake stats, emoji icons, and marketing copy.
- Use one icon family across the app.

## Architecture

- Prefer React + TypeScript + Vite.
- Keep services mocked behind typed interfaces.
- Keep domain data in typed fixtures, not inline across components.
- Split shell, workflow, report, and shared UI components by responsibility.
- Every important interaction should be exercisable in-browser without backend services.

## QA

- Run the app locally and inspect at 1440, 1024, 768, and 390 widths.
- Check hierarchy, typography, spacing, density, alignment, color discipline, interaction states, responsiveness, and accessibility.
- Iterate after browser inspection.
