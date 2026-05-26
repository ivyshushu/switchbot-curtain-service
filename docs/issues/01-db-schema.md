# 01 — DB schema bootstrap

## What to build

Create the `curtain_state` table in TimescaleDB and seed one `bedroom` row. Provide a migration SQL file and a smoke-test script that connects, reads the row, and exits cleanly.

## Acceptance criteria

- [ ] `curtain_state` table exists with `room`, `state`, `reason`, `updated_at` columns and the `CHECK (state IN ('open', 'closed'))` constraint
- [ ] A `bedroom` row is seeded on first run (upsert-safe)
- [ ] Migration script is idempotent (`CREATE TABLE IF NOT EXISTS`)
- [ ] Smoke test connects via `TIMESCALE_DSN` and reads the seeded row without error

## Blocked by

None — can start immediately.
