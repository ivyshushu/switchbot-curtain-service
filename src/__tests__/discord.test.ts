import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ChatInputCommandInteraction } from "discord.js";
import { handleSlashCommand } from "../discord.js";
import { MockCurtainAdapter } from "../switchbot.js";

function makeInteraction(commandName: string, target?: string): ChatInputCommandInteraction {
  return {
    commandName,
    isChatInputCommand: () => true,
    reply: vi.fn().mockResolvedValue(undefined),
    options: { getString: (_name: string) => target ?? null },
  } as unknown as ChatInputCommandInteraction;
}

beforeEach(() => vi.clearAllMocks());

describe("/open", () => {
  it("replies already open when all devices > 50", async () => {
    const adapter = new MockCurtainAdapter();
    adapter.mockPositions = [
      { name: "bedroom_left", position: 80 },
      { name: "bedroom_right", position: 90 },
    ];
    const interaction = makeInteraction("open");
    await handleSlashCommand(interaction, adapter);
    expect(interaction.reply).toHaveBeenCalledWith("Curtains already open: bedroom");
    expect(adapter.calls).toHaveLength(0);
  });

  it("opens when any device is ≤ 50", async () => {
    const adapter = new MockCurtainAdapter();
    adapter.mockPositions = [
      { name: "bedroom_left", position: 0 },
      { name: "bedroom_right", position: 0 },
    ];
    const interaction = makeInteraction("open");
    await handleSlashCommand(interaction, adapter);
    expect(adapter.calls).toEqual([{ target: "bedroom", command: "open" }]);
    expect(interaction.reply).toHaveBeenCalledWith("Opened curtains: bedroom");
  });

  it("replies BLE failure when adapter throws", async () => {
    const adapter = new MockCurtainAdapter();
    adapter.mockPositions = [{ name: "bedroom_left", position: 0 }];
    adapter.shouldFail = true;
    const interaction = makeInteraction("open");
    await handleSlashCommand(interaction, adapter);
    expect(interaction.reply).toHaveBeenCalledWith(expect.stringContaining("BLE failure"));
  });
});

describe("/close", () => {
  it("replies already closed when all devices ≤ 50", async () => {
    const adapter = new MockCurtainAdapter();
    adapter.mockPositions = [
      { name: "bedroom_left", position: 0 },
      { name: "bedroom_right", position: 30 },
    ];
    const interaction = makeInteraction("close");
    await handleSlashCommand(interaction, adapter);
    expect(interaction.reply).toHaveBeenCalledWith("Curtains already closed: bedroom");
    expect(adapter.calls).toHaveLength(0);
  });

  it("closes when any device is > 50", async () => {
    const adapter = new MockCurtainAdapter();
    adapter.mockPositions = [
      { name: "bedroom_left", position: 80 },
      { name: "bedroom_right", position: 80 },
    ];
    const interaction = makeInteraction("close");
    await handleSlashCommand(interaction, adapter);
    expect(adapter.calls).toEqual([{ target: "bedroom", command: "close" }]);
    expect(interaction.reply).toHaveBeenCalledWith("Closed curtains: bedroom");
  });
});

describe("/status", () => {
  it("replies with position and open/closed label for each device", async () => {
    const adapter = new MockCurtainAdapter();
    adapter.mockPositions = [
      { name: "bedroom_left", position: 80 },
      { name: "bedroom_right", position: 20 },
    ];
    const interaction = makeInteraction("status");
    await handleSlashCommand(interaction, adapter);
    const reply = vi.mocked(interaction.reply).mock.calls[0][0] as string;
    expect(reply).toContain("bedroom_left: 80% (open)");
    expect(reply).toContain("bedroom_right: 20% (closed)");
  });
});
