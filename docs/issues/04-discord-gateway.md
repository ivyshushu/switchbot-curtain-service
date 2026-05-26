# 04 — Discord Gateway connection + readiness probe

## What to build

Initialise a `discord.js` `Client` in `src/discord.ts`, connect to the Discord Gateway WebSocket using `DISCORD_BOT_TOKEN`, and confirm the connection is live by logging the `ready` event (bot username + guild count). No commands registered yet — this slice proves connectivity and establishes that `discord.js` handles reconnection and heartbeats automatically.

## Acceptance criteria

- [ ] `src/discord.ts` exports an initialised client that emits `ready`
- [ ] Bot username and guild count are logged on startup
- [ ] `npm run dev` connects successfully against real Discord credentials (manual verification)
- [ ] Process does not exit on transient disconnects (discord.js auto-reconnect)

## Blocked by

None — can start immediately.
