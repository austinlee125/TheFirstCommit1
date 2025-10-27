import { MessageFlags, SlashCommandBuilder } from "discord.js";
import {
  fetchPodcasts,
  getEpisodeById,
  resolveEpisode,
  searchEpisodes,
  searchPodcasts
} from "../lib/integration.js";
import queueManager from "../lib/queueManager.js";
import { buildNowPlayingMessage } from "../lib/ui.js";

export const data = new SlashCommandBuilder()
  .setName("재생")
  .setDescription("팟캐스트 에피소드를 재생합니다")
  .addStringOption(option =>
    option
      .setName("팟캐스트")
      .setDescription("검색할 팟캐스트 이름")
      .setRequired(false)
      .setAutocomplete(true)
  )
  .addStringOption(option =>
    option
      .setName("에피소드")
      .setDescription("검색할 에피소드 이름")
      .setRequired(false)
      .setAutocomplete(true)
  );

function extractPrefixedId(value, prefix) {
  if (typeof value !== "string") {
    return null;
  }
  const marker = `${prefix}:`;
  return value.startsWith(marker) ? value.slice(marker.length) : null;
}

export async function execute(interaction) {
  const podcastQuery = interaction.options.getString("팟캐스트");
  const episodeQuery = interaction.options.getString("에피소드");
  const podcastId = extractPrefixedId(podcastQuery, "podcast");
  const episodeId = extractPrefixedId(episodeQuery, "episode");
  if (!podcastQuery && !episodeQuery) {
    await interaction.reply({
      content: "팟캐스트 또는 에피소드 중 하나는 입력해야 해요.",
      flags: MessageFlags.Ephemeral
    });
    return;
  }
  const member = interaction.member;
  const voiceChannel = member?.voice?.channel;
  if (!voiceChannel) {
    await interaction.reply({
      content: "먼저 음성 채널에 접속해주세요.",
      flags: MessageFlags.Ephemeral
    });
    return;
  }

  await interaction.deferReply();
  let episode;
  if (episodeId) {
    episode = getEpisodeById(episodeId);
  } else {
    const resolvedPodcastQuery = podcastId
      ? fetchPodcasts().find(podcast => podcast.id === podcastId)?.title
      : podcastQuery;
    episode = resolveEpisode({ podcastQuery: resolvedPodcastQuery, episodeQuery });
  }
  if (!episode) {
    await interaction.editReply({ content: "조건에 맞는 에피소드를 찾지 못했어요." });
    return;
  }
  const guildId = interaction.guildId;
  const { playback, queued } = await queueManager.play({
    guildId,
    episode,
    voiceChannel
  });
  const payload = buildNowPlayingMessage(playback, {
    requester: interaction.user.username,
    status: queued ? "재생 목록에 추가했어요." : "재생을 시작했어요!",
    showQueue: true
  });
  await interaction.editReply(payload);
}

export async function autocomplete(interaction) {
  const focused = interaction.options.getFocused(true);
  const value = focused.value ?? "";
  if (focused.name === "팟캐스트") {
    const matches = (value ? searchPodcasts(value) : fetchPodcasts()).slice(0, 25);
    await interaction.respond(
      matches.map(podcast => ({
        name: podcast.title,
        value: `podcast:${podcast.id}`
      }))
    );
    return;
  }
  if (focused.name === "에피소드") {
    const rawPodcast = interaction.options.getString("팟캐스트");
    const podcastId = extractPrefixedId(rawPodcast, "podcast");
    const keyword = value || "";
    let matches = searchEpisodes(keyword);
    if (podcastId) {
      matches = matches.filter(episode => episode.podcastId === podcastId);
    } else if (rawPodcast) {
      const [firstMatch] = searchPodcasts(rawPodcast);
      if (firstMatch) {
        matches = matches.filter(episode => episode.podcastId === firstMatch.id);
      }
    }
    if (!matches.length) {
      matches = searchEpisodes(keyword);
    }
    await interaction.respond(
      matches.slice(0, 25).map(episode => ({
        name: `${episode.podcastTitle} · ${episode.title}`.substring(0, 100),
        value: `episode:${episode.id}`
      }))
    );
    return;
  }
  await interaction.respond([]);
}
