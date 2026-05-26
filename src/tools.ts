import type pg from "pg";

// Queries the readings_aggregated TimescaleDB continuous aggregate (external telemetry pipeline).
// Expected columns: bucket (TIMESTAMPTZ), sensor_id (TEXT), avg_temp (FLOAT8).
// Returns delta (°C) = most recent 5-min avg minus the avg 15 min earlier,
// or null when fewer than 4 buckets exist in the past 20 minutes.
export async function getOutdoorTempDelta(pool: pg.Pool): Promise<number | null> {
  const sensorId = process.env.OUTDOOR_SENSOR_ID ?? "esp32-outdoor";
  const res = await pool.query<{ avg_temp: number }>(
    `SELECT avg_temp
     FROM readings_aggregated
     WHERE sensor_id = $1
       AND bucket >= NOW() - INTERVAL '20 minutes'
     ORDER BY bucket DESC
     LIMIT 4`,
    [sensorId],
  );
  if (res.rows.length < 4) return null;
  return res.rows[0].avg_temp - res.rows[3].avg_temp;
}
