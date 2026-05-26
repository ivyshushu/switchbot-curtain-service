import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import pg from "pg";
import { getOutdoorTempDelta } from "../tools.js";

let container: StartedPostgreSqlContainer;
let pool: pg.Pool;

beforeAll(async () => {
  container = await new PostgreSqlContainer("postgres:16-alpine").start();
  pool = new pg.Pool({ connectionString: container.getConnectionUri() });
  await pool.query(`
    CREATE TABLE readings_aggregated (
      bucket     TIMESTAMPTZ NOT NULL,
      sensor_id  TEXT NOT NULL,
      avg_temp   DOUBLE PRECISION NOT NULL
    )
  `);
  process.env.OUTDOOR_SENSOR_ID = "esp32-outdoor";
}, 60_000);

afterAll(async () => {
  await pool.end();
  await container.stop();
});

const sensorId = "esp32-outdoor";

async function seedTemps(temps: number[]) {
  await pool.query("DELETE FROM readings_aggregated WHERE sensor_id = $1", [sensorId]);
  const now = Date.now();
  for (let i = 0; i < temps.length; i++) {
    const bucket = new Date(now - i * 5 * 60_000).toISOString();
    await pool.query("INSERT INTO readings_aggregated VALUES ($1, $2, $3)", [
      bucket,
      sensorId,
      temps[i],
    ]);
  }
}

describe("getOutdoorTempDelta", () => {
  it("returns positive delta for rising sequence", async () => {
    await seedTemps([22.0, 21.5, 21.0, 20.0]);
    expect(await getOutdoorTempDelta(pool)).toBeCloseTo(2.0);
  });

  it("returns negative delta for falling sequence", async () => {
    await seedTemps([20.0, 20.5, 21.0, 22.0]);
    expect(await getOutdoorTempDelta(pool)).toBeCloseTo(-2.0);
  });

  it("returns null when fewer than 4 buckets exist", async () => {
    await pool.query("DELETE FROM readings_aggregated WHERE sensor_id = $1", [sensorId]);
    expect(await getOutdoorTempDelta(pool)).toBeNull();
  });
});
