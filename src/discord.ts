import {
  ChatInputCommandInteraction,
  Client,
  Events,
  GatewayIntentBits,
  Message,
  SlashCommandBuilder,
  SlashCommandStringOption,
} from "discord.js";
import type { CurtainAdapter } from "./switchbot.js";

const ROOM = "bedroom";
const OPEN_THRESHOLD = 50;

const targetOption = (opt: SlashCommandStringOption) =>
  opt
    .setName("target")
    .setDescription("Room, window, or device name (default: bedroom)")
    .setRequired(false);

const COMMANDS = [
  new SlashCommandBuilder().setName("open").setDescription("Open curtains").addStringOption(targetOption),
  new SlashCommandBuilder().setName("close").setDescription("Close curtains").addStringOption(targetOption),
  new SlashCommandBuilder().setName("status").setDescription("Get curtain positions").addStringOption(targetOption),
].map((cmd) => cmd.toJSON());

export function createDiscordClient(): Client {
  return new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
    ],
  });
}

export function setupDiscord(client: Client, adapter: CurtainAdapter): void {
  client.once(Events.ClientReady, async (ready) => {
    console.log(
      `[discord] ready — logged in as ${ready.user.tag}, guilds: ${ready.guilds.cache.size}`,
    );
    await ready.application.commands.set(COMMANDS);
    console.log("[discord] slash commands registered");
  });

  client.on(Events.MessageCreate, (message: Message) => {
    if (message.author.bot) return;
    const channelName = message.inGuild() ? message.channel.name : message.channelId;
    console.log(`[discord] ${message.author.tag} in #${channelName}: ${message.content}`);
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    if (!interaction.isChatInputCommand()) return;
    await handleSlashCommand(interaction, adapter).catch((err) => {
      console.error("[discord] interaction error", err);
    });
  });
}

export async function handleSlashCommand(
  interaction: ChatInputCommandInteraction,
  adapter: CurtainAdapter,
): Promise<void> {
  const target = interaction.options.getString("target") ?? ROOM;

  switch (interaction.commandName) {
    case "open": {
      const positions = await adapter.getPositions(target);
      if (positions.every((d) => d.position > OPEN_THRESHOLD)) {
        await interaction.reply(`Curtains already open: ${target}`);
        return;
      }
      try {
        await adapter.open(target);
        await interaction.reply(`Opened curtains: ${target}`);
      } catch (err) {
        await interaction.reply(`BLE failure: ${(err as Error).message}`);
      }
      break;
    }

    case "close": {
      const positions = await adapter.getPositions(target);
      if (positions.every((d) => d.position <= OPEN_THRESHOLD)) {
        await interaction.reply(`Curtains already closed: ${target}`);
        return;
      }
      try {
        await adapter.close(target);
        await interaction.reply(`Closed curtains: ${target}`);
      } catch (err) {
        await interaction.reply(`BLE failure: ${(err as Error).message}`);
      }
      break;
    }

    case "status": {
      const positions = await adapter.getPositions(target);
      const lines = positions.map((d) => {
        const label = d.position > OPEN_THRESHOLD ? "open" : "closed";
        return `${d.name}: ${d.position}% (${label})`;
      });
      await interaction.reply(lines.join("\n") || "No devices found");
      break;
    }
  }
}

export function makePostAlert(client: Client) {
  return async (message: string): Promise<void> => {
    const channelId = process.env.DISCORD_CHANNEL_ID;
    if (!channelId) return;
    const channel = client.channels.cache.get(channelId);
    if (!channel?.isTextBased() || channel.isDMBased()) return;
    await channel.send(message);
  };
}

export async function connectDiscord(client: Client): Promise<void> {
  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token) throw new Error("DISCORD_BOT_TOKEN is not set");
  await client.login(token);
}
