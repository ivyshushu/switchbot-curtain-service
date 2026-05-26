import { describe, it, expect } from "vitest";
import { MockCurtainAdapter, parseDeviceConfig } from "../switchbot.js";

describe("MockCurtainAdapter", () => {
  it("records target and command on open", async () => {
    const adapter = new MockCurtainAdapter();
    await adapter.open("bedroom");
    expect(adapter.calls).toEqual([{ target: "bedroom", command: "open" }]);
  });

  it("records target and command on close", async () => {
    const adapter = new MockCurtainAdapter();
    await adapter.close("bedroom");
    expect(adapter.calls).toEqual([{ target: "bedroom", command: "close" }]);
  });

  it("throws when shouldFail is set", async () => {
    const adapter = new MockCurtainAdapter();
    adapter.shouldFail = true;
    await expect(adapter.open("bedroom")).rejects.toThrow("Mock BLE failure");
    await expect(adapter.close("bedroom")).rejects.toThrow("Mock BLE failure");
  });

  it("returns mockPositions from getRoomPositions", async () => {
    const adapter = new MockCurtainAdapter();
    adapter.mockPositions = [
      { name: "bedroom_left", position: 0 },
      { name: "bedroom_right", position: 0 },
    ];
    const result = await adapter.getPositions("bedroom");
    expect(result).toEqual(adapter.mockPositions);
  });
});

describe("parseDeviceConfig", () => {
  it("parses all three maps from env", () => {
    process.env.SWITCHBOT_DEVICES = JSON.stringify({ bedroom_main_left: "ID1", bedroom_main_right: "ID2" });
    process.env.SWITCHBOT_WINDOWS = JSON.stringify({ bedroom_main: ["bedroom_main_left", "bedroom_main_right"] });
    process.env.SWITCHBOT_ROOMS = JSON.stringify({ bedroom: ["bedroom_main"] });
    const config = parseDeviceConfig();
    expect(config.devices).toEqual({ bedroom_main_left: "ID1", bedroom_main_right: "ID2" });
    expect(config.windows).toEqual({ bedroom_main: ["bedroom_main_left", "bedroom_main_right"] });
    expect(config.rooms).toEqual({ bedroom: ["bedroom_main"] });
  });

  it("defaults to empty maps when env vars are absent", () => {
    delete process.env.SWITCHBOT_DEVICES;
    delete process.env.SWITCHBOT_WINDOWS;
    delete process.env.SWITCHBOT_ROOMS;
    const config = parseDeviceConfig();
    expect(config.devices).toEqual({});
    expect(config.windows).toEqual({});
    expect(config.rooms).toEqual({});
  });
});
