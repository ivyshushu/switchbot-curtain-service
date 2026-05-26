import { describe, it, expect, vi, beforeEach } from "vitest";
import type pg from "pg";
import { runOpenRule, runCloseRule, runRisingTempRule } from "../rules.js";
import { MockCurtainAdapter } from "../switchbot.js";

vi.mock("../tools.js", () => ({
  getOutdoorTempDelta: vi.fn(),
}));

import { getOutdoorTempDelta } from "../tools.js";

const fakePool = {} as pg.Pool;
const postAlert = vi.fn().mockResolvedValue(undefined);

beforeEach(() => vi.clearAllMocks());

describe("runOpenRule", () => {
  it("skips silently when all curtains are already open (position > 50)", async () => {
    const adapter = new MockCurtainAdapter();
    adapter.mockPositions = [
      { name: "bedroom_left", position: 80 },
      { name: "bedroom_right", position: 90 },
    ];
    await runOpenRule("wake_time_weekday", adapter, postAlert);
    expect(adapter.calls).toHaveLength(0);
    expect(postAlert).not.toHaveBeenCalled();
  });

  it("opens when any curtain is ≤ 50 and posts alert with reason", async () => {
    const adapter = new MockCurtainAdapter();
    adapter.mockPositions = [{ name: "bedroom_left", position: 0 }];
    await runOpenRule("wake_time_weekday", adapter, postAlert);
    expect(adapter.calls).toEqual([{ target: "bedroom", command: "open" }]);
    expect(postAlert).toHaveBeenCalledWith(expect.stringContaining("wake_time_weekday"));
  });

  it("posts BLE failure alert without calling openRoom when adapter throws", async () => {
    const adapter = new MockCurtainAdapter();
    adapter.mockPositions = [{ name: "bedroom_left", position: 0 }];
    adapter.shouldFail = true;
    await runOpenRule("wake_time_weekend", adapter, postAlert);
    expect(postAlert).toHaveBeenCalledWith(expect.stringContaining("BLE failure"));
  });
});

describe("runCloseRule", () => {
  it("skips silently when all curtains are already closed (position ≤ 50)", async () => {
    const adapter = new MockCurtainAdapter();
    adapter.mockPositions = [{ name: "bedroom_left", position: 0 }];
    await runCloseRule("bedtime_weekday", adapter, postAlert);
    expect(adapter.calls).toHaveLength(0);
  });

  it("closes when any curtain is > 50 with correct reason", async () => {
    const adapter = new MockCurtainAdapter();
    adapter.mockPositions = [{ name: "bedroom_left", position: 80 }];
    await runCloseRule("bedtime_weekend", adapter, postAlert);
    expect(adapter.calls).toEqual([{ target: "bedroom", command: "close" }]);
    expect(postAlert).toHaveBeenCalledWith(expect.stringContaining("bedtime_weekend"));
  });
});

describe("runRisingTempRule", () => {
  it("closes when delta exceeds threshold and curtains are open", async () => {
    vi.mocked(getOutdoorTempDelta).mockResolvedValue(2.0);
    process.env.OUTDOOR_RISE_THRESHOLD_C = "1.5";
    const adapter = new MockCurtainAdapter();
    adapter.mockPositions = [{ name: "bedroom_left", position: 80 }];
    await runRisingTempRule(adapter, fakePool, postAlert, { sent: false });
    expect(adapter.calls).toEqual([{ target: "bedroom", command: "close" }]);
  });

  it("skips when delta is below threshold", async () => {
    vi.mocked(getOutdoorTempDelta).mockResolvedValue(1.0);
    const adapter = new MockCurtainAdapter();
    adapter.mockPositions = [{ name: "bedroom_left", position: 80 }];
    await runRisingTempRule(adapter, fakePool, postAlert, { sent: false });
    expect(adapter.calls).toHaveLength(0);
  });

  it("posts offline alert exactly once per process lifetime", async () => {
    vi.mocked(getOutdoorTempDelta).mockResolvedValue(null);
    const adapter = new MockCurtainAdapter();
    const offlineState = { sent: false };
    await runRisingTempRule(adapter, fakePool, postAlert, offlineState);
    await runRisingTempRule(adapter, fakePool, postAlert, offlineState);
    await runRisingTempRule(adapter, fakePool, postAlert, offlineState);
    expect(postAlert).toHaveBeenCalledTimes(1);
    expect(postAlert).toHaveBeenCalledWith(expect.stringContaining("offline"));
  });

  it("resets offline flag when sensor comes back", async () => {
    vi.mocked(getOutdoorTempDelta).mockResolvedValue(null);
    const adapter = new MockCurtainAdapter();
    const offlineState = { sent: false };
    await runRisingTempRule(adapter, fakePool, postAlert, offlineState);
    expect(offlineState.sent).toBe(true);

    vi.mocked(getOutdoorTempDelta).mockResolvedValue(0.5);
    adapter.mockPositions = [{ name: "bedroom_left", position: 80 }];
    await runRisingTempRule(adapter, fakePool, postAlert, offlineState);
    expect(offlineState.sent).toBe(false);
  });
});
