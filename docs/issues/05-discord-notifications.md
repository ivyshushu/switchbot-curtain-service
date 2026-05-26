# 05 — Discord notification sender

## What to build

Extend `src/discord.ts` with a `postAlert(message: string)` helper that posts to `DISCORD_CHANNEL_ID`. This is the outbound-only path used by rules and the BLE adapter to send rule-fire notifications, BLE failure alerts, and sensor-offline alerts.

## Acceptance criteria

- [ ] `postAlert(msg)` sends a message to the configured channel
- [ ] Test: rule-fire message format matches `"[HH:MM] Opened bedroom curtains — wake_time_weekday."`
- [ ] Test: BLE failure alert is posted with failure reason
- [ ] Test: sensor-offline alert is posted with correct text
- [ ] Tests stub the Discord channel `send()` — no real network calls

## Blocked by

- #04 Discord Gateway connection + readiness probe
