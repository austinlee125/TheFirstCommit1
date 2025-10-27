import { MessageFlags, SlashCommandBuilder } from "discord.js";
import { listGenres } from "../lib/integration.js";
import { buildExplorePromptMessage } from "../lib/ui.js";

export const data = new SlashCommandBuilder()
  .setName("탐색")
  .setDescription("장르별로 팟캐스트를 탐색해요");

export async function execute(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const genres = listGenres();
  const payload = buildExplorePromptMessage(genres);
  await interaction.editReply(payload);
}
