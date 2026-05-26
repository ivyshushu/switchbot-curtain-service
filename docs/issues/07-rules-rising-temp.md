# 07 — Rising outdoor temp rule

## What to build

Add a 5-minute cron job in `src/rules.ts` that calls `getOutdoorTempDelta()` and closes the curtain when the delta exceeds `OUTDOOR_RISE_THRESHOLD_C` and the curtain is currently open.

Sensor-offline guard: if `getOutdoorTempDelta()` returns `null`, skip the rule and post one Discord alert per process lifetime (guarded by a module-level `lastOfflineAlertAt` timestamp — not persisted to DB).

## Acceptance criteria

- [ ] Rule fires (closes curtain) when delta > threshold and state is `open`
- [ ] Rule skips when delta ≤ threshold
- [ ] Rule skips when curtain is already `closed`
- [ ] Sensor-offline alert is posted exactly once when data is absent; subsequent ticks are silent
- [ ] Alert suppression resets on process restart (no DB persistence)
- [ ] Tests cover rising, stable, and falling delta sequences

## Blocked by

- #03 DB tools
- #05 Discord notification sender
