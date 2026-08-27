# Frontend Architecture

The rebuilt frontend shifts from a single `Analysis` report prototype to a route-backed Business Project workspace.

## Source Shape

```text
src/
  app/
    App.tsx
  domain/
    project.ts
    evidence.ts
    experiment.ts
    demand.ts
    subscription.ts
  hooks/
    useProjects.ts
    useSubscription.ts
  mocks/
    mockProjects.ts
  services/mock/
    projectService.ts
    mockTransport.ts
  styles/
    globals.css
```

Legacy prototype components remain under `src/components` for reference, but the running app is now driven by `src/app/App.tsx`, `src/domain/*`, and `src/services/mock/*`.

## Boundaries

- Domain files define backend-facing frontend contracts.
- Mock services simulate async server-like behavior and future API replacement points.
- Hooks own data loading, mutations, and UI-facing async state.
- The shell derives navigation state from URL paths, not a global `PageView` string.

## Deferred

The next refactor should extract route components from `App.tsx` into feature modules and extract UI primitives from the local component functions.
