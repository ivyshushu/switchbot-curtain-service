# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

TypeScript Node.js service running on a Raspberry Pi that automates a SwitchBot Curtain opener. No HTTP server, no LLM — all decisions are deterministic rules. Three concurrent concerns run in a single process: a Discord Gateway WebSocket subscriber, a cron-based rules engine, and a BLE advertisement scanner.

## Commands

This is a greenfield project. Once `package.json` is initialized, expect these standard commands:

```sh
npm install          # install dependencies
npm run build        # tsc compile
npm run lint         # eslint
npm test             # vitest (or jest) test suite
npm run test -- --testPathPattern=src/rules  # run a single test file
npm run dev          # ts-node / tsx for local development
```

Tests require a real PostgreSQL container for `src/tools.ts` integration tests (`testcontainers` npm package).

## Architecture

### Module Responsibilities

| File | Role |
|---|---|
| `src/discord.ts` | Persistent outbound Discord Gateway WebSocket. Registers `/open`, `/close`, `/status` slash commands. Posts rule notifications and alerts to `DISCORD_CHANNEL_ID`. |
| `src/rules.ts` | Five cron jobs (weekday/weekend wake, weekday/weekend bedtime, 5-min rising-temp check). Calls `setCurtain` after state validation. |
| `src/tools.ts` | TimescaleDB queries — reads `readings_aggregated` for outdoor temp delta, upserts `curtain_state`. |
| `src/switchbot.ts` | `CurtainAdapter` interface + real BLE implementation via `node-switchbot` / `@abandonware/noble`. Retry: 3 attempts, 5s backoff. |
| `src/scanner.ts` | Passive BLE advertisement scanner, every 5 min (10s scan window). Reconciles `curtain_state` silently when curtain position drifts. |

### Key Invariant: State Validation Before Every BLE Command

`setCurtain` reads `curtain_state` before issuing any BLE command. If already in the target state: rules silently skip; slash commands return an error reply. This replaces hysteresis — no debouncing or cooldown timers needed.

### Outdoor Sensor Offline Guard

The rising-temp rule skips and fires a Discord alert when outdoor data is absent for >15 min. The "already notified" guard is **process-memory only** (a timestamp variable in `src/rules.ts`), not a DB flag — acceptable since a process restart clears it and re-notification is harmless.

### Database Schema

Single table in TimescaleDB (PostgreSQL):

```sql
CREATE TABLE curtain_state (
  room       TEXT PRIMARY KEY,
  state      TEXT NOT NULL CHECK (state IN ('open', 'closed')),
  reason     TEXT,   -- 'wake_time_weekday' | 'wake_time_weekend' | 'bedtime_weekday' |
                     -- 'bedtime_weekend' | 'rising_temp' | 'discord_slash' | 'scanner_sync'
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

No events table. Discord notification history is the audit log. `reason` stored inline in `curtain_state`.

Temperature readings come from the existing `readings_aggregated` table (external telemetry pipeline, zero changes required).

### Testing Strategy

All tests use `MockCurtainAdapter` (implements `CurtainAdapter`) — no real BLE hardware. `src/tools.ts` tests spin up a real PostgreSQL container via `testcontainers`. Discord tests stub the `discord.js` client. Test observable outputs (DB writes, adapter calls, Discord replies) from controlled inputs.

## Configuration (`.env` on Pi)

| Variable | Default | Description |
|---|---|---|
| `WAKE_TIME_WEEKDAY` | `07:00` | Mon–Fri open time (HH:MM local) |
| `WAKE_TIME_WEEKEND` | `09:00` | Sat–Sun open time (HH:MM local) |
| `BEDTIME_WEEKDAY` | `22:00` | Mon–Fri close time (HH:MM local) |
| `BEDTIME_WEEKEND` | `23:00` | Sat–Sun close time (HH:MM local) |
| `OUTDOOR_SENSOR_ID` | `esp32-outdoor` | `sensor_id` in `readings_aggregated` |
| `OUTDOOR_RISE_THRESHOLD_C` | `1.5` | °C delta over 15 min to trigger close |
| `TIMESCALE_DSN` | — | PostgreSQL connection string |
| `SWITCHBOT_MAC_BEDROOM` | — | BLE MAC of SwitchBot Curtain |
| `DISCORD_BOT_TOKEN` | — | Discord bot token |
| `DISCORD_CHANNEL_ID` | — | Channel for notifications and alerts |

## Deployment

Runs as a `systemd` unit (`/etc/systemd/system/curtain-service.service`) with `Restart=always` and `EnvironmentFile=` pointing to `.env`. Target: Raspberry Pi 4/5, Pi OS 64-bit, Node.js 20 (NodeSource), built-in Bluetooth 5.0.

During development, substitute the physical outdoor ESP32 with `mock_sensor.py --sensor-id esp32-outdoor --room outdoor` from the telemetry repo.

## Out of Scope

HTTP endpoints, SwitchBot Hub/Cloud API, HomeKit/Matter, Grafana dashboard, multi-room support, Windows/Mac deployment.
