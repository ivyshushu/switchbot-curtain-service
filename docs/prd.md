# PRD: Smart Curtain Control Service

## Problem Statement

The user has a working end-to-end IoT temperature telemetry pipeline but no way to act on that data. Managing curtains manually is inconvenient: curtains left open on a hot morning heat the room, curtains left closed block morning light, and remembering to close them before bed requires effort. The user wants an automated service that applies deterministic rules against live temperature data to control a SwitchBot Curtain opener, with a Discord interface for manual overrides and real-time notifications.

## Solution

Build a TypeScript Node.js service that runs on a Raspberry Pi. It subscribes to the Discord Gateway WebSocket for slash commands, runs cron-scheduled background jobs for three curtain rules, sends BLE commands to the SwitchBot Curtain, and persists state to TimescaleDB. A periodic BLE advertisement scanner detects manual curtain adjustments and reconciles DB state automatically. No LLM or AI agent is involved — all decisions are deterministic.

## User Stories

1. As a resident, I want the curtains to open automatically at my configured weekday wake time, so that I get natural light on work mornings without manual effort.
2. As a resident, I want the curtains to open at a different time on weekends, so that I can sleep in without the curtains opening too early.
3. As a resident, I want the curtains to close at my configured bedtime (with separate weekday/weekend times), so that the schedule matches my lifestyle.
4. As a resident, I want the curtains to close when outdoor temperature rises more than 1.5°C over 15 minutes, so that my room stays cool.
5. As a resident, I want to type `/open` in Discord to open the curtains immediately, so that I can override the schedule on demand.
6. As a resident, I want to type `/close` in Discord to close the curtains immediately, so that I can override the schedule on demand.
7. As a resident, I want to type `/status` in Discord to see the current curtain state, when it last changed, and why, so that I can check without a dashboard.
8. As a resident, I want the service to post a Discord notification whenever a rule fires and moves the curtain, so that I have ambient real-time visibility.
9. As a resident, I want the service to notify me in Discord when a BLE command fails after retries, so that I know the curtain didn't move.
10. As a resident, I want the service to notify me once in Discord when the outdoor sensor goes offline, so I know the temperature-based rule is paused.
11. As a resident, I want the service to reject a slash command if the curtain is already in the requested state, so that I get explicit feedback rather than a silent no-op.
12. As a resident, I want the service to automatically detect when I manually adjust the curtain, so that its DB state stays accurate without any `/sync` command.
13. As a developer, I want the BLE adapter injectable via an interface, so that tests can substitute a fake without physical hardware.
14. As a developer, I want the service packaged as a systemd unit on the Pi, so that it starts on boot and restarts on crash.
15. As a developer, I want the outdoor sensor to require zero pipeline changes, so that ADR 001's firmware-agnostic constraint is respected.

## Implementation Decisions

### Service Architecture

A single Node.js process on the Raspberry Pi with no HTTP server. Three concurrent concerns:

1. **Discord Gateway subscriber** (`src/discord.ts`) — persistent outbound WebSocket to Discord; receives slash command interaction events; registers `/open`, `/close`, `/status`.
2. **Cron scheduler** (`src/rules.ts` + `node-cron`) — four scheduled jobs (two wake-time, two bedtime) plus one rising-temp check every 5 minutes.
3. **BLE scanner** (`src/scanner.ts` + `node-cron`) — periodic scan that listens for SwitchBot Curtain BLE advertisements and reconciles DB state if position has changed.

No Anthropic SDK. No LLM. No HTTP endpoints.

### Rules Engine (`src/rules.ts`)

Four cron jobs for time-based rules, one for temperature:

| Rule | Schedule | Condition | Action |
|---|---|---|---|
| Wake time (weekday) | Cron Mon–Fri at `WAKE_TIME_WEEKDAY` | state is `'closed'` | Open |
| Wake time (weekend) | Cron Sat–Sun at `WAKE_TIME_WEEKEND` | state is `'closed'` | Open |
| Bedtime (weekday) | Cron Mon–Fri at `BEDTIME_WEEKDAY` | state is `'open'` | Close |
| Bedtime (weekend) | Cron Sat–Sun at `BEDTIME_WEEKEND` | state is `'open'` | Close |
| Rising outdoor temp | Every 5 min | outdoor delta > threshold over 15 min AND state is `'open'` | Close |

**State validation replaces hysteresis:** `setCurtain` checks `curtain_state` before every BLE command. If already in target state: rules silently skip; slash commands return an error reply to Discord.

### Temperature Trend Detection (`src/tools.ts`)

Query `readings_aggregated` in TimescaleDB for `sensor_id = OUTDOOR_SENSOR_ID`. Compare the most recent 5-min window average against the average 15 minutes earlier (3 windows back). If delta > `OUTDOOR_RISE_THRESHOLD_C`, the rule fires.

If no outdoor data exists within the last 15 minutes, the rising-temp rule is skipped and a Discord alert is sent once (guarded by a process-memory last-notified-at timestamp — not DB — to avoid tick spam).

### BLE Command Adapter (`src/switchbot.ts`)

Wraps `node-switchbot` (npm) via `@abandonware/noble`. Interface:

```ts
interface CurtainAdapter {
  send(mac: string, command: 'open' | 'close'): Promise<void>;
}
```

Retry policy: 3 attempts, 5-second backoff. On total failure: post Discord alert, log `reason: 'ble_failure'` to `curtain_state` (state field unchanged), do not update `state` or `updated_at`.

`MockCurtainAdapter` implements the same interface for tests.

### BLE Advertisement Scanner (`src/scanner.ts`)

Runs on a cron schedule (every 5 minutes, scans for 10 seconds). Uses `node-switchbot`'s `startScan()` to passively receive BLE advertisement packets broadcast by the SwitchBot Curtain. Each advertisement includes the device's current position (0–100%).

Position threshold: > 50% = `'open'`, ≤ 50% = `'closed'`. If the derived state differs from `curtain_state`, upsert with `reason: 'scanner_sync'`. No Discord notification on scanner sync — silent reconciliation.

### Discord Integration (`src/discord.ts`)

- Connects to Discord Gateway via `discord.js` WebSocket (outbound only, no public URL needed).
- Slash commands: `/open`, `/close`, `/status`.
- `/open` / `/close`: validate state → call `setCurtain` → reply with success or `"Curtain is already open/closed"`.
- `/status`: read `curtain_state` → reply with state, `updated_at`, and `reason`.
- Rule-triggered actions post to `DISCORD_CHANNEL_ID`: `"[07:00] Opened bedroom curtains — wake_time_weekday."`.
- BLE failure and outdoor-sensor-offline alerts also post to `DISCORD_CHANNEL_ID`.

### Schema

Single table — `curtain_events` is dropped; `reason` merged into `curtain_state`:

```sql
CREATE TABLE curtain_state (
  room       TEXT PRIMARY KEY,
  state      TEXT NOT NULL CHECK (state IN ('open', 'closed')),
  reason     TEXT,   -- 'wake_time_weekday' | 'wake_time_weekend' | 'bedtime_weekday' |
                     -- 'bedtime_weekend' | 'rising_temp' | 'discord_slash' | 'scanner_sync'
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

No append-only events table. Discord notification history serves as the audit log.

### Configuration (env vars — `.env` on Pi)

| Variable | Default | Description |
|---|---|---|
| `WAKE_TIME_WEEKDAY` | `07:00` | Mon–Fri open time (HH:MM local) |
| `WAKE_TIME_WEEKEND` | `09:00` | Sat–Sun open time (HH:MM local) |
| `BEDTIME_WEEKDAY` | `22:00` | Mon–Fri close time (HH:MM local) |
| `BEDTIME_WEEKEND` | `23:00` | Sat–Sun close time (HH:MM local) |
| `OUTDOOR_SENSOR_ID` | `esp32-outdoor` | `sensor_id` of outdoor ESP32 |
| `OUTDOOR_RISE_THRESHOLD_C` | `1.5` | °C delta over 15 min to trigger close |
| `TIMESCALE_DSN` | — | PostgreSQL connection string to TimescaleDB |
| `SWITCHBOT_MAC_BEDROOM` | — | BLE MAC address of SwitchBot Curtain |
| `DISCORD_BOT_TOKEN` | — | Discord application bot token |
| `DISCORD_CHANNEL_ID` | — | Channel for rule notifications and alerts |

### Raspberry Pi Deployment

- `systemd` unit at `/etc/systemd/system/curtain-service.service`, `Restart=always`, `EnvironmentFile=` pointing to `.env`.
- Node.js 20 via NodeSource on Pi OS 64-bit.
- Pi 4/5 built-in Bluetooth 5.0 — no USB dongle needed.

### Outdoor Sensor

Physical outdoor ESP32 publishes to `sensors/temperature` with `sensor_id: "esp32-outdoor"` using the existing v1 MQTT schema. Zero pipeline changes. `mock_sensor.py --sensor-id esp32-outdoor --room outdoor` substitutes during development.

## Testing Decisions

**What makes a good test:** Test observable outputs (DB writes, BLE adapter calls, Discord replies) from given inputs (fake DB rows, fake time, fake BLE events). No real hardware or Discord connection in tests.

**Modules with tests:**

- `src/rules.ts` — pure function tests: fires when condition met, skips when already in target state, rising-temp skipped when outdoor data stale, correct cron expression per weekday/weekend rule.
- `src/tools.ts` — integration tests against a real test PostgreSQL container (`testcontainers`): delta calc for rising/stable/falling sequences, state upsert idempotency.
- `src/switchbot.ts` — `MockCurtainAdapter` asserts correct MAC and command; retry logic verified with a failing mock (3 attempts, correct delays).
- `src/scanner.ts` — fake BLE advertisement events; assert `curtain_state` updated when position differs, silent when matches.
- `src/discord.ts` — stub Discord client; assert reply text for each slash command, notification message format for each rule trigger.

## Out of Scope

- LLM / Claude API / Anthropic SDK
- HTTP endpoints (Discord is the only inbound interface)
- `/sync` slash command (automatic scanner makes it redundant)
- Per-room schedules beyond bedroom (single SwitchBot Curtain in bedroom)
- SwitchBot Hub or Cloud API (BLE direct only)
- HomeKit, Google Home, Matter integration
- Grafana curtain dashboard (later phase)
- Windows/Mac deployment of the service

## Further Notes

- `node-switchbot` + `@abandonware/noble` implement the open SwitchBot BLE protocol on Linux/Pi OS; BLE advertisement scanning is passive and does not require a GATT connection.
- `discord.js` handles Gateway WebSocket reconnection and slash command registration automatically.
- The outdoor sensor offline guard uses process-memory state (not DB) — acceptable since the process restarts clean and will re-notify if still offline.
- Only one SwitchBot Curtain in scope (bedroom). Living room support is additive later with no architectural changes.
- `mock_sensor.py --sensor-id esp32-outdoor` from the telemetry repo can simulate the outdoor sensor throughout development before the physical ESP32 is mounted outside.
