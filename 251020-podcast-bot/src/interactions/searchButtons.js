import { MessageFlags } from "discord.js";
import { searchEpisodes, searchPodcasts } from "../lib/integration.js";
import { buildSearchResultsMessage } from "../lib/ui.js";

function decodeKeyword(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function collectSearchData(keyword) {
  const podcasts = searchPodcasts(keyword);
  const episodes = searchEpisodes(keyword);
  return { podcasts, episodes };
}

export async function handleSearchButton(interaction) {
  const parts = interaction.customId.split(":");
  const action = parts[1];

  if (!action) {
    await interaction.reply({ content: "잘못된 요청이에요.", flags: MessageFlags.Ephemeral });
    return;
  }

  try {
    switch (action) {
      case "tab": {
        const viewMode = parts[2] ?? "episodes";
        const keyword = decodeKeyword(parts[3] ?? "");
        const { podcasts, episodes } = collectSearchData(keyword);
        const payload = buildSearchResultsMessage({ keyword, podcasts, episodes, page: 1, viewMode });
        await interaction.update({ content: null, embeds: [], ...payload });
        break;
      }
      case "page": {
        const viewMode = parts[2] ?? "episodes";
        const keyword = decodeKeyword(parts[3] ?? "");
        const pageRaw = parseInt(parts[4], 10);
        const page = Number.isNaN(pageRaw) ? 1 : pageRaw;
        const { podcasts, episodes } = collectSearchData(keyword);
        const payload = buildSearchResultsMessage({ keyword, podcasts, episodes, page, viewMode });
        await interaction.update({ content: null, embeds: [], ...payload });
        break;
      }
      default:
        await interaction.reply({ content: "알 수 없는 동작이에요.", flags: MessageFlags.Ephemeral });
    }
  } catch (error) {
    console.error("검색 버튼 처리 중 오류:", error);
    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: "처리 중 오류가 발생했어요.", flags: MessageFlags.Ephemeral });
    }
  }
}
