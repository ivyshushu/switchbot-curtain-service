# E2E Testing Guide (No Hardware)

Tests the full Discord integration using `SimulatedCurtainAdapter` — no SwitchBot device required.

## Setup

1. Copy `.env.example` to `.env` and fill in Discord credentials:

```env
DISCORD_BOT_TOKEN=<your-bot-token>
DISCORD_CHANNEL_ID=<channel-id-for-alerts>
SWITCHBOT_MOCK=true

# Device config — required even in mock mode (used by resolveTarget)
SWITCHBOT_DEVICES={"bedroom_main_left":"MOCK1","bedroom_main_right":"MOCK2"}
SWITCHBOT_WINDOWS={"bedroom_main":["bedroom_main_left","bedroom_main_right"]}
SWITCHBOT_ROOMS={"bedroom":["bedroom_main"]}

# Cron times — set close to now to test rules without waiting
WAKE_TIME_WEEKDAY=07:00
WAKE_TIME_WEEKEND=09:00
BEDTIME_WEEKDAY=22:00
BEDTIME_WEEKEND=23:00

OUTDOOR_SENSOR_ID=esp32-outdoor
OUTDOOR_RISE_THRESHOLD_C=1.5
TIMESCALE_DSN=  # can be empty; rising-temp rule will fire offline alert
```

2. Start the service:

```sh
npm run dev
```

Expected startup log:
```
switchbot-curtain-service starting...
[discord] ready — logged in as <BotName>#0000, guilds: 1
[discord] slash commands registered
[rules] cron jobs scheduled
```

## Slash Command Tests

All commands accept an optional `target` argument. Valid values are a room name (`bedroom`), a window name (`bedroom_main`), or a device name (`bedroom_main_left`). Omitting `target` defaults to `bedroom`.

### `/status`

| Command | Expected reply |
|---|---|
| `/status` | `bedroom_main_left: 0% (closed)`<br>`bedroom_main_right: 0% (closed)` |
| `/status bedroom_main` | same two devices |
| `/status bedroom_main_left` | `bedroom_main_left: 0% (closed)` |

Simulated curtains start closed (position 0).

### `/open`

| Command | Expected reply |
|---|---|
| `/open` | `Opened curtains: bedroom` |
| `/open bedroom_main` | `Opened curtains: bedroom_main` |
| `/open bedroom_main_left` | `Opened curtains: bedroom_main_left` |

After opening, run `/status` again — positions should show 100% (open).

### `/open` — already open guard

Run `/open` a second time without closing first.

Expected: `Curtains already open: bedroom`

### `/close`

| Command | Expected reply |
|---|---|
| `/close` | `Closed curtains: bedroom` |
| `/close bedroom_main` | `Closed curtains: bedroom_main` |
| `/close bedroom_main_left` | `Closed curtains: bedroom_main_left` |

### `/close` — already closed guard

Run `/close` when curtains are already closed.

Expected: `Curtains already closed: bedroom`

### Invalid target

| Command | Expected reply |
|---|---|
| `/open living_room` | `BLE failure: "living_room" is not a known room, window, or device` |

## Rule Alerts

Rules post to `DISCORD_CHANNEL_ID` (not as command replies).

**Time-based rules** — temporarily change `WAKE_TIME_WEEKDAY` or `BEDTIME_WEEKDAY` to 1–2 minutes from now, restart, and wait. Expected alert format:
```
[07:00] Opened bedroom curtains — wake_time_weekday.
[22:00] Closed bedroom curtains — bedtime_weekday.
```

**Rising-temp rule** — with `TIMESCALE_DSN` empty, the rising-temp rule fires its offline alert within 5 minutes of startup:
```
Outdoor sensor offline — rising-temp rule paused.
```
This confirms the rule is running and alert delivery works end-to-end.
