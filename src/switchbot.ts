import { SwitchBot, WoCurtain } from "node-switchbot";
import type { CurtainStatus } from "node-switchbot/dist/types/device.js";

// Config loaded from env vars. Three-level hierarchy: room → windows → devices.
// SWITCHBOT_DEVICES: JSON map of device name → SwitchBot device ID
// SWITCHBOT_WINDOWS: JSON map of window name → list of device names (2 curtains per window)
// SWITCHBOT_ROOMS:   JSON map of room name → list of window names
export interface DeviceConfig {
  devices: Record<string, string>;
  windows: Record<string, string[]>;
  rooms: Record<string, string[]>;
}

export function parseDeviceConfig(): DeviceConfig {
  return {
    devices: JSON.parse(process.env.SWITCHBOT_DEVICES ?? "{}"),
    windows: JSON.parse(process.env.SWITCHBOT_WINDOWS ?? "{}"),
    rooms: JSON.parse(process.env.SWITCHBOT_ROOMS ?? "{}"),
  };
}

export interface DevicePosition {
  name: string;
  // 0 = fully closed, 100 = fully open (verify against physical device on first run)
  position: number;
}

// target may be a room name, window name, or device name — resolved in that order.
export interface CurtainAdapter {
  init(): Promise<void>;
  open(target: string): Promise<void>;
  close(target: string): Promise<void>;
  getPositions(target: string): Promise<DevicePosition[]>;
  cleanup(): Promise<void>;
}

// Simulates real curtain state in memory. Use with SWITCHBOT_MOCK=true for e2e Discord testing
// without hardware. open/close update positions so subsequent status checks reflect the change.
export class SimulatedCurtainAdapter implements CurtainAdapter {
  private readonly positions: Map<string, number>;
  private readonly config: DeviceConfig;

  constructor(config: DeviceConfig, initialPosition = 0) {
    this.config = config;
    this.positions = new Map(Object.keys(config.devices).map((name) => [name, initialPosition]));
  }

  async init(): Promise<void> {
    console.log("[switchbot:sim] no real BLE — using SimulatedCurtainAdapter");
  }

  async open(target: string): Promise<void> {
    const names = this.resolveDeviceNames(target);
    names.forEach((name) => this.positions.set(name, 100));
    console.log(`[switchbot:sim] open ${target}: ${names.join(", ")} → 100%`);
  }

  async close(target: string): Promise<void> {
    const names = this.resolveDeviceNames(target);
    names.forEach((name) => this.positions.set(name, 0));
    console.log(`[switchbot:sim] close ${target}: ${names.join(", ")} → 0%`);
  }

  async getPositions(target: string): Promise<DevicePosition[]> {
    return this.resolveDeviceNames(target).map((name) => ({
      name,
      position: this.positions.get(name) ?? 0,
    }));
  }

  async cleanup(): Promise<void> {}

  private resolveDeviceNames(target: string): string[] {
    if (this.config.rooms[target]) {
      return this.config.rooms[target].flatMap((win) => this.config.windows[win] ?? []);
    }
    if (this.config.windows[target]) {
      return this.config.windows[target];
    }
    if (this.config.devices[target]) {
      return [target];
    }
    throw new Error(`"${target}" is not a known room, window, or device`);
  }
}

export class MockCurtainAdapter implements CurtainAdapter {
  calls: Array<{ target: string; command: "open" | "close" }> = [];
  mockPositions: DevicePosition[] = [];
  shouldFail = false;

  async init(): Promise<void> {}

  async open(target: string): Promise<void> {
    if (this.shouldFail) throw new Error("Mock BLE failure");
    this.calls.push({ target, command: "open" });
  }

  async close(target: string): Promise<void> {
    if (this.shouldFail) throw new Error("Mock BLE failure");
    this.calls.push({ target, command: "close" });
  }

  async getPositions(_target: string): Promise<DevicePosition[]> {
    return this.mockPositions;
  }

  async cleanup(): Promise<void> {}
}

// WoCurtain is node-switchbot's implementation of the SwitchBot open BLE protocol for Curtain
// and Curtain 3 devices. It extends SwitchBotDevice and exposes open()/close()/getStatus() via
// both BLE (direct GATT write) and OpenAPI (HTTP fallback). DeviceManager.get() returns the base
// SwitchBotDevice type, so we assert WoCurtain with instanceof after checking device discovery.
export class SwitchBotCurtainAdapter implements CurtainAdapter {
  private readonly switchbot: SwitchBot;
  private readonly config: DeviceConfig;

  constructor(config: DeviceConfig) {
    this.config = config;
    this.switchbot = new SwitchBot({
      token: process.env.SWITCHBOT_TOKEN,
      secret: process.env.SWITCHBOT_SECRET,
      enableBLE: true,
      enableFallback: true,
    });
  }

  async init(): Promise<void> {
    await this.switchbot.discover();
    console.log(`[switchbot] discovered ${this.switchbot.devices.list().length} device(s)`);
  }

  async open(target: string): Promise<void> {
    const devices = this.resolveTarget(target);
    await Promise.all(devices.map(({ device }) => device.open()));
  }

  async close(target: string): Promise<void> {
    const devices = this.resolveTarget(target);
    await Promise.all(devices.map(({ device }) => device.close()));
  }

  async getPositions(target: string): Promise<DevicePosition[]> {
    const devices = this.resolveTarget(target);
    return Promise.all(
      devices.map(async ({ name, device }) => {
        const status: CurtainStatus = await device.getStatus();
        return { name, position: status.position };
      }),
    );
  }

  async cleanup(): Promise<void> {
    await this.switchbot.cleanup();
  }

  private resolveTarget(target: string): { name: string; device: WoCurtain }[] {
    if (this.config.rooms[target]) return this.resolveRoom(target);
    if (this.config.windows[target]) return this.resolveWindow(target);
    if (this.config.devices[target]) return [this.resolveDevice(target)];
    throw new Error(`"${target}" is not a known room, window, or device`);
  }

  private resolveRoom(room: string): { name: string; device: WoCurtain }[] {
    return this.config.rooms[room].flatMap((win) => this.resolveWindow(win));
  }

  private resolveWindow(windowName: string): { name: string; device: WoCurtain }[] {
    const deviceNames = this.config.windows[windowName];
    if (!deviceNames?.length) throw new Error(`No devices configured for window "${windowName}"`);
    return deviceNames.map((name) => this.resolveDevice(name));
  }

  private resolveDevice(name: string): { name: string; device: WoCurtain } {
    const id = this.config.devices[name];
    if (!id) throw new Error(`No device ID configured for "${name}"`);
    const raw = this.switchbot.devices.get(id);
    if (!raw) throw new Error(`Device "${name}" (${id}) not found — run discover() first`);
    if (!(raw instanceof WoCurtain)) throw new Error(`Device "${name}" (${id}) is not a WoCurtain`);
    return { name, device: raw };
  }
}
