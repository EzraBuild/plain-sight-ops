# AtlasOps

An incident management console for operations teams to review, triage and resolve service incidents.

Built with React 19, TypeScript and Vite.

## Requirements

- Node.js 22.13 or newer
- npm 10 or newer

## Getting started

```bash
npm install
npm run dev
```

The app runs at http://localhost:5173.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Typecheck and build for production into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | Run the TypeScript compiler without emitting |
| `npm test` | Run the test suite once |
| `npm run test:watch` | Run tests in watch mode |

## Mock API

There is no backend. The app talks to a mock API that runs in the browser through a service worker and is
seeded with 1,200 incidents. See [docs/API.md](docs/API.md) for the endpoints, error codes and the headers that
simulate failures.

## Environment variables

Copy `.env.example` to `.env.local` to override defaults.

| Variable | Default | Description |
|---|---|---|
| `VITE_ENABLE_MOCKS` | `true` | Set to `false` to skip the in-browser mock API when pointing the app at a real backend. |
