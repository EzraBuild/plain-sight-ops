# Mock API Reference

The API runs inside the browser using [Mock Service Worker](https://mswjs.io) (`src/mocks`). There is no server
process. A service worker intercepts `fetch` and `EventSource` calls to `/api/*` and answers them from an
in-memory database. The test suite runs the same handlers under Node.

It implements the contract from the assignment's `MOCK_API.md`. Additions are marked with *(extension)*.

## Data

- 1,200 incidents, `INC-1001` to `INC-2200`, generated from a fixed seed (`src/mocks/seed.ts`, seed `1042`).
  The same seed and anchor time always produce the same data. In the browser, timestamps are anchored to page
  load time. In tests they are anchored to `2026-08-01T12:00:00Z`.
- 25 assignable users (`usr-current` "Current User" plus `usr-1` to `usr-24`) and 12 services.
- Everything lives in memory, so reloading the page resets the data.

## Conventions

- JSON in, JSON out. Timestamps are ISO 8601 in UTC.
- Request bodies are validated with the shared Zod schemas in `src/api/schemas.ts`.
- Every error uses the same shape. `fieldErrors` keys are field paths such as `title` or `status.0`.

```json
{
  "code": "VALIDATION_ERROR",
  "message": "The submitted incident is invalid.",
  "fieldErrors": { "title": ["Title must contain at least 5 characters."] }
}
```

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Invalid body or query parameter, unknown service or assignee |
| 400 | `INVALID_STATUS_TRANSITION` | The workflow does not allow that status change |
| 403 | `FORBIDDEN` | The signed-in user's role does not allow the change (see Roles) |
| 404 | `INCIDENT_NOT_FOUND` | Unknown incident id |
| 404 | `NOT_FOUND` | Unknown `/api/*` route |
| 409 | `INCIDENT_VERSION_CONFLICT` | The request carried a stale `version`. The body includes `currentVersion`. |
| 500 | `INTERNAL_ERROR` | Random or forced failure |
| 503 | `SERVICE_UNAVAILABLE` | Forced failure |
| 504 | `GATEWAY_TIMEOUT` | Forced `timeout`, returned after 30 seconds |

## Model extensions

- `version: number` *(extension)*: optimistic concurrency token. Status and assignee changes increment it.
  Notes are append-only and leave it alone, so adding a note never makes a status update conflict.
- `activity: IncidentActivity[]` *(extension)*: audit trail of `created`, `status_changed` and
  `assignee_changed` entries, each with the acting user and a timestamp. Notes stay in `notes`.

## Roles

The signed-in user has one of three roles. Every change is checked on the server, whatever the UI shows.

| Action | Viewer | Responder | Admin |
|---|---|---|---|
| Read incidents | Yes | Yes | Yes |
| Create an incident, add a note | No | Yes | Yes |
| Change the status | No | Yes, except reopening | Yes |
| Reopen a resolved incident | No | No | Yes |
| Assign to yourself | No | Yes | Yes |
| Assign to someone else, or unassign | No | No | Yes |
| Bulk changes in the UI | No | No | Yes |

The API has no bulk endpoint, so bulk changes are checked request by request like any other change. The rules
live in `src/domain/permissions.ts`, shared by the UI and the mock server. In the demo the role is picked in the
Mock API panel.

## Endpoints

### GET /api/me

The signed-in user and their role: `200 { "user": { id, name, email }, "role": "responder" }`.

### GET /api/incidents

| Param | Values | Default |
|---|---|---|
| `q` | Up to 200 characters. Every whitespace-separated term must match the id, title, service or assignee name. Matching ignores case and accents, so `tomas` finds "Tomás". | none |
| `status` | Comma-separated: `triggered`, `acknowledged`, `investigating`, `resolved` | all |
| `severity` | Comma-separated: `critical`, `high`, `medium`, `low` | all |
| `service` | Comma-separated service names *(extension: the contract allows one)* | all |
| `createdFrom`, `createdTo` | ISO 8601 date and time *(extension)*. Only incidents created at or after `createdFrom` and before `createdTo`; either end can be left out. | none |
| `sort` | `updatedAt`, `createdAt`, `severity` | `updatedAt` |
| `order` | `asc` or `desc`. With `severity`, `desc` puts the most severe first. | `desc` |
| `page` | 1 or more. A page past the end returns `items: []` with the real totals. | `1` |
| `pageSize` | 1 to 100 | `25` |

Invalid values return `400 VALIDATION_ERROR`. Ties are broken by `updatedAt` (newest first) and then by id, so
page boundaries are stable and paging never repeats or skips a record.

Response: `{ items, page, pageSize, total, totalPages }`. Items are full incidents, including notes and activity,
so the client can show the detail view straight from list data while it refetches.

### GET /api/incidents/stats

The numbers behind the overview above the list:

```json
{
  "generatedAt": "2026-08-01T12:00:00.000Z",
  "open": { "total": 148, "unassigned": 35, "bySeverity": { "critical": 12, "high": 28, "medium": 66, "low": 42 } },
  "byStatus": { "triggered": 38, "acknowledged": 40, "investigating": 70, "resolved": 1052 },
  "meanTimeToAcknowledgeMs": 22200000,
  "meanTimeToResolveMs": 66900000,
  "createdPerHour": { "start": "2026-07-25T13:00:00.000Z", "counts": [3, 1, 0, 2, 4, 2, 1, 0, 2, 3, 12, 14] }
}
```

Open means any status but `resolved`. Response times average the incidents created in the last 7 days: time to
acknowledge runs from creation to the first move out of `triggered`, time to resolve from creation to
`resolved`. Each is `null` when there is nothing to average. `createdPerHour` counts new incidents per hour over
the last 7 days: `start` is the whole hour the first bucket begins at, and `counts` has 168 entries (shortened
above), oldest first, the last being the current hour. Buckets start on whole hours so the client can place them
on its own clock. The mock measures these windows on the seed's timeline, so tests seeded at a fixed date get the same
numbers on every run.

### GET /api/incidents/:id

Returns the full incident, or `404 INCIDENT_NOT_FOUND`.

### POST /api/incidents

```json
{
  "title": "Checkout latency increased",
  "description": "The 95th percentile latency has exceeded the alert threshold.",
  "status": "triggered",
  "severity": "high",
  "service": "checkout-web",
  "assigneeId": "usr-18"
}
```

- `title` must be 5 to 120 characters and `description` 20 to 2,000 characters, after trimming.
- `assigneeId` is optional and may be `null`.
- Returns `201` with the created incident.
- *(extension)* An `Idempotency-Key` header makes retries safe. Sending the same key again returns the incident
  from the first request instead of creating a duplicate.

### PATCH /api/incidents/:id/status

Request `{ "status": "acknowledged", "version": 3 }`, response `200 { id, status, updatedAt, version }`.

Allowed transitions:

| From | To |
|---|---|
| `triggered` | `acknowledged`, `resolved` |
| `acknowledged` | `investigating`, `resolved` |
| `investigating` | `resolved` |
| `resolved` | `investigating` (re-open) |

Setting the status it already has is a no-op that returns `200`. A stale `version` returns `409` with
`currentVersion`.

### PATCH /api/incidents/:id/assignee

Request `{ "assigneeId": "usr-12", "version": 3 }`, or `"assigneeId": null` to unassign. Returns `200` with the
full incident. An unknown user returns `400`.

### POST /api/incidents/:id/notes

Request `{ "message": "Restarted the worker pool." }`. The message is trimmed and must be 1 to 5,000 characters.
Returns `201` with the note. The author is always the simulated current user.

### GET /api/users and GET /api/services

`{ "items": [...] }` with users sorted by name and services sorted alphabetically.

### GET /api/incidents/events (Server-Sent Events)

Each message is a named event. Its `data` is JSON that repeats the `type` and includes the acting user.

| Event | Payload |
|---|---|
| `incident.created` | `{ type, actor, incident }` with the full incident |
| `incident.updated` | `{ type, actor, incident: { id, status, updatedAt, version } }` |
| `incident.assigned` | `{ type, actor, incident: { id, assignee, updatedAt, version } }` |
| `incident.note_added` | `{ type, actor, incident: { id, updatedAt }, note }` |

While a client is connected, simulated teammates work the queue every 12 to 30 seconds. They create incidents,
move statuses forward and add notes, but leave incidents assigned to the current user alone. Their changes
increment versions like any other write, so a conflict with the current user is a real one.

## Failure simulation (development only)

Global settings live in `src/mocks/settings.ts`. The browser starts with realistic values and tests start fully
deterministic.

| Setting | Browser | Tests |
|---|---|---|
| Latency | 200 to 1,200 ms | 0 |
| `failureRate`: chance that any request returns `500` | 3% | 0 |
| `conflictRate`: chance that a versioned write hits a concurrent edit (`409`) | 3% | 0 |
| `simulateActivity` | on | off |

Browser settings are saved in `localStorage` under `plainsightops.mock-settings`.

Per-request headers:

| Header | Effect |
|---|---|
| `X-Mock-Delay: <ms>` | Exact latency for this request, up to 60,000 |
| `X-Mock-Failure: 400`, `404`, `409`, `500` or `503` | Responds with that status and a safe error body |
| `X-Mock-Failure: timeout` | Waits 30 seconds, then returns `504`. Useful for testing client timeouts and aborts. |
| `X-Mock-Failure: network` | Network error, so `fetch` rejects with a `TypeError` |
| `X-Mock-Conflict: true` | Another user saves the incident first, so a request with the old `version` gets a real `409` |
