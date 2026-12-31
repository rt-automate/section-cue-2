# Section Cue

Live song section cues for a band. Anyone in the room taps a section and it shows on every phone.

## Run locally

Needs Node 22 or newer.

    npm install
    npm run dev

Open http://localhost:8787.

## Checks

    npm run typecheck
    npm test
    npm run e2e

## Deploy

In the Cloudflare dashboard, create a Worker from this Git repository with:

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

Every push to the main branch then deploys automatically.

## How it works

- `shared/protocol.ts`: sections, cues, messages and validation, used by both sides
- `worker/room.ts`: one Durable Object per room; it orders taps and stores the current state
- `src/lib/socket.ts`: heartbeat and reconnect
- Rooms are deleted after 12 hours without activity (`ROOM_TTL_MS` in `wrangler.jsonc`)

Anyone with a room code can join and tap.
