import { MessageFlags } from "discord.js";
import { filterPodcastsByGenre, getEpisodeById, getPodcastById } from "../lib/integration.js";
import { buildGenreResultMessage, buildEpisodeInfoMessage, buildPodcastEpisodesMessage } from "../lib/ui.js";
import queueManager from "../lib/queueManager.js";
import { buildNowPlayingMessage } from "../lib/ui.js";

function collectGenreData(genre) {
  const podcasts = filterPodcastsByGenre(genre);
  const episodes = podcasts.flatMap(podcast =>
    podcast.episodes.map(episode => ({
      ...episode,
      podcastId: podcast.id,
      podcastTitle: podcast.title,
      imageUrl: podcast.imageUrl
    }))
  );
  return { podcasts, episodes };
}

export async function handleExploreButton(interaction) {
  const parts = interaction.customId.split(':');
  const action = parts[1];
  
  try {
    switch (action) {
      case 'genre':
        await handleGenreSelect(interaction, parts);
        break;
      case 'tab':
        await handleTabSwitch(interaction, parts);
        break;
      case 'page':
        await handlePageChange(interaction, parts);
        break;
      case 'info':
        await handleEpisodeInfo(interaction, parts);
        break;
      case 'add':
        await handleAddToQueue(interaction, parts);
        break;
      case 'podcast':
        await handlePodcastView(interaction, parts);
        break;
      case 'podcast-page':
        await handlePodcastPageChange(interaction, parts);
        break;
      case 'close':
        await handleClose(interaction, parts);
        break;
      case 'back':
        await handleBack(interaction, parts);
        break;
      default:
        await interaction.reply({ content: "알 수 없는 동작이에요.", flags: MessageFlags.Ephemeral });
    }
  } catch (error) {
    console.error("탐색 버튼 처리 중 오류:", error);
    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: "처리 중 오류가 발생했어요.", flags: MessageFlags.Ephemeral });
    }
  }
}

async function handleGenreSelect(interaction, parts) {
  
  const genre = parts[2];
  const { podcasts, episodes } = collectGenreData(genre);

  const payload = buildGenreResultMessage({ 
    genre, 
    podcasts, 
    episodes, 
    page: 1, 
    viewMode: 'episodes' 
  });
  
  await interaction.update({ content: null, embeds: [], ...payload });
}

async function handleTabSwitch(interaction, parts) {
  
  const viewMode = parts[2];
  const genre = parts[3];
  const page = parseInt(parts[4]) || 1;
  const { podcasts, episodes } = collectGenreData(genre);

  const payload = buildGenreResultMessage({ 
    genre, 
    podcasts, 
    episodes, 
    page: 1, 
    viewMode 
  });
  
  await interaction.update({ content: null, embeds: [], ...payload });
}

async function handlePageChange(interaction, parts) {
  
  const viewMode = parts[2];
  const genre = parts[3];
  const page = parseInt(parts[4]) || 1;
  const { podcasts, episodes } = collectGenreData(genre);

  const payload = buildGenreResultMessage({ 
    genre, 
    podcasts, 
    episodes, 
    page, 
    viewMode 
  });
  
  await interaction.update({ content: null, embeds: [], ...payload });
}

async function handleEpisodeInfo(interaction, parts) {
  let episodeId;
  let context;
  const contextType = parts[2];

  if (contextType === "genre" && parts.length >= 7) {
    const genre = parts[3];
    const viewMode = parts[4];
    const page = parseInt(parts[5], 10);
    episodeId = parts[6];
    context = {
      source: {
        type: "genre",
        genre,
        viewMode,
        page: Number.isNaN(page) ? 1 : page
      }
    };
  } else if (contextType === "podcast" && parts.length >= 8) {
    const podcastId = parts[3];
    const detailPageRaw = parseInt(parts[4], 10);
    const genreKeyRaw = parts[5];
    const sourcePageRaw = parseInt(parts[6], 10);
    episodeId = parts[7];
    context = {
      source: {
        type: "podcast",
        podcastId,
        page: Number.isNaN(detailPageRaw) ? 1 : detailPageRaw,
        genre: genreKeyRaw === "none" ? null : genreKeyRaw,
        sourcePage: Number.isNaN(sourcePageRaw) ? 1 : sourcePageRaw
      }
    };
  } else {
    episodeId = parts[2];
  }

  const episode = getEpisodeById(episodeId);
  
  if (!episode) {
    await interaction.reply({ content: "에피소드를 찾을 수 없어요.", flags: MessageFlags.Ephemeral });
    return;
  }
  
  const payload = buildEpisodeInfoMessage(episode, context);
  await interaction.update({ content: null, embeds: [], ...payload });
}

async function handleAddToQueue(interaction, parts) {
  
  const episodeId = parts[2];
  const episode = getEpisodeById(episodeId);
  
  if (!episode) {
    await interaction.reply({ content: "에피소드를 찾을 수 없어요.", flags: MessageFlags.Ephemeral });
    return;
  }
  
  const member = interaction.guild.members.cache.get(interaction.user.id) ?? 
    (await interaction.guild.members.fetch(interaction.user.id));
  const voiceChannel = member?.voice?.channel;
  
  if (!voiceChannel) {
    await interaction.reply({ content: "먼저 음성 채널에 접속해주세요.", flags: MessageFlags.Ephemeral });
    return;
  }
  
  await interaction.deferUpdate();
  
  const { playback, queued } = await queueManager.play({
    guildId: interaction.guildId,
    episode,
    voiceChannel
  });
  
  const payload = buildNowPlayingMessage(playback, {
    requester: interaction.user.username,
    status: queued ? "재생 목록에 추가했어요." : "선택한 에피소드를 재생할게요.",
    showQueue: true
  });
  
  await interaction.editReply(payload);
}

async function handlePodcastView(interaction, parts) {
  
  const podcastId = parts[2];
  const genreKeyRaw = parts[3];
  const sourcePageRaw = parseInt(parts[4], 10);
  const genre = genreKeyRaw === undefined || genreKeyRaw === "none" ? null : genreKeyRaw;
  const sourcePage = Number.isNaN(sourcePageRaw) ? 1 : sourcePageRaw;
  const podcast = getPodcastById(podcastId);
  
  if (!podcast) {
    await interaction.reply({ content: "팟캐스트를 찾을 수 없어요.", flags: MessageFlags.Ephemeral });
    return;
  }
  
  const payload = buildPodcastEpisodesMessage(podcast, { page: 1, genre, sourcePage });
  await interaction.update({ content: null, embeds: [], ...payload });
}

async function handlePodcastPageChange(interaction, parts) {
  
  const podcastId = parts[2];
  const pageRaw = parseInt(parts[3], 10);
  const genreKeyRaw = parts[4];
  const sourcePageRaw = parseInt(parts[5], 10);
  const page = Number.isNaN(pageRaw) ? 1 : pageRaw;
  const genre = genreKeyRaw === undefined || genreKeyRaw === "none" ? null : genreKeyRaw;
  const sourcePage = Number.isNaN(sourcePageRaw) ? 1 : sourcePageRaw;
  const podcast = getPodcastById(podcastId);
  
  if (!podcast) {
    await interaction.reply({ content: "팟캐스트를 찾을 수 없어요.", flags: MessageFlags.Ephemeral });
    return;
  }
  
  const payload = buildPodcastEpisodesMessage(podcast, { page, genre, sourcePage });
  await interaction.update({ content: null, embeds: [], ...payload });
}

async function handleClose(interaction, parts) {
  const contextType = parts[2];

  if (contextType === "genre" && parts.length >= 6) {
    const genre = parts[3];
    const viewMode = parts[4];
    const pageRaw = parseInt(parts[5], 10);
    const page = Number.isNaN(pageRaw) ? 1 : pageRaw;
    const { podcasts, episodes } = collectGenreData(genre);
    const payload = buildGenreResultMessage({ genre, podcasts, episodes, page, viewMode });
    await interaction.update({ content: null, embeds: [], ...payload });
    return;
  }

  if (contextType === "podcast" && parts.length >= 7) {
    const podcastId = parts[3];
    const detailPageRaw = parseInt(parts[4], 10);
    const genreKeyRaw = parts[5];
    const sourcePageRaw = parseInt(parts[6], 10);
    const detailPage = Number.isNaN(detailPageRaw) ? 1 : detailPageRaw;
    const genre = genreKeyRaw === undefined || genreKeyRaw === "none" ? null : genreKeyRaw;
    const sourcePage = Number.isNaN(sourcePageRaw) ? 1 : sourcePageRaw;
    const podcast = getPodcastById(podcastId);
    if (!podcast) {
      await interaction.reply({ content: "팟캐스트를 찾을 수 없어요.", flags: MessageFlags.Ephemeral });
      return;
    }
    const payload = buildPodcastEpisodesMessage(podcast, { page: detailPage, genre, sourcePage });
    await interaction.update({ content: null, embeds: [], ...payload });
    return;
  }

  if (interaction.message?.deletable) {
    await interaction.message.delete().catch(() => {});
    return;
  }

  await interaction.deferUpdate().catch(() => {});
}

async function handleBack(interaction, parts) {
  const contextType = parts[2];
  if (contextType === "podcasts" && parts.length >= 5) {
    const genreKey = parts[3];
    const pageRaw = parseInt(parts[4], 10);
    if (!genreKey || genreKey === "none") {
      await interaction.deferUpdate().catch(() => {});
      return;
    }
    const page = Number.isNaN(pageRaw) ? 1 : pageRaw;
    const { podcasts, episodes } = collectGenreData(genreKey);
    const payload = buildGenreResultMessage({
      genre: genreKey,
      podcasts,
      episodes,
      page,
      viewMode: "podcasts"
    });
    await interaction.update({ content: null, embeds: [], ...payload });
    return;
  }

  await interaction.deferUpdate().catch(() => {});
}
