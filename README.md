# Wrapped Twins

Upload your Spotify Wrapped screenshot, Mercura Parser turns it into JSON, and the room gets matched live:
your **Twin**, your **Nemesis**, a projector **wall** with a taste graph, Room Wrapped stats and superlatives.

## Run locally

```bash
pnpm install
open -a Docker
supabase start            # personal local project "wrapped-twins", ports 553xx
cp .env.example .env.local  # fill MERCURA_API_KEY + keys printed by `supabase status`
pnpm dev
```

- `/` phone upload, `/me/[id]` your result, `/wall` projector view (QR code points to `/`)
- Admin (header `x-admin-secret: $ADMIN_SECRET`):
  `curl -X POST localhost:3000/api/admin -H "x-admin-secret: …" -d '{"action":"seed"}'`
  Actions: `seed` (15 fake people), `clear-seed`, `retry-failed`, `reset` (wipe everything)
- Test the parser alone: `npx tsx --env-file=.env.local scripts/parse-sample.mts path/to/wrapped.jpg`
- Tests: `npx vitest run`

## How it works

- `lib/mercura.ts`: `POST /v1/parse` with a JSON Schema, then poll `GET /v1/parse/{id}` (~17s per screenshot).
- Mercura allows **2 active jobs per key**, so uploads go into a Postgres queue (`profiles.status`).
  `lib/pump.ts` advances it whenever someone polls `/api/room` or `/api/profile/[id]` (no cron needed);
  `claim_next()` in the migration claims rows atomically.
  Throughput is ~7 screenshots/minute. If parsing fails, the user can type their stats in instead.
- `lib/match.ts`: rank-weighted overlap of artists (45%) and songs (25%), genre (20%), minutes (10%).
- `lib/room.ts`: room aggregates, graph edges, superlatives.

## Deploy (Vercel)

Needs a hosted Supabase project: run the migration in `supabase/migrations`, then set the env vars above in Vercel.
