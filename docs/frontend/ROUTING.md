# Routing

The app uses URL-backed routing through the browser History API.

## Routes

- `/` workspace home
- `/projects` project library and new-project form
- `/projects/:projectId` project overview
- `/projects/:projectId/research`
- `/projects/:projectId/evidence`
- `/projects/:projectId/validate`
- `/projects/:projectId/branches`
- `/projects/:projectId/diagnosis`
- `/projects/:projectId/history`
- `/settings`

The route parser is currently local to `src/app/App.tsx`. Moving it to `src/app/router` or adopting `react-router-dom` is a clear next step if route nesting grows.
