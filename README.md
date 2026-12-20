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

### Checks

```sh
npm test --prefix server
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
