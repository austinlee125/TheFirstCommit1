import "dotenv/config";
import { REST, Routes, Client, GatewayIntentBits } from "discord.js";
import * as play from "./src/commands/play.js";
import * as skip from "./src/commands/skip.js";
import * as search from "./src/commands/search.js";
import * as stop from "./src/commands/stop.js";
import * as resume from "./src/commands/resume.js";
import * as disconnect from "./src/commands/disconnect.js";
import * as seek from "./src/commands/seek.js";
import * as explore from "./src/commands/explore.js";
import * as history from "./src/commands/history.js";
import * as speed from "./src/commands/speed.js";
import * as playlistClear from "./src/commands/playlistClear.js";
import * as playlistSkip from "./src/commands/playlistSkip.js";
import * as help from "./src/commands/help.js";

const token = process.env.DISCORD_TOKEN;
const clientId = process.env.CLIENT_ID;

if (!token || !clientId) {
  console.error("DISCORD_TOKEN 또는 CLIENT_ID가 설정되지 않았어요.");
  process.exit(1);
}

const commands = [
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
].map(command => command.data.toJSON());

const rest = new REST({ version: "10" }).setToken(token);

async function removeGlobalCommands() {
  const globalCommands = await rest.get(Routes.applicationCommands(clientId));
  await Promise.all(
    globalCommands.map(cmd => rest.delete(Routes.applicationCommand(clientId, cmd.id)))
  );
  console.log(`Removed ${globalCommands.length} global commands.`);
}

async function deployGuildCommands(guildIds) {
  for (const guildId of guildIds) {
    const existing = await rest.get(Routes.applicationGuildCommands(clientId, guildId));
    await Promise.all(
      existing.map(cmd => rest.delete(Routes.applicationGuildCommand(clientId, guildId, cmd.id)))
    );
    await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body: commands });
    console.log(`Deployed ${commands.length} commands to guild ${guildId}.`);
  }
}

async function main() {
  await removeGlobalCommands();
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });
  await client.login(token);
  const guildIds = new Set(client.guilds.cache.map(guild => guild.id));
  if (process.env.DEV_GUILD_ID) {
    guildIds.add(process.env.DEV_GUILD_ID);
  }
  await deployGuildCommands(guildIds);
  await client.destroy();
  console.log("All guild commands deployed.");
}

main().catch(error => {
  console.error("Failed to deploy commands", error);
  process.exit(1);
});
