# 08 — BLE advertisement scanner

## What to build

Implement `src/scanner.ts`: a cron job that runs every 5 minutes, triggers a 10-second passive BLE scan using `node-switchbot`'s `startScan()`, and reconciles `curtain_state` when the advertised position differs from the stored state.

Position mapping: > 50% → `open`, ≤ 50% → `closed`. On mismatch, upsert with `reason: 'scanner_sync'`. No Discord notification — silent reconciliation only.

## Acceptance criteria

- [ ] Scanner upserts `curtain_state` with `reason: 'scanner_sync'` when derived position differs from stored state
- [ ] Scanner does nothing when derived position matches stored state
- [ ] No Discord notification is posted on scanner sync
- [ ] Tests use fake BLE advertisement events (no real hardware)
- [ ] Scan window is 10 seconds; subsequent ticks do not overlap

## Blocked by

- #02 `CurtainAdapter` interface + BLE implementation
- #03 DB tools
