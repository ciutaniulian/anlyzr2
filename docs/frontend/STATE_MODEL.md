# State Model

State is separated into server-like mock data, route state, local UI state, and temporary form state.

## Server-Like Mock State

`src/services/mock/projectService.ts` owns in-memory projects and subscription state. Its exported functions are asynchronous so future API adapters can preserve the same call shape.

Contracts include:

- `listProjects()`
- `getProject(projectId)`
- `createProject(draft)`
- `runMockResearch(projectId)`
- `approveCampaign(projectId, campaignId)`
- `createBranch(projectId)`
- `launchMarketingExperiment(projectId)`
- `getSubscription()`
- `updateSubscription(tier)`

## Hook State

- `useProjects()` owns project list, loading, working, error, and project mutations.
- `useSubscription()` owns tier and credits.

## UI State

`App.tsx` owns mobile navigation visibility, command palette visibility, and transient toast notices.

## Form State

`NewProjectForm` owns draft idea and target customer input. Ctrl/Cmd+Enter submits the form.
