import "dotenv/config";
import pg from "pg";
import { createDiscordClient, connectDiscord, setupDiscord, makePostAlert } from "./discord.js";
import { SwitchBotCurtainAdapter, SimulatedCurtainAdapter, parseDeviceConfig } from "./switchbot.js";
import { initRules } from "./rules.js";

async function main() {
  console.log("switchbot-curtain-service starting...");

  const pool = new pg.Pool({ connectionString: process.env.TIMESCALE_DSN });
  const config = parseDeviceConfig();
  const adapter =
    process.env.SWITCHBOT_MOCK === "true"
      ? new SimulatedCurtainAdapter(config)
      : new SwitchBotCurtainAdapter(config);
  await adapter.init();

  const client = createDiscordClient();
  setupDiscord(client, adapter);
  await connectDiscord(client);

  const postAlert = makePostAlert(client);
  initRules(adapter, pool, postAlert);

  process.on("SIGTERM", async () => {
    await adapter.cleanup();
    await pool.end();
    process.exit(0);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
