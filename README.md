# PathFinder – Career Counselling Application

PathFinder is a modern, full-stack career guidance application. It features an interactive career tree that maps out educational pathways from 10th Class to specific job roles and skills, personalized career roadmap generation, and a directory of expert mentors.

## Tech Stack
* **Frontend**: React, Vite, Redux Toolkit, React Router, Tailwind CSS v4.
* **Backend**: Node.js, Express.js, Mongoose.
* **Database**: MongoDB (explicit development database; isolated temporary instances for tests).

---

## Prerequisites to Run on Any PC

For local development, install:

1. **Node.js**: Node 22.12+ (22 or 24 LTS recommended), including npm.
2. **Git** (Optional): To clone the repository, or you can simply transfer the project folder via a ZIP file or USB drive.

3. **Development MongoDB**: install MongoDB Community locally and start its service,
or use a separate database named `pathfinder_dev` in your existing Atlas cluster
(a separate cluster is also supported). Keep the production database name and
`MONGO_URI` unchanged. There is no automatic database fallback at startup.

---

## Setup Instructions

Once you have copied the `Minor-project` folder to a new PC, follow these steps:

### 1. Open the Project in a Terminal
Open your terminal (Command Prompt, PowerShell, or VS Code terminal) and navigate to the root folder of the project (where this `package.json` and `README.md` are located).

### 2. Install Dependencies
Run the following command in the root folder to install all required packages for both the client and the server:
```bash
npm ci
npm ci --prefix server
npm ci --prefix client
```
*(Wait for this process to finish. It will download the packages into `node_modules` folders).*

### 3. Configure the Development Database

Use `server/.env.example` as a reference. If `server/.env` already exists, **do not
overwrite it or its credentials**. Add `DEV_MONGO_URI` and set local
`NODE_ENV=development`. For local MongoDB:

```env
NODE_ENV=development
DEV_MONGO_URI=mongodb://127.0.0.1:27017/pathfinder_dev
```

For a fresh checkout, create `server/.env` using the example, replace placeholders
with development values, and leave `MONGO_URI` unset. For an existing Atlas
configuration, derive `DEV_MONGO_URI` privately from the same connection settings,
changing only the database path to `/pathfinder_dev` and preserving query options.
Do not paste connection credentials into issues or chat.
Use a separate development Gemini key for local AI usage. With no key, stored
search matches and static summaries work; AI-only expansion reports unavailable.

`client/.env` is optional: `/api` uses the Vite proxy to port 5000.
See `client/.env.example`.

Optionally add development fixtures (additive, never destructive):

```sh
npm run seed
```

### 4. Start the Application
Once the installation is complete, you can start the entire application (frontend + backend) with a single command:
```bash
npm run dev
```

### What happens when you run `npm run dev`?
1. The backend server starts on `http://localhost:5000`.
2. The Vite frontend development server starts on `http://localhost:5173`.
3. `npm run dev` forces development mode even if the shell specifies production.
The server connects only to `DEV_MONGO_URI` in development mode. Missing
configuration prevents startup; `MONGO_URI` is never a development fallback.
Startup never seeds the database. If you change the API port, update the Vite proxy.

### 5. Open the App
Open your web browser and go to:
**http://localhost:5173**

---

## Folder Structure
* `/client` - The Vite + React frontend code.
* `/server` - The Express.js backend API and database schemas.
* `/server/seed.js` - Contains the comprehensive database structure and data logic.

## Environment Variables (.env)
Server variables are documented in `server/.env.example`:

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | development (default), test, or production |
| `DEV_MONGO_URI` | Required development database; explicit database name |
| `MONGO_URI` | Existing production URI; used only in production mode |
| `PORT` | API port; default 5000 |
| `JWT_SECRET` | Authentication signing secret |
| `GEMINI_API_KEY` | Server-only Gemini key; never a Vite variable |
| `CLIENT_URL` | Allowed frontend origin (without a path) |

Client `VITE_API_URL` must include `/api` and is baked into the build;
default `/api`, separate-host example `https://<api-host>/api`.

### Database safety and future deployment

- Existing production credentials and hosting settings are unchanged.
- Before any future deployment, confirm the host explicitly sets
  `NODE_ENV=production`. Otherwise the new fail-closed configuration requires
  `DEV_MONGO_URI`. Hosting settings have not been verified locally.
- Development rejects the same configured host/database as `MONGO_URI`, ignoring
  credentials and query options. DNS aliases cannot be exhaustively detected;
  database-scoped development credentials can provide stronger isolation.
  When sharing Atlas credentials, database selection is an application safeguard,
  not a database-level permission boundary.
- Tests accept only a temporary loopback URI supplied directly by the test harness,
  never `MONGO_URI` or `DEV_MONGO_URI`.
- Seeding is disabled in production, refuses already-connected Mongoose instances,
  and supports no destructive flags. Reruns add missing fixtures without changing
  existing records or IDs. Run one seed process at a time; concurrent seeding is
  not guaranteed duplicate-free.
- The frontend host needs SPA fallback routing for URLs such as `/tree`.

## Authentication and expert approval

- JWTs remain bearer tokens (`Authorization: Bearer ...`, 7-day expiry, unique
  `jti` per login) stored in `localStorage` as `pf_token`. On startup the client
  calls `GET /api/auth/me` while showing a restoring state; `ProtectedRoute`
  does not redirect during that window. A 401 for the current token clears the
  stored token, Redux auth state and the user-specific frontend slices (tree,
  summary, search, experts). Failed login/registration responses never clear a
  session, 401s from outdated requests cannot invalidate a newer token, and
  network/timeout failures while restoring keep the token and show a retry
  action instead of treating the credentials as invalid.
- Registration accepts `name`, `email`, `password` and optional
  `requestExpert: true`. Client-supplied `role` or `expertStatus` values are
  ignored. Emails are trimmed and lowercased. New passwords need at least 8
  characters, at most 72 bytes, and at least one letter and one number. Login
  does not apply composition rules, so existing accounts keep working.
- `User.expertStatus` is one of `none`, `pending`, `approved`, `rejected`.
  `role` becomes `expert` only after approval. Students can request mentor
  access with `POST /api/auth/request-expert`. Only approved experts can call
  `POST /api/experts/upload`.
- Auth endpoints return `{ error, code }` for failures and never include password
  hashes. Distinct codes: `TOKEN_MISSING`, `TOKEN_EXPIRED`, `TOKEN_INVALID`,
  `EMAIL_TAKEN`, `INVALID_CREDENTIALS`, `EXPERT_APPROVAL_REQUIRED`,
  `EXPERT_REQUEST_PENDING`, `EXPERT_ALREADY_APPROVED`.

### Expert approval in development

```sh
npm run approve-expert --prefix server -- --audit
npm run approve-expert --prefix server -- someone@example.com
npm run approve-expert --prefix server -- --reject someone@example.com
```

The tool refuses to run when `NODE_ENV=production`. There is no admin dashboard
yet; that is reserved for a later phase.

### Existing expert accounts (migration policy)

Accounts created before expert approval existed have `role: "expert"` and either
no `expertStatus` or `expertStatus: "none"`. They are **not** implicitly
approved: uploads require `expertStatus: "approved"`, while their existing
mentor records and public content remain visible and are never rewritten
automatically. They can request verification through the normal mentor request
flow (`POST /api/auth/request-expert`). `--audit` lists them as `legacy:`.
Approving, rejecting or backfilling those records is an explicit operator action
using the development tool above and is never performed automatically in
production.

### API validation and security

- `POST /api/summary` accepts `{ "nodeIds": [...] }`: 1–32 distinct, existing
  24-hex node IDs in parent-to-child order. Search can start a path at any node.
  Malformed or disconnected paths return 400; missing nodes return 404. The
  success response still contains `pathLabel`, `careerOutcomes`, `advice`,
  `estimatedTimeline` and `summaryId`.
- A verified bearer token assigns a summary to its account. Omitting
  `Authorization` creates an anonymous summary; supplying invalid credentials
  returns 401. Older clients may still send `userId`, but it has no effect.
- Mentor uploads accept an 11-character YouTube video ID, a `youtu.be` link,
  or a YouTube watch, shorts or embed URL. The API constructs an HTTPS
  `www.youtube.com/embed/…` URL and discards other URL parameters. The directory
  normalizes old links on read. An unsupported link appears as “Video
  unavailable”; the card remains public and the stored record is unchanged.
- API writes accept JSON objects up to 16 KiB. Errors include `error` and
  `code`; parser and internal errors never include raw input or stack traces.

| Per-client quota | Default | Scope |
| --- | --- | --- |
| `API_RATE_LIMIT` | 180/minute | All `/api` routes |
| `AUTH_RATE_LIMIT` | 40/15 minutes | Additional shared quota for `/api/auth` |
| `AI_RATE_LIMIT` | 10/minute | Additional shared quota for summaries, node expansion, and search when fewer than three stored matches are found |

Override a quota with a positive integer in the server environment. Clients
receive HTTP 429 with `Retry-After` and JSON `retryAfter` in seconds. Reading
stored children or searching with sufficient stored results uses only the API
quota. Limits are per IP (IPv6 subnet for IPv6 clients), per server process;
counters reset on restart and are not shared between replicas.

Express uses the socket peer by default. Behind a reverse proxy, clients may
share that proxy's quota. Set `TRUSTED_PROXY_IPS` only to a comma-separated
list of verified proxy IP addresses. Ensure only the intended ingress can reach
the backend, and the edge overwrites incoming forwarded headers. Do not enable
blanket proxy trust or assume a hop count. If the host cannot provide stable
proxy addresses, leave this unset and configure per-client limits at the edge.

Set `CLIENT_URL` to the exact browser origin (scheme, host, and port) for the
deployed frontend. Local development also permits `http://localhost:5173`.
Requests without an `Origin` header are supported. Helmet headers apply to
Express responses; if a separate static host sets a CSP on the **frontend
document**, its `frame-src` must allow `https://www.youtube.com` and its
`connect-src` must allow the API origin.

### Checks

```sh
npm test --prefix server
npm test --prefix client
npm run lint --prefix client
npm run build --prefix client
```

Tests start temporary MongoDB on a random loopback port and remove it afterward.
They do not load `server/.env`, connect to Atlas, or call Gemini. The first run
may download a MongoDB binary; subsequent runs use its cache. No credentials are needed.

AI requests have a 10-second per-attempt timeout and 30-second overall deadline,
including up to three attempts on 429/503. SDK retries are disabled to avoid
multiplied attempts. Axios requests time out after 40 seconds. AI-only expansion
returns sanitized `AI_UNAVAILABLE` (503) or `AI_TIMEOUT` (504) errors; search and
summary preserve their existing successful fallback response shapes.
