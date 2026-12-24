# PulseBoard

A task workspace for teams: projects, tasks, live updates and analytics, with a different role for
each person in each workspace.

**Stack:** NestJS, PostgreSQL, Prisma, Socket.io · React, TanStack Query, Tailwind CSS, shadcn/ui,
Recharts · Docker, GitHub Actions

![Task board with four status columns](docs/images/board.png)

<details>
<summary>Analytics</summary>

![Task counts by status and priority, and completed tasks per week](docs/images/analytics.png)

</details>

## Quick start

You need Docker with Compose. From the root of the repository:

```bash
cp .env.example .env
docker compose up -d --build
docker compose run --rm seed
```

Open <http://localhost:8080>. Swagger is at <http://localhost:8080/api/docs>.

| Demo account          | Role   | Can                                              |
| --------------------- | ------ | ------------------------------------------------ |
| `owner@example.com`   | OWNER  | everything, including members and settings       |
| `member@example.com`  | MEMBER | work on projects and tasks, delete their own tasks |
| `viewer@example.com`  | VIEWER | read                                             |

The password for all of them is `Demo1234!`. To see live updates, sign in as two of them, one in a
private window, and move a card.

`docker compose down` stops everything; add `-v` to delete the data too.

## What it does

- **Sign-in** with a 15-minute access token and a single-use refresh token in an `HttpOnly`,
  `SameSite=Strict` cookie. Using a refresh token twice ends the session.
- **Workspaces and roles.** Every route is closed unless it is explicitly opened.
- **Tasks** as a table or a board, with filters, sorting, search and pages handled by the server.
  Filters are in the URL, so a view can be shared.
- **Live updates** over WebSocket, and a clear message instead of a lost change when two people edit
  the same task.
- **Analytics** counted by the database.

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>React SPA] -->|one origin| N[nginx]
  N -->|static files| B
  N -->|"/api, /socket.io"| A[NestJS API]
  A -->|Prisma| D[(PostgreSQL)]
```

A request to the API passes the same steps every time: rate limit on sign-in → access token → role
in this workspace → validation → service → database. After the commit, the service tells everyone in
the workspace what changed, and their browsers refetch it.

```
apps/api    NestJS: auth, workspaces, projects, tasks, analytics, realtime
apps/web    React SPA, served by nginx in Docker
docs        architecture and decisions
scripts     smoke test of the running stack
```

More in [docs/architecture.md](docs/architecture.md): all routes, WebSocket events and the front-end
data flow.

## Key trade-offs

| Decision | Why | What it costs |
| --- | --- | --- |
| Refresh token is random and stored as a hash, not a JWT | It can be revoked, and a leaked database holds no usable token | A database query on each refresh |
| Role is read from the database on every request, not kept in the token | Removing a person works at once | One indexed query per request |
| Optimistic locking with a `version` column | Nobody's edit is lost silently, and nothing stays locked while a form is open | The client has to handle `409` |
| Composite foreign keys that include `workspaceId` | The database itself refuses a task that points into another workspace | A repeated column on `Task` |
| Socket events say what changed, REST delivers it | Filters, order and access have one source of truth | Extra requests |
| Offset pagination | Page numbers and totals | Slow on very deep pages |

**Known limits.** Rate limit counters and WebSocket rooms are in memory, so running several API
instances needs Redis first. There is no email: members are added by the address they registered
with, and passwords cannot be reset.

## Development

You need Node 24 (see `.nvmrc`) and Docker for the database.

```bash
npm ci
cp .env.example .env
cp apps/api/.env.example apps/api/.env
docker compose up -d db
npm run db:generate -w apps/api
npm run db:deploy -w apps/api
npm run db:seed -w apps/api
```

Then, in two terminals:

```bash
npm run dev:api
npm run dev:web    # http://localhost:5173
```

## Tests

```bash
npm test           # needs the database from the previous section
npm run smoke      # needs the whole stack from the quick start
```

- **API:** Jest and Supertest run the real application on a real PostgreSQL, because the rules worth
  testing live in guards, transactions and constraints. One test walks every route in the OpenAPI
  document, so a new route is checked for access automatically.
- **Web:** Vitest covers the logic that is hard to see by clicking: token refresh, reconnecting,
  cache updates and filters in the URL.
- **Smoke:** checks the running stack from the outside, through nginx. It also tests the rate limit, so signing in from
  your address is blocked for a minute afterwards.

[CI](.github/workflows/ci.yml) runs three jobs on every pull request: formatting, build, lint and
types; tests with a check that migrations match the schema; and the Docker quick start above followed
by the smoke test.
