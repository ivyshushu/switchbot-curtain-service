# 06 — Time-based rules engine (wake + bedtime)

## What to build

Implement four cron jobs in `src/rules.ts` using `node-cron`:

| Rule | Schedule | Condition | Action |
|---|---|---|---|
| Wake (weekday) | Mon–Fri at `WAKE_TIME_WEEKDAY` | state is `closed` | Open |
| Wake (weekend) | Sat–Sun at `WAKE_TIME_WEEKEND` | state is `closed` | Open |
| Bedtime (weekday) | Mon–Fri at `BEDTIME_WEEKDAY` | state is `open` | Close |
| Bedtime (weekend) | Sat–Sun at `BEDTIME_WEEKEND` | state is `open` | Close |

Each job calls `setCurtain` after reading current state. If already in target state, skip silently. On success, call `postAlert` with the rule name and timestamp.

## Acceptance criteria

- [ ] Each rule fires only on the correct days (weekday vs. weekend verified in tests)
- [ ] Rule skips silently when curtain is already in target state
- [ ] `postAlert` is called with correctly formatted message on successful state change
- [ ] Cron expressions derived from `WAKE_TIME_WEEKDAY` / `WAKE_TIME_WEEKEND` / `BEDTIME_WEEKDAY` / `BEDTIME_WEEKEND` env vars
- [ ] Tests use fake time, `MockCurtainAdapter`, and a stubbed DB — no real hardware or network

## Blocked by

- #02 `CurtainAdapter` interface + BLE implementation
- #03 DB tools
- #05 Discord notification sender
