import "dotenv/config";
import { Client, Collection, Events, GatewayIntentBits, MessageFlags } from "discord.js";
import * as play from "./commands/play.js";
import * as skip from "./commands/skip.js";
import * as search from "./commands/search.js";
import * as stop from "./commands/stop.js";
import * as resume from "./commands/resume.js";
import * as disconnect from "./commands/disconnect.js";
import * as seek from "./commands/seek.js";
import * as explore from "./commands/explore.js";
import * as history from "./commands/history.js";
import * as speed from "./commands/speed.js";
import * as playlistClear from "./commands/playlistClear.js";
import * as playlistSkip from "./commands/playlistSkip.js";
import * as help from "./commands/help.js";
import queueManager from "./lib/queueManager.js";
import { handleEpisodeSelect } from "./interactions/selectEpisode.js";
import { handleGenreSelect } from "./interactions/selectGenre.js";
import { handleControlButton } from "./interactions/controlButtons.js";
import { handleSeekModal } from "./interactions/seekModal.js";
import { handleExploreButton } from "./interactions/exploreButtons.js";
import { handleSearchButton } from "./interactions/searchButtons.js";

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMembers
  ]
});

const commandModules = [
  play,
  skip,
  search,
  stop,
  resume,
  disconnect,
  seek,
  explore,
  history,
  speed,
  playlistClear,
  playlistSkip,
  help
];

client.commands = new Collection();
for (const command of commandModules) {
  client.commands.set(command.data.name, command);
}

client.once(Events.ClientReady, readyClient => {
  console.log(`봇이 준비됐어요: ${readyClient.user.tag}`);
});

client.on(Events.InteractionCreate, async interaction => {
  try {
    if (interaction.isAutocomplete()) {
      const command = client.commands.get(interaction.commandName);
      if (!command || typeof command.autocomplete !== "function") {
        await interaction.respond([]);
        return;
      }
      await command.autocomplete(interaction);
      return;
    }

    if (interaction.isChatInputCommand()) {
      const command = client.commands.get(interaction.commandName);
      if (!command) {
        await interaction.reply({ content: "명령어를 찾을 수 없어요.", flags: MessageFlags.Ephemeral });
        return;
      }
      await command.execute(interaction);
      return;
    }

    if (interaction.isStringSelectMenu()) {
      if (interaction.customId === "search:episode" || interaction.customId === "explore:episode") {
        await handleEpisodeSelect(interaction);
        return;
      }
    }

    if (interaction.isButton()) {
      if (interaction.customId.startsWith("control-")) {
        await handleControlButton(interaction);
        return;
      }
      if (interaction.customId.startsWith("explore:")) {
        await handleExploreButton(interaction);
        return;
      }
      if (interaction.customId.startsWith("search:")) {
        await handleSearchButton(interaction);
        return;
      }
    }

    if (interaction.isModalSubmit()) {
      if (interaction.customId === "control:seek") {
        await handleSeekModal(interaction);
        return;
      }
    }
  } catch (error) {
  console.error("상호작용 처리 중 오류", error);
    if (interaction.deferred) {
      await interaction.editReply({ content: "처리 중 오류가 발생했어요." });
    } else if (!interaction.replied) {
      await interaction.reply({ content: "처리 중 오류가 발생했어요.", flags: MessageFlags.Ephemeral });
    }
  }
});

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error("DISCORD_TOKEN 이 설정되지 않았어요.");
  process.exit(1);
}

client.login(token);

process.on("SIGTERM", async () => {
  console.log("봇을 종료할게요...");
  for (const [guildId] of queueManager.playbacks) {
    await queueManager.disconnect(guildId).catch(() => {});
  }
  client.destroy();
  process.exit(0);
});
