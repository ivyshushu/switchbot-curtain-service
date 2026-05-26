import cron from "node-cron";
import type pg from "pg";
import type { CurtainAdapter } from "./switchbot.js";
import { getOutdoorTempDelta } from "./tools.js";

type PostAlert = (msg: string) => Promise<void>;

const ROOM = "bedroom";
// Curtain is considered open when position > OPEN_THRESHOLD.
// Verify this matches physical device behaviour on first run.
const OPEN_THRESHOLD = 50;

function timeToCron(hhmm: string, days: string): string {
  const [hours, minutes] = hhmm.split(":");
  return `${minutes} ${hours} * * ${days}`;
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
}

async function isOpen(adapter: CurtainAdapter): Promise<boolean> {
  const positions = await adapter.getPositions(ROOM);
  return positions.every((d) => d.position > OPEN_THRESHOLD);
}

async function isClosed(adapter: CurtainAdapter): Promise<boolean> {
  const positions = await adapter.getPositions(ROOM);
  return positions.every((d) => d.position <= OPEN_THRESHOLD);
}

export async function runOpenRule(
  reason: "wake_time_weekday" | "wake_time_weekend",
  adapter: CurtainAdapter,
  postAlert: PostAlert,
): Promise<void> {
  if (await isOpen(adapter)) return;
  try {
    await adapter.open(ROOM);
    await postAlert(`[${formatTime(new Date())}] Opened bedroom curtains — ${reason}.`);
  } catch (err) {
    await postAlert(`BLE failure opening curtains: ${(err as Error).message}`);
  }
}

export async function runCloseRule(
  reason: "bedtime_weekday" | "bedtime_weekend" | "rising_temp",
  adapter: CurtainAdapter,
  postAlert: PostAlert,
): Promise<void> {
  if (await isClosed(adapter)) return;
  try {
    await adapter.close(ROOM);
    await postAlert(`[${formatTime(new Date())}] Closed bedroom curtains — ${reason}.`);
  } catch (err) {
    await postAlert(`BLE failure closing curtains: ${(err as Error).message}`);
  }
}

export async function runRisingTempRule(
  adapter: CurtainAdapter,
  pool: pg.Pool,
  postAlert: PostAlert,
  offlineAlertState: { sent: boolean },
): Promise<void> {
  const delta = await getOutdoorTempDelta(pool);

  if (delta === null) {
    if (!offlineAlertState.sent) {
      offlineAlertState.sent = true;
      await postAlert("Outdoor sensor offline — rising-temp rule paused.");
    }
    return;
  }

  offlineAlertState.sent = false;
  const threshold = parseFloat(process.env.OUTDOOR_RISE_THRESHOLD_C ?? "1.5");
  if (delta <= threshold) return;
  await runCloseRule("rising_temp", adapter, postAlert);
}

export function initRules(
  adapter: CurtainAdapter,
  pool: pg.Pool,
  postAlert: PostAlert,
): void {
  const wakeWeekday = process.env.WAKE_TIME_WEEKDAY ?? "07:00";
  const wakeWeekend = process.env.WAKE_TIME_WEEKEND ?? "09:00";
  const bedWeekday = process.env.BEDTIME_WEEKDAY ?? "22:00";
  const bedWeekend = process.env.BEDTIME_WEEKEND ?? "23:00";

  const offlineAlertState = { sent: false };

  cron.schedule(timeToCron(wakeWeekday, "1-5"), () =>
    runOpenRule("wake_time_weekday", adapter, postAlert).catch(console.error),
  );
  cron.schedule(timeToCron(wakeWeekend, "0,6"), () =>
    runOpenRule("wake_time_weekend", adapter, postAlert).catch(console.error),
  );
  cron.schedule(timeToCron(bedWeekday, "1-5"), () =>
    runCloseRule("bedtime_weekday", adapter, postAlert).catch(console.error),
  );
  cron.schedule(timeToCron(bedWeekend, "0,6"), () =>
    runCloseRule("bedtime_weekend", adapter, postAlert).catch(console.error),
  );
  cron.schedule("*/5 * * * *", () =>
    runRisingTempRule(adapter, pool, postAlert, offlineAlertState).catch(console.error),
  );

  console.log("[rules] cron jobs scheduled");
}
