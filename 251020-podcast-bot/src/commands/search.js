import { SlashCommandBuilder } from "discord.js";
import { searchPodcasts, searchEpisodes } from "../lib/integration.js";
import { buildSearchResultsMessage } from "../lib/ui.js";

export const data = new SlashCommandBuilder()
  .setName("검색")
  .setDescription("팟캐스트와 에피소드를 검색해요")
  .addStringOption(option =>
    option
      .setName("키워드")
      .setDescription("검색할 키워드")
      .setRequired(true)
  );

export async function execute(interaction) {
  const keyword = interaction.options.getString("키워드", true);
  await interaction.deferReply();
  const podcasts = searchPodcasts(keyword);
  const episodes = searchEpisodes(keyword);
  const payload = buildSearchResultsMessage({ keyword, podcasts, episodes });
  await interaction.editReply(payload);
}
