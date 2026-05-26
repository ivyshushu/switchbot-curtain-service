# 09 — Discord slash commands (`/open`, `/close`, `/status`)

## What to build

Register and handle three slash commands in `src/discord.ts`:

- `/open` — validates state is not already `open`; calls `setCurtain`; replies with success or `"Curtain is already open"`
- `/close` — validates state is not already `closed`; calls `setCurtain`; replies with success or `"Curtain is already closed"`
- `/status` — reads `curtain_state` for `bedroom`; replies with current state, `updated_at`, and `reason`

## Acceptance criteria

- [ ] All three commands are registered with Discord on bot startup
- [ ] `/open` and `/close` return an error reply when curtain is already in the requested state
- [ ] `/open` and `/close` call `setCurtain` with `reason: 'discord_slash'` on state change
- [ ] `/status` reply includes state, formatted `updated_at`, and reason
- [ ] Tests stub the Discord interaction object — no real Gateway calls

## Blocked by

- #02 `CurtainAdapter` interface + BLE implementation
- #03 DB tools
- #04 Discord Gateway connection + readiness probe
