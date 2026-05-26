# switchbot-curtain-service

TypeScript Node.js service running on a Raspberry Pi that automates a SwitchBot Curtain 3 opener. No HTTP server, no LLM — all decisions are deterministic rules.

## What it does

- **Discord slash commands** — `/open`, `/close`, `/status` with optional room/window/device targeting
- **Time-based rules** — opens at configurable wake times (separate weekday/weekend), closes at bedtime
- **Rising-temp rule** — closes curtains when outdoor temperature rises >1.5 °C over 15 minutes, using an existing TimescaleDB telemetry pipeline
- **Rule notifications** — posts to a Discord channel whenever a rule fires or a BLE command fails

## Device hierarchy

Targets for slash commands resolve from broad to specific:

```
room (bedroom)
  └── window (bedroom_main)
        ├── device (bedroom_main_left)
        └── device (bedroom_main_right)
```

`/open bedroom_main` triggers both curtain motors on that window. `/open bedroom_main_left` targets one motor. `/open` (no argument) defaults to the whole room.

## Configuration

Copy `.env.example` to `.env`:

```env
SWITCHBOT_TOKEN=          # SwitchBot OpenAPI token
SWITCHBOT_SECRET=         # SwitchBot OpenAPI secret

# Device hierarchy — JSON maps
SWITCHBOT_DEVICES={"bedroom_main_left":"<device-id>","bedroom_main_right":"<device-id>"}
SWITCHBOT_WINDOWS={"bedroom_main":["bedroom_main_left","bedroom_main_right"]}
SWITCHBOT_ROOMS={"bedroom":["bedroom_main"]}

# Cron times (HH:MM, local timezone)
WAKE_TIME_WEEKDAY=07:00
WAKE_TIME_WEEKEND=09:00
BEDTIME_WEEKDAY=22:00
BEDTIME_WEEKEND=23:00

OUTDOOR_SENSOR_ID=esp32-outdoor      # sensor_id in readings_aggregated
OUTDOOR_RISE_THRESHOLD_C=1.5

TIMESCALE_DSN=            # PostgreSQL connection string for outdoor sensor data
DISCORD_BOT_TOKEN=
DISCORD_CHANNEL_ID=       # channel for rule alerts and BLE failure notifications

SWITCHBOT_MOCK=           # set to "true" to run without hardware (SimulatedCurtainAdapter)
```

Device IDs are found in the SwitchBot app under Device Settings.

## Development

```sh
npm install
npm run dev       # tsx, reads .env automatically
npm run build     # tsc compile → dist/
npm test          # vitest
npm run lint      # eslint
```

Set `SWITCHBOT_MOCK=true` to run without a physical SwitchBot device. The simulated adapter records open/close calls and returns fixed positions so the full Discord → rule → adapter path can be exercised end-to-end. See `docs/e2e-testing.md` for a full walkthrough.

## Deployment (Raspberry Pi)

Targets Pi OS 64-bit, Node.js 20 (NodeSource), built-in Bluetooth 5.0.

```sh
npm run build
# copy dist/ and package.json to Pi, then npm install --omit=dev
```

Run as a systemd unit with `Restart=always` and `EnvironmentFile=` pointing to `.env`. See `docs/issues/10-systemd-deployment.md`.

## Architecture

| File | Role |
|---|---|
| `src/index.ts` | Entry point — wires adapter, Discord client, rules, and pg pool |
| `src/discord.ts` | Gateway WebSocket, slash command registration and handling, alert poster |
| `src/rules.ts` | Five cron jobs — wake/bedtime open/close + rising-temp check every 5 min |
| `src/switchbot.ts` | `CurtainAdapter` interface, `MockCurtainAdapter`, `SwitchBotCurtainAdapter` (node-switchbot v4) |
| `src/tools.ts` | `getOutdoorTempDelta` — queries `readings_aggregated` in TimescaleDB |

node-switchbot v4 uses a BLE/OpenAPI hybrid: BLE when available, HTTP fallback automatically. Curtain position >50% = open.
