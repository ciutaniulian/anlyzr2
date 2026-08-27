# Frontend Architecture

## Stack

Anlyzr2 uses React, TypeScript, and Vite. The current phase is frontend-only with typed mock data and mock services.

## Source Structure

```text
src/
  app/
    App.tsx
  components/
    shell/
    analysis/
    ui/
  data/
    mockAnalyses.ts
  services/
    analysisService.ts
  types/
    analysis.ts
  styles/
    globals.css
```

## Boundaries

- `types/analysis.ts` defines durable frontend domain contracts.
- `data/mockAnalyses.ts` holds realistic typed fixtures.
- `services/analysisService.ts` simulates async workflows and is the future replacement point for backend integrations.
- `components/ui` contains visual primitives only.
- `components/analysis` contains product-specific workspace components.
- `components/shell` owns navigation, responsive layout, and app framing.

## Deferred Integrations

- Spring Boot API
- JWT authentication
- Tavily search
- OpenAI analysis generation
- Database persistence

The UI should not assume these are present. Mock services should preserve the shape of future integration boundaries.
