# 03 — DB tools: state upsert + outdoor temp delta

## What to build

Implement two database functions in `src/tools.ts`:

1. `setCurtain(room, state, reason)` — upserts `curtain_state`, updating `state`, `reason`, and `updated_at`
2. `getOutdoorTempDelta()` — queries `readings_aggregated` for `sensor_id = OUTDOOR_SENSOR_ID`, compares the most recent 5-min window average against the average 3 windows back (15 min earlier), returns the delta in °C or `null` if data is absent

Integration tests run against a real Postgres container via `testcontainers`.

## Acceptance criteria

- [ ] `setCurtain` upserts correctly and is idempotent on repeated calls with the same state
- [ ] `setCurtain` updates `updated_at` on every call
- [ ] `getOutdoorTempDelta` returns a positive delta for a rising sequence
- [ ] `getOutdoorTempDelta` returns a negative delta for a falling sequence
- [ ] `getOutdoorTempDelta` returns `null` when no data exists within the last 15 minutes
- [ ] All tests use a real Postgres container (no mocks for the DB layer)

## Blocked by

- #01 DB schema bootstrap
