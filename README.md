# AtlasOps

An incident management console for operations teams: review incidents quickly, triage them, track who owns
them, and keep working when the network is slow or requests fail.

- Live demo: https://atlasops-two.vercel.app
- Component docs (Storybook): https://atlasops-two.vercel.app/storybook/
- Mock API reference: [docs/API.md](docs/API.md)

![Incident list in the light theme](docs/screenshots/list-light.png)

![Incident list in the dark theme](docs/screenshots/list-dark.png)

![Detail panel open over the list, dark theme](docs/screenshots/detail-dark.png)

<p>
  <img src="docs/screenshots/mobile-light.png" alt="Incident list at phone width, light theme" width="300" />
  <img src="docs/screenshots/mobile-dark.png" alt="Incident list at phone width, dark theme" width="300" />
</p>

## 1. Overview

AtlasOps is a single-page React app. There is no backend: a mock API built with
[Mock Service Worker](https://mswjs.io) runs inside the browser, seeded with 1,200 incidents, with realistic
latency, occasional failures and simulated teammates making changes in real time.

Main workflows:

- **See where things stand.** Cards above the list show open incidents by severity, how many still need
  acknowledging, the average time to acknowledge and to resolve over the last 7 days, and new incidents per
  hour over the last day. The first two cards filter the list, and all of them update as changes happen. A
  heatmap shows new incidents for every hour of the last 7 days; choosing an hour filters the list to it.
  Next to it, a terminal-style feed logs changes as they happen, yours and your teammates', newest at the bottom.
- **Find incidents.** Search by ID, title, service or assignee; filter by status, severity and service; sort
  and page through results. The whole view lives in the URL, so it can be shared and the back button works.
- **Save views.** Four suggested views, plus your own named ones, bring back a set of filters and a sort in
  one click. Saved views are kept in the browser.
- **Work an incident.** Open it in a side panel over the list, move it through the status workflow, assign
  or reassign it, and add notes. Changes show up immediately and roll back with an explanation if the server
  rejects them. A bar under the status shows how long the incident spent in each status.
- **Change many at once.** Tick incidents (or press X on one) and change their status or assignee together.
  Every row updates immediately and rolls back on its own if the server rejects it. One toast sums up the
  result, with a Retry button for anything that failed.
- **Do anything from the keyboard.** Ctrl+K (Cmd+K on a Mac) opens a command palette: find an incident by ID
  or text, change the status or assignee of the open one, add a note, apply a view, or switch theme.
  Single-key shortcuts cover the common moves (J and K between incidents, A to acknowledge, R to resolve, M
  to take it, N for a note), and ? lists them all.
- **Alerts for critical incidents.** Turn on the bell in the header to be alerted about each new critical
  incident a teammate or the on-call system reports: a system notification when the tab is in the background,
  a toast when it's open, either one opening the incident. The Mock API panel can page one to try it.
- **Keep working offline.** If the connection drops, a banner says so and counts the changes waiting. Changes
  still show straight away and are sent in order once the connection is back; closing the tab with changes
  waiting asks first. The Mock API panel can switch the connection off to try it.
- **Roles.** Viewer, responder or admin, picked in the Mock API panel. The UI only offers what the role
  allows and says why something is missing; the mock server refuses anything else with a 403.
- **Report an incident.** A validated form that can't be submitted twice and keeps your input if saving
  fails.

It comes in light and dark themes, plus a System option that follows your operating system.

### Stack

| Dependency | Why |
|---|---|
| React 19, TypeScript 6 (strict) | Required stack. Strict mode plus `noUncheckedIndexedAccess`; no `any`, no type suppressions. |
| Vite 8 | Fast dev server and build for a client-only app. |
| React Router 7 | URL-driven screens, nested routes for the detail panel, route-level error boundaries and lazy routes. |
| TanStack Query 5 | Server state: caching, request deduplication, cancellation, retries and optimistic updates. |
| Zod 4 | One schema set for the API contract. It validates responses in the client and requests in the mock server, and drives form validation. |
| React Hook Form | Form state with little re-rendering; pairs with the same Zod rules. |
| Radix Dialog, Popover and Dropdown Menu | Focus trapping, Escape handling, menu keyboard support and positioning are easy to get subtly wrong by hand. |
| cmdk | The command palette's combobox and listbox semantics and arrow-key movement; the same library behind shadcn/ui's Command. |
| Tailwind CSS 4 | Styling with design tokens for light and dark themes, no CSS files per component. |
| Geist and Geist Mono | The typeface pair, self-hosted through Fontsource so it works under the Content Security Policy. |
| Sonner, Lucide | Accessible toasts; tree-shaken icons. |
| MSW 2 | The mock API, shared by the browser, the hook tests and the integration tests. |
| Vitest, Testing Library, user-event, axe-core | Tests that drive the real app like a user and check accessibility. |
| ESLint | Type-aware TypeScript rules, React Hooks rules and accessibility rules (jsx-a11y). |

## 2. Setup

Requires Node.js 22.13 or newer and npm.

```bash
npm ci              # install exact versions from the lockfile
npm run dev         # development server at http://localhost:5173
npm test            # run the test suite once
npm run build       # typecheck, then build for production into dist/
npm run preview     # serve the production build at http://localhost:4173
```

Other scripts:

| Command | What it does |
|---|---|
| `npm run typecheck` | Run the TypeScript compiler without emitting |
| `npm run lint` | Run ESLint; any warning fails it |
| `npm run test:watch` | Run tests in watch mode |
| `npm run test:e2e` | Build the app and run the Playwright end-to-end tests in Google Chrome |
| `npm run check:contrast` | Check the UI's color pairs against WCAG AA |
| `npm run check:size` | Check the production build against its size budget (run after `npm run build`) |
| `npm run storybook` | Component docs and stories at http://localhost:6006 |
| `npm run build-storybook` | Build the Storybook into `storybook-static/` |

The mock API runs in a service worker, which browsers only allow on `localhost` or HTTPS. Some private browsing
modes block service workers; the app then explains this instead of showing a blank page.

### Environment variables

Copy `.env.example` to `.env.local` to override defaults. No secrets are needed.

| Variable | Default | Description |
|---|---|---|
| `VITE_ENABLE_MOCKS` | `true` | Set to `false` to skip the in-browser mock API when pointing the app at a real backend. |

### Deployment

The app is a static site on Vercel. `vercel.json` sends every path to `index.html` (so deep links work),
caches hashed assets for a year, never caches the service worker, and sets a Content Security Policy and other
security headers.

The same build publishes the Storybook at `/storybook/`. Storybook's pages use inline scripts and frame each
other, so that path gets its own policy allowing both; the app keeps the strict one.

Vercel is connected to the GitHub repository: every pull request gets its own preview deployment, and every
merge to `main` deploys to production automatically. Previews require a Vercel login; production is public.
To deploy by hand instead (the Vercel CLI must be logged in and linked to the project):

```bash
npx vercel deploy --prod
```

## 3. Architecture

### Project structure

```text
src/
  api/               HTTP contract: Zod schemas, list query model, fetch client, endpoints, errors
  domain/            Pure incident rules shared by the UI and the mock server
  features/
    incidents/
      api/           Query keys, cache helpers, query and mutation hooks, real-time sync
      list/          List screen: URL state, search, filters, table and cards, pagination
      detail/        Detail panel: status, assignee, timeline, notes
      create/        Create form
      components/    Badges and people display shared by the screens
    reference-data/  Users and services queries
    command-palette/ Ctrl+K palette: incident search, actions, views, theme
    session/         Who is signed in, their role and what it allows
  components/        App-wide UI: buttons, form controls, side sheet, feedback states, announcer
  app/               Routes, layout, providers, error pages, dev-only mock API controls
  lib/               Query client, formatting, hooks, ids, a request limiter, the simulated session
  mocks/             MSW handlers, in-memory store, seed generator, failure simulation
  test/              Test setup and helpers
docs/API.md          Mock API reference
scripts/             Contrast check
```

### Component boundaries

- `api/` and `domain/` contain no React. The app and the mock server both import them, so they can't drift
  apart on validation rules, status transitions or sort order.
- Screens only reach the server through the hooks in `features/incidents/api`. No component calls `fetch`.
- `components/ui` is generic and knows nothing about incidents. Feature folders own their screens.
- The detail panel is a child route of the list (`/incidents/:id`), so the list stays mounted behind it with
  its scroll position, filters and page intact.

### Data fetching and caching

All server state goes through TanStack Query.

- **Requests** have a 10 second timeout and accept the caller's abort signal. Every response is validated
  against its Zod schema; anything unexpected becomes an error instead of reaching the UI. All failures are an
  `ApiError` with a kind: `http`, `network`, `timeout`, `aborted` or `invalid-response`.
- **Deduplication and freshness.** Components asking for the same data share one request. Incident data is
  fresh for 15 seconds, users and services for 5 minutes.
- **No stale overwrites.** Each list query has its own cache key, so a slow response for an old search can't
  replace a newer one. When the query changes, the old request is aborted.
- **No flashing.** The previous page stays visible while the next one loads, and the detail panel renders
  straight from the list row while its own request is in flight.
- **Retries.** Network errors, timeouts and 5xx responses are retried twice. Client errors (4xx) never are.
- **Optimistic mutations.** Status, assignee and note changes update every cached copy of the incident (detail
  and any list page) immediately. On failure, each change reverts only the field it touched, and only if that
  field still holds its optimistic value. Status and assignee changes to the same incident run one at a time and
  send the version cached when they start, so "acknowledge, then assign to me" never conflicts with itself.
  After the last pending change settles, the incident and the lists are refetched.
- **Real-time updates.** One server-sent events connection for the whole app. Events update cached incidents
  only when they carry a newer version, and mark lists stale without refetching, so the table doesn't move
  under the user's cursor. A banner offers a refresh when teammates change incidents the current page doesn't
  show. After a reconnect everything is refetched, since events may have been missed.

### State ownership

| Kind | Lives in | Examples |
|---|---|---|
| Remote server state | TanStack Query | Incidents, users, services |
| URL state | Search params and route params | Search, filters, sort, page, page size, open incident |
| Form state | React Hook Form | Create form, note box |
| Local component state | `useState` | Search text before the debounce, the picked assignee before Save, popover open state |
| Shared client state | React context and one external store | Live connection status and events, screen reader announcer, mock API settings |
| Browser storage | `localStorage` | Theme, saved views (read through `useSyncExternalStore`), mock API settings |

There is no global state library. Almost all state is server state or URL state, and the shared client state
that remains is small and has one writer each.

### URL state

- Everything about the list view is in the query string. Defaults are left out to keep links short.
- The URL is untrusted input. It goes through a lenient parser that drops unknown filter values, bad sort
  fields and invalid page numbers, and puts filters in a fixed order so equivalent URLs share a cache entry.
- Typing a search replaces the history entry instead of adding one per keystroke. Other changes add an entry,
  so the back button steps through them.
- Any change except paging returns to page 1. A link to a page past the end moves to the last page.
- Links into the detail panel carry the list's query string, so closing the panel restores the exact view.
- A saved view stores the same query string, without the page, in `localStorage`. It is read back through the
  same lenient parser, because stored data is no more trustworthy than a URL: another tab, an older version or
  a hand edit can leave anything there. Other tabs pick up changes through the `storage` event.

### Forms

- React Hook Form with a Zod resolver. Length limits and messages come from the same request schema the mock
  server uses, so client and server always agree.
- A shared `Field` component links each control to its label, hint and error through `aria-describedby`, and
  sets `aria-invalid`. Optional fields are marked "(optional)".
- On a failed submit, focus moves to the first invalid field in on-screen order, whether the client or the
  server rejected it. Other server errors go to a focused error summary, and the user's input is kept.
- Duplicate submissions are blocked by disabling the form while saving, by a synchronous guard flag, and by an
  idempotency key per payload, which also makes the automatic retry of a lost response safe.

### Error handling

- Users never see server messages, stack traces or error names. `getErrorMessage` maps every failure to
  plain-language copy.
- The list shows an error with a retry button, or, if a refresh fails, keeps the last results with a warning.
  The detail panel handles "not found" and refresh failures the same way.
- Failed changes raise a toast from one `MutationCache` handler, so they're reported even if the component that
  started them has unmounted. The note box and the create form also show the error inline.
- Route error boundaries are nested: a broken detail panel keeps the list, a broken page keeps the header, and
  only a broken layout replaces the whole screen. A code chunk that fails to download gets its own message.

### Mock API

See [docs/API.md](docs/API.md) for endpoints, error codes and failure controls. In short:

- 1,200 incidents from a seeded random generator; the same seed always produces the same data.
- 200 to 1,200 ms latency, 3% random server errors and 3% random edit conflicts in the browser. Tests are fully
  deterministic.
- `X-Mock-Delay`, `X-Mock-Failure` and `X-Mock-Conflict` headers force specific behavior.
- The **Mock API** button in the header changes latency, error and conflict rates, and turns the simulated
  teammates on or off, so rollbacks and error states are easy to try.

### Styling

A minimal black-and-white look: Geist for text, Geist Mono for IDs, timestamps and small uppercase labels, thin
borders instead of shadows, and near-square corners.

- **Design tokens.** Colors are shadcn-style tokens (`background`, `foreground`, `muted`, `border`, `input`,
  `ring`, `primary`, `destructive`), defined once per theme in `src/styles/index.css` and exposed as Tailwind
  colors. Components never use raw palette colors, except the severity and status badges, which carry their own
  light and dark variants.
- **Corners.** All corner radii derive from one `--radius` variable. Raise it to soften the whole UI.
- **Card details.** The overview cards carry heavier bracket marks on their corners, a `////` hatch fading out
  from the top corner, and a field of small squares along the bottom that keep lighting up and fading out
  (`src/components/ui/decor.tsx`). The hatch and the dot grid are SVG tiles used as masks over theme colors, so
  they stay crisp and follow light and dark mode. The twinkle is CSS that only animates opacity, about 36 dots
  per card, and stops for reduced motion. All of it is hidden from screen readers and lets clicks through.
  The notice about changes teammates made has the brackets and hatch too.
- **Light, dark and system themes.** The toggle in the header follows shadcn/ui's mode toggle. The choice is
  saved in the browser, and System follows the OS setting, including live changes. A tiny same-origin script
  (`public/theme.js`) applies the saved theme before the app loads so dark mode never flashes white.
- **Primitives.** Tailwind utility classes with a few shared primitives (button variants, form controls, side
  sheet, notices) instead of a component library. Radix provides behavior only. Native `select`, checkbox and
  radio inputs are used wherever possible because they're accessible on every platform.
- Interactive elements share one high-contrast focus ring, and animations only run when the user hasn't asked
  for reduced motion.

## 4. Important decisions

1. **Vite single-page app instead of Next.js.** This is an internal tool behind a login, so server rendering
   adds little, and the mock API has to run in the browser anyway. The deployment is a static site with no
   functions. The cost is no server-rendered first paint, which doesn't matter here.

2. **Server-side pagination instead of a virtualized list.** Pages hold 25 rows by default and at most 100, so
   the DOM stays small without virtualization. A real `<table>` keeps correct table semantics, arrow-key row
   navigation and the browser's find-in-page. The cost is that users can't scroll through all 1,200 incidents
   in one view.

3. **Field-level rollback instead of cache snapshots.** Restoring a snapshot after a failed change would also
   undo any other change made while the request was in flight. Reverting only the touched field, and only if
   it still holds the optimistic value, lets a status change fail without undoing a reassignment. The cost: a
   queued change sends the version cached when it starts, so a teammate's edit arriving in that same second
   isn't detected as a conflict.

4. **Real-time events don't refetch lists.** Rows already on screen update in place. Changes that would move
   rows or change which ones match the filters only mark the list stale and show a refresh banner, so the table
   never shifts while someone is reading or clicking it. The cost is that the list can briefly lag behind.

5. **A seeded generator instead of faker.** The mock API ships in the deployed demo, so faker would add
   megabytes to what users download. A small seeded generator gives deterministic, realistic data at a fraction
   of the size.

6. **An explicit Save button for reassignment.** On some platforms the arrow keys change a closed select's
   value immediately, so saving on `change` would let keyboard users reassign by accident.

7. **No global state library.** See [State ownership](#state-ownership).

8. **Bulk changes reuse the single-incident mutations instead of a bulk endpoint.** The API has no bulk
   endpoint, and adding one to the mock would mean designing a backend the brief doesn't ask for. So a bulk
   change runs one status or assignee mutation per incident, built from the same options as the detail panel:
   each gets its optimistic update straight away, its own version check, its own rollback, and the same
   per-incident scope that keeps it in line with edits made in the panel. A limiter keeps at most four
   requests in flight, the batch reports one toast instead of one per incident, and it refetches once at the
   end. The cost is one request per incident, which a real bulk endpoint would avoid.

9. **One permission table, enforced by the server, followed by the UI.** `src/domain/permissions.ts` says what
   each role may do, and both sides import it. The mock server checks every change and answers `403 FORBIDDEN`;
   the UI leaves out what the role can't do and says why in a line of text, rather than showing disabled
   buttons. The role comes from `GET /api/me`, not from the client, and until it has loaded the UI offers no
   changes at all, so a control never appears and then vanishes. If the role changes under an open page, the
   server still refuses and the change rolls back with an explanation. The cost: on a cold load the action
   buttons appear a moment after the panel.

10. **A stats endpoint instead of counting on the client.** The client only ever holds one page, so counting
    open incidents or averaging response times itself would mean downloading all 1,200. `GET
    /api/incidents/stats` returns the overview numbers instead. The query sits under the incidents key, so every
    change made in the app refetches it, and real-time events refetch it straight away: counts can't shift a
    row under the cursor, unlike the list. The mock measures its time windows on the seed's timeline, so tests
    seeded at a fixed date get the same numbers every run.

11. **Offline changes are TanStack Query's paused mutations, kept in memory.** While the browser is offline,
    mutations pause instead of failing, after their optimistic update has already been applied, and resume in
    order on reconnect. Each sends the version cached when it actually goes out, so a teammate's edit made in
    the meantime still comes back as a conflict and rolls back. TanStack Query assumes it is online until told
    otherwise, so the app starts from `navigator.onLine`. The queue lives in the tab only: persisting it (to
    IndexedDB, with mutation defaults so paused mutations can be rebuilt after a reload) would let changes
    survive closing the tab, but it needs care with idempotency and was out of scope. Instead, closing the tab
    with changes waiting asks for confirmation.

Version choices: MSW is pinned to 2.15 because 3.0 was days old when the project started. TypeScript stays on
6.0, the newest release the wider tooling (such as typescript-eslint) supports, rather than the new native 7.0
compiler. React Router 7 is used rather than 8 because it is still maintained and its API is stable and well
known.

## 5. Performance

**Dataset.** 1,200 seeded incidents, in development, in tests and in the deployed demo.

**What keeps it responsive:**

- Filtering, sorting and paging happen in the mock server, so the page renders at most 100 rows.
- Search waits 300 ms after typing stops and sends one request for the finished term. A test checks this.
- Superseded requests are aborted; the previous page stays on screen while the next loads.
- Table rows are memoized, and cache updates replace only the changed incident object, so a real-time update
  to one incident re-renders one row.
- Real-time events patch the cache instead of triggering refetches.
- The detail panel, the create form and the mock API controls are code-split. The list preloads the panel when
  the browser is idle, so the first open doesn't wait on a download.

**What I measured and changed.** A source-map breakdown of the production build showed the main chunk at
666 KB minified (208 KB gzipped) with a Vite size warning. Moving the detail panel and form code into lazy
chunks and React into its own long-cached chunk brought first-load app JavaScript to about 191 KB gzipped
(React 68 KB, app 123 KB) plus 7 KB of CSS, with no chunk over the warning limit. The demo also loads the mock
API (167 KB gzipped, mostly MSW and its cookie handling) before the first render. A build against a real
backend wouldn't include it.

**Size budget.** The bonus features (command palette, overview, roles and the rest) have since grown the app
entry to about 146 KB gzipped, so first load is now about 221 KB including React, the CSS and the runtime.
`npm run check:size` gzips every chunk and fails CI if one passes its budget, or if everything `index.html`
loads passes 255 KB. The budgets sit about 10% above the current sizes, so growth stays a decision rather than
an accident.

**Intentionally not done:**

- Virtualization (see decision 2).
- Rewriting the schemas for `zod/mini` to save a few KB: a large change for a small gain.
- Dropping `tailwind-merge` (a few KB gzipped): it resolves conflicting classes when components accept
  overrides.

**Not measured:** render timings with the React Profiler, or a Lighthouse audit.

## 6. Accessibility

**Keyboard**
- Every control is reachable with Tab, behind a "Skip to main content" link.
- In the list, the up and down arrow keys move between incidents and Enter opens one.
- Escape closes the detail panel and filter popovers. Ctrl+Enter (Cmd+Enter on macOS) adds a note.
- Ctrl+K (Cmd+K) opens the command palette from anywhere, including over the detail panel. X selects the
  focused incident for a bulk change.
- Single-key shortcuts (press ? for the list) never fire while typing in a field, with a modifier held, or
  inside a menu. Because speech input and some assistive tools send letters as keystrokes, a switch in the ?
  dialog turns them off (WCAG 2.1.4). Controls with a shortcut expose it through `aria-keyshortcuts`, and the
  command palette shows it next to each command.

**Focus management**
- The detail panel traps focus and, when closed, returns focus to the row that opened it, or to that
  incident's row after a direct link.
- Removing a filter chip moves focus to the next chip.
- The status and assignee controls keep focus inside themselves when their buttons change.
- Clearing the search returns focus to the search box.
- The command palette and the ? dialog return focus to wherever it was when they opened, even when opened from
  the keyboard; Radix on its own would send it to the palette's header button, or to the page for the ?
  dialog, which has no button. "Add a note" is the exception: it moves focus to the note box. When the bulk
  action bar goes away, focus moves to the first checkbox instead of the page.

**Forms**
- Every control has a visible label.
- Hints and errors are linked through `aria-describedby`, and invalid fields get `aria-invalid`.
- Severity is a fieldset with a legend.
- Focus moves to the first invalid field, or to the error summary.

**Not color alone**
- Severity and status always pair an icon and a text label with the color.
- The open incident's row has an "Open" label, a side bar and `aria-current`.

**Announcements**
- Confirmed status changes, assignments and notes are announced through a polite live region.
- Losing the connection is announced; getting it back shows a toast saying how many changes are being sent.
- Errors appear as toasts.
- The result count updates in a status region.
- The announcer and the toast region stay available to screen readers while the detail panel hides the rest
  of the page.

**Semantics**
- The table has a caption, column headers and `aria-sort`.
- The page has header, nav and main landmarks.
- Each page sets its own document title.

**Contrast**
- `npm run check:contrast` checks 40 color pairs against WCAG AA in both themes. It reads the design tokens
  straight from the stylesheet and blends translucent badge backgrounds over the page, as the browser does.
- It found two failures, placeholder text and an inactive sort icon, plus input borders below the 3:1 needed
  to identify a field. All three were fixed.

**Tooling**
- axe-core runs in the integration tests on the list, the open detail panel and the create form with errors
  showing, with zero violations.
- Tests query by role and accessible name, so mislabelled controls fail them. That is how two buttons that were
  both named "Severity" were found.
- ESLint runs eslint-plugin-jsx-a11y on every change. It caught `aria-invalid` on the severity radio buttons,
  which ARIA doesn't support there; the error is linked to the group instead.
- The end-to-end tests run axe in Chrome on the list with incidents selected, the detail panel, the create
  form with errors, the views menu and the command palette, in both themes. No violations. Its contrast check
  is only partial, though: axe 4.13 can't read the `oklch(... none)` colors Tailwind's grays compute to, so it
  marks most text as "needs review" rather than passing or failing it. `npm run check:contrast` is what
  actually covers contrast.

**Known limitations**
- Not yet tested with a screen reader (NVDA, JAWS or VoiceOver).
- The phone layout was checked in Chrome at 390 px wide (see the screenshots), but not yet on a real device.
- Relative times ("5 minutes ago") only refresh when the data changes.

## 7. Testing

```bash
npm test
```

170 tests in 25 files, all deterministic: seeded data, no latency and no random failures. Slow or failing
responses are set up per test.

```bash
npm run test:e2e
```

28 Playwright tests run against a production build in Google Chrome, with the mock API in its real service
worker. They cover what jsdom can't: the service worker and the live-update stream, reloads and the back
button, a phone-sized viewport with touch, and axe in both themes. They use the Chrome
that is already installed, locally and on GitHub's runners, so no browser has to be downloaded.

**CI.** GitHub Actions (`.github/workflows/ci.yml`) runs two jobs on every pull request and every push to
`main`: lint, typecheck, tests, the contrast check, the build, the size budget and a Storybook build; and the
end-to-end tests, which upload a report when they fail.

**Storybook.** Stories cover the primitives (buttons, feedback, form fields, the card details) and the incident
pieces (badges, the activity heatmap, time in each status), with a light and dark toggle and auto-generated
docs pages. The Accessibility panel runs axe on every story, and all of them pass WCAG 2.1 A and AA.

| Level | Covers | Files |
|---|---|---|
| Unit | URL parsing and serialization, retry policy, applying real-time events to the cache, the request limiter, the permission table, duration formatting | `list-query`, `query-client`, `realtime`, `async`, `permissions`, `format` |
| Contract | The mock API over real `fetch`: search, filters, stable paging, validation, conflicts, idempotency, failure injection, the SSE stream | `mocks/*.test.ts` |
| Hook | Request cancellation, optimistic updates, rollback, overlapping changes, a lost response retried without a duplicate | `features/incidents/api/*.test.tsx` |
| Integration | The full app (routes, providers, toasts) driven with user-event | `incident-list`, `incident-detail`, `create-incident`, `saved-views`, `bulk-actions`, `command-palette`, `roles`, `shortcuts`, `overview`, `offline`, `app`, `theme` |
| End to end | The production build in Chrome: overview, list, detail panel, create form, saved views, bulk actions, command palette, roles, keyboard shortcuts, offline, live updates, phone layout, axe in both themes | `e2e/*.spec.ts` |

The integration tests cover what the brief asks for and more:
- list rendering
- debounced search and filters
- a successful optimistic status change
- a rolled-back change after a real 409, with its error toast
- form validation with focus management
- keyboard navigation and the dialog's focus trap and focus return

**Why these levels.** Integration tests through the real app give the most confidence per test and check
accessible names along the way. Unit tests cover pure logic with many edge cases. Contract tests make sure the
mock API is a trustworthy stand-in. Hook tests cover concurrency cases that are hard to set up through the UI,
such as two changes in flight at once.

Before the end-to-end tests existed, a scripted 83-step QA run in Chrome against the deployed app found one
real bug, since fixed: a change made in the first second after opening an incident didn't show instantly.

**Not covered:**
- Firefox and Safari. The end-to-end tests run in Chrome only.
- Visual regression and performance tests.

## 8. Incomplete work

**Missing requirements.** None that I know of. The phone layout has been checked in Chrome at phone width,
but not on a real device.

**Known limitations**
- Data lives in memory: reloading the page resets it, and each tab has its own copy.
- Changes made offline also live only in the tab. Closing it while they wait loses them, though the browser
  asks first.
- MSW 2.15 doesn't mark a cancelled event stream as closed, so the mock ends its stream itself when the
  connection drops; otherwise later events would be written to the closed stream and logged as errors.
- The narrow conflict-detection window described in decision 3.
- The "changes your team made" count is approximate. It counts any change to incidents not on the current
  page, even ones the active filters would exclude.
- The demo downloads the mock API before the first render.
- The test suite takes about 70 seconds on a slower machine, mostly because jsdom is slow at role queries
  across a full table. Test timeouts were raised to match.

**Shortcuts**
- No Prettier. Formatting is consistent but not enforced by a tool.
- The current user is hard-coded, because authentication is out of scope.

**What I would do next**
1. Add Prettier, and make the end-to-end job a required check alongside the main CI job.
2. Run the end-to-end tests in Firefox and WebKit too, and against each preview deployment.
3. Test with NVDA and VoiceOver.
4. Persist mock data in IndexedDB so changes survive a reload, and persist the offline queue the same way.
5. Profile the list at 100 rows per page with the React Profiler.

## Licenses

No assets were copied into this repository. Icons come from the `lucide-react` package (ISC license), and all
other dependencies are used under their own licenses (mostly MIT). The incidents and people in the seed data
are fictional, and every email address uses the reserved `example.com` domain.
