# Local Football Tournaments Platform (AR/EN)

React (Vite) + Node/Express + PostgreSQL. The full spec/prompt for any AI model is in [`PROMPT.md`](./PROMPT.md).

## Option A — Docker (everything together, one command)
```bash
docker compose up --build            # DB + API + web on http://localhost:8080
docker compose exec api node scripts/create-admin.js you@mail.com 'StrongPass123' 'Your Name'
```
The DB scripts in `db/` (`001_schema.sql`, `002_knockout.sql`) run automatically on the **first** start only.

## Option B — Local dev (frontend + backend with one command)
1. Create a PostgreSQL DB and run **manually**, in order: `db/001_schema.sql`, `db/002_knockout.sql`.
2. `cp backend/.env.example backend/.env` and edit it.
3. From the project root:
```bash
npm run install:all
(cd backend && npm run create-admin -- you@mail.com 'StrongPass123' 'Your Name')
npm run dev          # API on :4000 + web on :5173, together
npm test             # unit tests (draw, fixtures, knockout logic)
```

## Using it
Open `/admin` → pick/create a tournament → add teams and players → **Preview draw** → **Save draw** → enter results → **Knockout / Next round** (repeat until the final; the last call crowns the champion) → create polls, show the QR, and **Award** after they close.
Images are stored as URLs (paste a link you uploaded yourself).

## Roles
`system_admin`: everything incl. deleting tournaments and creating admins (`POST /api/admins`). `tournament_admin`: create/edit only tournaments assigned to them.
