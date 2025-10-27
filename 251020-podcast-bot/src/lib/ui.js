import {
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MessageFlags,
  StringSelectMenuBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  SectionBuilder,
  ThumbnailBuilder
} from "discord.js";
import { format } from "date-fns";
import { getEpisodeById } from "./integration.js";
import { formatEmoji, getEmojiIdentifier } from "./emojis.js";
import { formatDuration } from "./time.js";

const ACCENT_PRIMARY = 0x5865f2;
const ACCENT_SECONDARY = 0x2f3136;
const SUMMARY_LIMIT = 220;
const NOW_PLAYING_ICON_URL = "https://cdn.discordapp.com/attachments/1410249463968301138/1429737662893264948/ezgif.com-animated-gif-maker28129.gif?ex=68ffcc36&is=68fe7ab6&hm=fd82ab332eca66bfed91b6c802cf53d7fb50bcf8f672fcec5a5d60f6b1443455";

function wrapDisplay(components) {
  return { components, flags: MessageFlags.IsComponentsV2 };
}

function sanitizeText(text, limit = SUMMARY_LIMIT) {
  if (!text) {
    return null;
  }
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) {
    return null;
  }
  if (normalized.length <= limit) {
    return normalized;
  }
  return `${normalized.slice(0, limit - 1)}…`;
}

function resolveEpisodeSource(raw) {
  if (!raw) {
    return null;
  }
  const source = getEpisodeById(raw.externalId ?? raw.id);
  if (source) {
    return source;
  }
  return {
    id: raw.externalId ?? raw.id,
    title: raw.title,
    summary: raw.summary ?? raw.description ?? null,
    description: raw.description ?? raw.summary ?? null,
    durationSeconds: raw.durationSeconds ?? null,
    podcastTitle: raw.podcastTitle ?? raw.podcast?.title ?? null,
    podcastId: raw.podcastId ?? raw.podcast?.id ?? null,
    imageUrl: raw.imageUrl ?? raw.podcast?.imageUrl ?? null,
    publishedAt: raw.publishedAt ?? null
  };
}

function buildEpisodeSummary(episode) {
  return sanitizeText(episode.summary ?? episode.description ?? "");
}

function formatDurationSafe(seconds, fallback = "00:00:00") {
  const formatted = formatDuration(seconds);
  if (formatted === "-" && fallback) {
    return fallback;
  }
  return formatted === "-" ? "-" : formatted;
}

function buildPlaybackLengthLine(episode, state) {
  const currentSeconds = state?.positionSeconds ?? 0;
  const current = formatDurationSafe(currentSeconds, "00:00:00");
  const total = episode.durationSeconds != null ? formatDurationSafe(episode.durationSeconds, null) : null;
  const volumeEmoji = formatEmoji("volume", "🔊");
  const prefix = volumeEmoji ? `${volumeEmoji} ` : "";
  if (total && total !== "-") {
    return `길이 - ${prefix}${current} / ${total}`;
  }
  return `길이 - ${prefix}${current}`;
}

function buildRequesterLine(requester) {
  if (!requester) {
    return null;
  }
  const normalized = requester.startsWith("@") ? requester : `@${requester}`;
  return `요청자 - ${normalized}`;
}

function buildVoiceChannelLine(state) {
  if (!state) {
    return null;
  }
  if (state.voiceChannelName) {
    return `음성채널 - (${state.voiceChannelName})`;
  }
  if (state.voiceChannelId) {
    return `음성채널 - (<#${state.voiceChannelId}>)`;
  }
  return null;
}

function addControlRows(container, state = {}) {
  const queueLength = state.queue?.length ?? 0;
  const hasCurrent = Boolean(state.current);
  const hasNext = queueLength > 1;
  const hasPrevious = Boolean(state.hasPrevious); 
  
  const moveEmoji = getEmojiIdentifier("position", "⏱️");
  const prevEmoji = getEmojiIdentifier("backward", "⏮️");
  const pauseEmoji = getEmojiIdentifier("pause", { id: "1431465668368404592", name: "bot_pause" });
  const toggleEmoji = state.paused ? "▶️" : pauseEmoji;
  const nextEmoji = getEmojiIdentifier("forward", "⏭️");
  const stopEmoji = getEmojiIdentifier("stop", "⏹️");
  const queueEmoji = getEmojiIdentifier("playlist", "📃");

  
  container.addActionRowComponents(row =>
    row.addComponents(
      new ButtonBuilder()
        .setCustomId("control-seek")
        .setStyle(ButtonStyle.Secondary)
        .setEmoji(moveEmoji)
        .setDisabled(!hasCurrent),
      new ButtonBuilder()
        .setCustomId("control-prev")
        .setStyle(ButtonStyle.Secondary)
        .setEmoji(prevEmoji)
        .setDisabled(!hasCurrent || !hasPrevious),
      new ButtonBuilder()
        .setCustomId(state.paused ? "control-play" : "control-pause")
        .setStyle(ButtonStyle.Primary)
        .setEmoji(toggleEmoji)
        .setDisabled(!hasCurrent),
      new ButtonBuilder()
        .setCustomId("control-skip")
        .setStyle(ButtonStyle.Secondary)
        .setEmoji(nextEmoji)
        .setDisabled(!hasNext),
      new ButtonBuilder()
        .setCustomId("control-stop")
        .setStyle(ButtonStyle.Danger)
        .setEmoji(stopEmoji)
        .setDisabled(!hasCurrent)
    )
  );

  
  container.addActionRowComponents(row =>
    row.addComponents(
      new ButtonBuilder()
        .setCustomId("control-list")
        .setStyle(ButtonStyle.Secondary)
        .setEmoji(queueEmoji),
      new ButtonBuilder()
        .setCustomId("control-speed")
        .setStyle(ButtonStyle.Secondary)
        .setEmoji("⚡")
        .setLabel(`${state.speed?.toFixed(2) ?? '1.00'}x`)
        .setDisabled(!hasCurrent)
    )
  );
}

function buildQueueContainer(episodes, { title = "재생 목록", emptyMessage = "대기 중인 에피소드가 없어요.", highlightCurrent = false, startIndex = 1 } = {}) {
  const container = new ContainerBuilder().setAccentColor(ACCENT_SECONDARY);
  container.addTextDisplayComponents(text =>
    text.setContent(`${formatEmoji("playlist", "📃")} **${title}**`)
  );
  if (!episodes.length) {
    container.addTextDisplayComponents(text => text.setContent(emptyMessage));
    return container;
  }
  const lines = episodes.slice(0, 10).map((episode, index) => {
    const label = highlightCurrent && index === 0
      ? `${formatEmoji("info", "🎧")} 지금 재생 중`
      : `${startIndex + index}.`;
    const duration = episode.durationSeconds ? formatDuration(episode.durationSeconds) : "길이 정보 없음";
    const extra = episode.podcastTitle ? ` · ${episode.podcastTitle}` : "";
    return `**${label} ${episode.title}**\n${duration}${extra}`;
  });
  container.addTextDisplayComponents(text => text.setContent(lines.join("\n\n")));
  return container;
}

function buildPodcastListContainer(podcasts) {
  const container = new ContainerBuilder().setAccentColor(ACCENT_SECONDARY);
  container.addTextDisplayComponents(text => text.setContent("🎙️ **팟캐스트**"));
  if (!podcasts.length) {
    container.addTextDisplayComponents(text => text.setContent("검색 결과가 없어요."));
    return container;
  }
  const lines = podcasts.slice(0, 5).map(podcast => {
    const summary = sanitizeText(podcast.summary ?? podcast.description ?? "", 180) ?? "설명이 제공되지 않았어요.";
    return `**${podcast.title}**\n${summary}`;
  });
  container.addTextDisplayComponents(text => text.setContent(lines.join("\n\n")));
  return container;
}

function buildEpisodeListContainer(episodes, { title = "에피소드" } = {}) {
  const container = new ContainerBuilder().setAccentColor(ACCENT_SECONDARY);
  container.addTextDisplayComponents(text => text.setContent(`🎧 **${title}**`));
  if (!episodes.length) {
    container.addTextDisplayComponents(text => text.setContent("검색 결과가 없어요."));
    return container;
  }
  const lines = episodes.slice(0, 5).map(episode => {
    const published = episode.publishedAt ? format(new Date(episode.publishedAt), "yyyy.MM.dd") : null;
    const summary = sanitizeText(episode.summary ?? episode.description ?? "", 180);
    const header = `**${episode.title}**`;
    const bodyParts = [];
    if (summary) {
      bodyParts.push(summary);
    }
    if (published) {
      bodyParts.push(published);
    }
    return [header, ...bodyParts].join("\n");
  });
  container.addTextDisplayComponents(text => text.setContent(lines.join("\n\n")));
  return container;
}

function createEpisodeSelectContainer(customId, episodes, placeholder = "재생할 에피소드를 선택하세요") {
  if (!episodes.length) {
    return null;
  }
  const container = new ContainerBuilder().setAccentColor(ACCENT_PRIMARY);
  container.addTextDisplayComponents(text =>
    text.setContent(`${formatEmoji("add", "➕")} 재생할 에피소드를 선택하세요`)
  );
  container.addActionRowComponents(row =>
    row.addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(customId)
        .setPlaceholder(placeholder)
        .addOptions(
          episodes.slice(0, 25).map(episode => ({
            label: episode.title.substring(0, 99),
            description: sanitizeText(episode.summary ?? episode.description ?? "", 90) ?? "요약이 없어요.",
            value: episode.id
          }))
        )
    )
  );
  return container;
}

export function buildNowPlayingMessage(state, { requester, status, showQueue = true } = {}) {
  const components = [];
  const container = new ContainerBuilder().setAccentColor(ACCENT_PRIMARY);

  if (status) {
    container.addTextDisplayComponents(text => text.setContent(`**${status}**`));
  }

  if (!state?.current) {
    container.addTextDisplayComponents(text =>
      text.setContent(`${formatEmoji("info", "ℹ️")} 재생 중인 에피소드가 없어요.`)
    );
    container.addTextDisplayComponents(text => text.setContent("`/play` 명령어로 팟캐스트를 재생해보세요!"));
    addControlRows(container, state);
    components.push(container);
    return wrapDisplay(components);
  }

  const episode = resolveEpisodeSource(state.current);
  container.addSectionComponents(section => {
    section.addTextDisplayComponents(text => text.setContent("**지금 재생 중**"));
    section.setThumbnailAccessory(
      new ThumbnailBuilder()
        .setURL(NOW_PLAYING_ICON_URL)
        .setDescription("지금 재생 중")
    );
    return section;
  });

  const podcastName = episode.podcastTitle ?? "알 수 없는 팟캐스트";
  container.addTextDisplayComponents(text => text.setContent(podcastName));
  container.addTextDisplayComponents(text => text.setContent(`“${episode.title}”`));

  const playbackLine = buildPlaybackLengthLine(episode, state);
  if (playbackLine) {
    container.addTextDisplayComponents(text => text.setContent(playbackLine));
  }

  const requesterLine = buildRequesterLine(requester);
  if (requesterLine) {
    container.addTextDisplayComponents(text => text.setContent(requesterLine));
  }

  const voiceChannelLine = buildVoiceChannelLine(state);
  if (voiceChannelLine) {
    container.addTextDisplayComponents(text => text.setContent(voiceChannelLine));
  }

  const summary = buildEpisodeSummary(episode);
  if (summary || episode.imageUrl) {
    container.addSectionComponents(section => {
      if (summary) {
        section.addTextDisplayComponents(text => text.setContent(summary));
      }
      if (episode.imageUrl) {
        section.setThumbnailAccessory(
          new ThumbnailBuilder()
            .setURL(episode.imageUrl)
            .setDescription(`${episode.podcastTitle ?? "팟캐스트"} 표지`)
        );
      }
      return section;
    });
  }

  addControlRows(container, state);
  components.push(container);

  if (showQueue) {
    const upcoming = (state.queue ?? [])
      .map(resolveEpisodeSource)
      .filter(Boolean)
      .slice(1);
    if (upcoming.length) {
      components.push(buildQueueContainer(upcoming, { title: "다음 재생", emptyMessage: "대기 중인 에피소드가 없어요.", highlightCurrent: false, startIndex: 1 }));
    }
  }

  return wrapDisplay(components);
}

export function buildQueueMessage(state, { includeCurrent = true } = {}) {
  const components = [];
  const queue = state?.queue ?? [];
  const current = state?.current;

  
  if (includeCurrent && current) {
    const episode = resolveEpisodeSource(current);
    const container = new ContainerBuilder().setAccentColor(ACCENT_PRIMARY);

    container.addSectionComponents(section => {
      section.addTextDisplayComponents(text => text.setContent("**지금 재생 중**"));
      section.setThumbnailAccessory(
        new ThumbnailBuilder()
          .setURL(NOW_PLAYING_ICON_URL)
          .setDescription("지금 재생 중")
      );
      return section;
    });

    const podcastName = episode.podcastTitle || "알 수 없음";
    container.addTextDisplayComponents(text => text.setContent(podcastName));
    container.addTextDisplayComponents(text => text.setContent(`“${episode.title}”`));

    const playbackLine = buildPlaybackLengthLine(episode, state);
    if (playbackLine) {
      container.addTextDisplayComponents(text => text.setContent(playbackLine));
    }

    const voiceChannelLine = buildVoiceChannelLine(state);
    if (voiceChannelLine) {
      container.addTextDisplayComponents(text => text.setContent(voiceChannelLine));
    }

    container.addTextDisplayComponents(text =>
      text.setContent(`**#${episode.id}**`)
    );

    const summary = buildEpisodeSummary(episode);
    if (summary || episode.imageUrl) {
      container.addSectionComponents(section => {
        if (summary) {
          section.addTextDisplayComponents(text => text.setContent(summary));
        }
        if (episode.imageUrl) {
          section.setThumbnailAccessory(
            new ThumbnailBuilder()
              .setURL(episode.imageUrl)
              .setDescription(`${episode.title} 표지`)
          );
        }
        return section;
      });
    }

    components.push(container);
  }
  
  
  const nextQueue = queue.slice(includeCurrent ? 1 : 0); 

  if (nextQueue.length > 0) {
    const container = new ContainerBuilder().setAccentColor(ACCENT_SECONDARY);

    container.addTextDisplayComponents(text =>
      text.setContent(`${formatEmoji("playlist", "📃")} **다음 재생 목록**`)
    );

    
    nextQueue.slice(0, 10).forEach((item, index) => {
      const episode = resolveEpisodeSource(item);
      if (!episode) {
        return;
      }
      const duration = episode.durationSeconds ? formatDuration(episode.durationSeconds) : "알 수 없음";
      const podcastName = episode.podcastTitle || "알 수 없음";
      const absoluteIndex = queue.indexOf(item);
      const safeIndex = absoluteIndex >= 0 ? absoluteIndex : index + 1;
      const removeKey = item?.externalId ?? item?.id ?? episode.id;
      const customId = removeKey
        ? `queue:remove:${safeIndex}:${removeKey}`
        : `queue:remove:${safeIndex}`;

      container.addSectionComponents(section => {
        section.addTextDisplayComponents(
          text => text.setContent(`**${index + 1}** ${episode.title} • ${podcastName} • ${duration}`)
        );

        section.setButtonAccessory(
          new ButtonBuilder()
            .setCustomId(customId)
            .setLabel("X")
            .setStyle(ButtonStyle.Secondary)
        );
        return section;
      });
    });

    components.push(container);
  } else if (!current) {
    const container = new ContainerBuilder().setAccentColor(ACCENT_SECONDARY);
    container.addTextDisplayComponents(text =>
      text.setContent("재생 목록이 비어있어요.")
    );
    components.push(container);
  }

  const sanitizedComponents = components.filter(Boolean);
  if (!sanitizedComponents.length) {
    const fallback = new ContainerBuilder().setAccentColor(ACCENT_SECONDARY);
    fallback.addTextDisplayComponents(text =>
      text.setContent("재생 목록이 비어있어요.")
    );
    return wrapDisplay([fallback]);
  }

  return wrapDisplay(sanitizedComponents);
}

export function buildSearchResultsMessage({ keyword, podcasts = [], episodes = [], page = 1, viewMode = "episodes" }) {
  const ITEMS_PER_PAGE = 3;
  const components = [];
  const container = new ContainerBuilder().setAccentColor(ACCENT_PRIMARY);
  const encodedKeyword = encodeURIComponent(keyword);

  container.addTextDisplayComponents(text =>
    text.setContent(`🔍 **“${keyword}”의 검색 결과**`)
  );

  container.addSeparatorComponents(separator =>
    separator.setSpacing(SeparatorSpacingSize.Small).setDivider(true)
  );

  container.addActionRowComponents(row =>
    row.addComponents(
      new ButtonBuilder()
        .setStyle(viewMode === "episodes" ? ButtonStyle.Primary : ButtonStyle.Secondary)
        .setLabel("에피소드")
        .setCustomId(`search:tab:episodes:${encodedKeyword}:${page}`),
      new ButtonBuilder()
        .setStyle(viewMode === "podcasts" ? ButtonStyle.Primary : ButtonStyle.Secondary)
        .setLabel("팟캐스트")
        .setCustomId(`search:tab:podcasts:${encodedKeyword}:${page}`)
    )
  );

  container.addSeparatorComponents(separator =>
    separator.setSpacing(SeparatorSpacingSize.Small).setDivider(true)
  );

  if (viewMode === "episodes") {
    const totalPages = Math.max(1, Math.ceil(episodes.length / ITEMS_PER_PAGE));
    const currentPage = Math.min(Math.max(page, 1), totalPages);
    const startIdx = (currentPage - 1) * ITEMS_PER_PAGE;
    const pageEpisodes = episodes.slice(startIdx, startIdx + ITEMS_PER_PAGE);

    if (!pageEpisodes.length) {
      container.addTextDisplayComponents(text =>
        text.setContent("에피소드가 없어요.")
      );
    } else {
      for (const [index, episode] of pageEpisodes.entries()) {
        const globalIndex = startIdx + index + 1;
        const duration = episode.durationSeconds ? formatDuration(episode.durationSeconds) : "00:00:00";
        container.addTextDisplayComponents(text =>
          text.setContent(`**${globalIndex}. ${episode.title}** **#${episode.id.slice(-6)}**\n${episode.podcastTitle} → ${duration}`)
        );

        container.addActionRowComponents(row =>
          row.addComponents(
            new ButtonBuilder()
              .setStyle(ButtonStyle.Secondary)
              .setEmoji(getEmojiIdentifier("info", "ℹ️"))
              .setCustomId(`explore:info:${episode.id}`),
            new ButtonBuilder()
              .setStyle(ButtonStyle.Secondary)
              .setEmoji(getEmojiIdentifier("add", "➕"))
              .setCustomId(`explore:add:${episode.id}`)
          )
        );
      }
    }

    if (totalPages > 1) {
      container.addSeparatorComponents(separator =>
        separator.setSpacing(SeparatorSpacingSize.Small).setDivider(true)
      );

      container.addTextDisplayComponents(text =>
        text.setContent(`**${currentPage}/${totalPages}**`)
      );

      container.addActionRowComponents(row =>
        row.addComponents(
          new ButtonBuilder()
            .setStyle(ButtonStyle.Secondary)
            .setLabel("이전")
            .setCustomId(`search:page:episodes:${encodedKeyword}:${Math.max(1, currentPage - 1)}`)
            .setDisabled(currentPage <= 1),
          new ButtonBuilder()
            .setStyle(ButtonStyle.Secondary)
            .setLabel("다음")
            .setCustomId(`search:page:episodes:${encodedKeyword}:${Math.min(totalPages, currentPage + 1)}`)
            .setDisabled(currentPage >= totalPages)
        )
      );
    }
  } else {
    const totalPages = Math.max(1, Math.ceil(podcasts.length / ITEMS_PER_PAGE));
    const currentPage = Math.min(Math.max(page, 1), totalPages);
    const startIdx = (currentPage - 1) * ITEMS_PER_PAGE;
    const pagePodcasts = podcasts.slice(startIdx, startIdx + ITEMS_PER_PAGE);

    if (!pagePodcasts.length) {
      container.addTextDisplayComponents(text =>
        text.setContent("팟캐스트가 없어요.")
      );
    } else {
      for (const [index, podcast] of pagePodcasts.entries()) {
        const globalIndex = startIdx + index + 1;
        const episodeCount = podcast.episodes?.length || 0;
        container.addSectionComponents(section => {
          section.addTextDisplayComponents(text =>
            text.setContent(`**${globalIndex}. ${podcast.title}** **#${podcast.id.slice(-3)}**\n에피소드 ${episodeCount}개`)
          );
          if (podcast.imageUrl) {
            section.setThumbnailAccessory(
              new ThumbnailBuilder()
                .setURL(podcast.imageUrl)
                .setDescription(`${podcast.title} 표지`)
            );
          }
          return section;
        });
      }
    }

    if (totalPages > 1) {
      container.addSeparatorComponents(separator =>
        separator.setSpacing(SeparatorSpacingSize.Small).setDivider(true)
      );

      container.addTextDisplayComponents(text =>
        text.setContent(`**${currentPage}/${totalPages}**`)
      );

      container.addActionRowComponents(row =>
        row.addComponents(
          new ButtonBuilder()
            .setStyle(ButtonStyle.Secondary)
            .setLabel("이전")
            .setCustomId(`search:page:podcasts:${encodedKeyword}:${Math.max(1, currentPage - 1)}`)
            .setDisabled(currentPage <= 1),
          new ButtonBuilder()
            .setStyle(ButtonStyle.Secondary)
            .setLabel("다음")
            .setCustomId(`search:page:podcasts:${encodedKeyword}:${Math.min(totalPages, currentPage + 1)}`)
            .setDisabled(currentPage >= totalPages)
        )
      );
    }
  }

  components.push(container);

  const selectContainer = createEpisodeSelectContainer("search:episode", episodes);
  if (selectContainer) {
    components.push(selectContainer);
  }

  return wrapDisplay(components);
}

export function buildExplorePromptMessage(genres) {
  const container = new ContainerBuilder().setAccentColor(ACCENT_PRIMARY);
  container.addTextDisplayComponents(text =>
    text.setContent("**탐색**")
  );
  container.addSeparatorComponents(separator =>
    separator.setSpacing(SeparatorSpacingSize.Small).setDivider(true)
  );
  
  
  const genreButtons = genres.map(genre => 
    new ButtonBuilder()
      .setStyle(ButtonStyle.Secondary)
      .setLabel(genre)
      .setCustomId(`explore:genre:${genre}`)
  );
  
  
  for (let i = 0; i < genreButtons.length; i += 3) {
    const rowButtons = genreButtons.slice(i, i + 3);
    container.addActionRowComponents(row => row.addComponents(...rowButtons));
  }
  
  return wrapDisplay([container]);
}

export function buildGenreResultMessage({ genre, podcasts = [], episodes = [], page = 1, viewMode = 'episodes' }) {
  const ITEMS_PER_PAGE = 3;
  const components = [];
  
  const container = new ContainerBuilder().setAccentColor(ACCENT_PRIMARY);
  
  
  container.addActionRowComponents(row =>
    row.addComponents(
      new ButtonBuilder()
        .setStyle(viewMode === 'episodes' ? ButtonStyle.Primary : ButtonStyle.Secondary)
        .setLabel("에피소드")
        .setCustomId(`explore:tab:episodes:${genre}:${page}`),
      new ButtonBuilder()
        .setStyle(viewMode === 'podcasts' ? ButtonStyle.Primary : ButtonStyle.Secondary)
        .setLabel("팟캐스트")
        .setCustomId(`explore:tab:podcasts:${genre}:${page}`)
    )
  );
  
  container.addSeparatorComponents(separator =>
    separator.setSpacing(SeparatorSpacingSize.Small).setDivider(true)
  );
  
  if (viewMode === 'episodes') {
    const startIdx = (page - 1) * ITEMS_PER_PAGE;
    const endIdx = startIdx + ITEMS_PER_PAGE;
    const pageEpisodes = episodes.slice(startIdx, endIdx);
    const totalPages = Math.ceil(episodes.length / ITEMS_PER_PAGE);
    
    if (pageEpisodes.length === 0) {
      container.addTextDisplayComponents(text => 
        text.setContent("에피소드가 없어요.")
      );
    } else {
      for (const [index, episode] of pageEpisodes.entries()) {
        const globalIndex = startIdx + index + 1;
        const duration = episode.durationSeconds ? formatDuration(episode.durationSeconds) : "00:00:00";
        
        container.addTextDisplayComponents(text =>
          text.setContent(`**${globalIndex}. ${episode.title}** **#${episode.id.slice(-6)}**\n${episode.podcastTitle} → ${duration}`)
        );
        
        container.addActionRowComponents(row =>
          row.addComponents(
            new ButtonBuilder()
              .setStyle(ButtonStyle.Secondary)
              .setEmoji(getEmojiIdentifier("info", "ℹ️"))
              .setCustomId(`explore:info:genre:${genre}:${viewMode}:${page}:${episode.id}`),
            new ButtonBuilder()
              .setStyle(ButtonStyle.Secondary)
              .setEmoji(getEmojiIdentifier("add", "➕"))
              .setCustomId(`explore:add:${episode.id}`)
          )
        );
      }
    }
    
    
    if (totalPages > 1) {
      container.addSeparatorComponents(separator =>
        separator.setSpacing(SeparatorSpacingSize.Small).setDivider(true)
      );
      
      container.addTextDisplayComponents(text =>
        text.setContent(`**${page}/${totalPages}**`)
      );
      
      container.addActionRowComponents(row =>
        row.addComponents(
          new ButtonBuilder()
            .setStyle(ButtonStyle.Secondary)
            .setLabel("이전")
            .setCustomId(`explore:page:${viewMode}:${genre}:${Math.max(1, page - 1)}`)
            .setDisabled(page <= 1),
          new ButtonBuilder()
            .setStyle(ButtonStyle.Secondary)
            .setLabel("다음")
            .setCustomId(`explore:page:${viewMode}:${genre}:${Math.min(totalPages, page + 1)}`)
            .setDisabled(page >= totalPages)
        )
      );
    }
  } else {
    
    const startIdx = (page - 1) * ITEMS_PER_PAGE;
    const endIdx = startIdx + ITEMS_PER_PAGE;
    const pagePodcasts = podcasts.slice(startIdx, endIdx);
    const totalPages = Math.ceil(podcasts.length / ITEMS_PER_PAGE);
    
    if (pagePodcasts.length === 0) {
      container.addTextDisplayComponents(text => 
        text.setContent("팟캐스트가 없어요.")
      );
    } else {
      for (const [index, podcast] of pagePodcasts.entries()) {
        const globalIndex = startIdx + index + 1;
        const episodeCount = podcast.episodes?.length || 0;
        
        container.addSectionComponents(section => {
          section.addTextDisplayComponents(text =>
            text.setContent(`**${globalIndex}. ${podcast.title}** **#${podcast.id.slice(-3)}**\n에피소드 ${episodeCount}개`)
          );
          if (podcast.imageUrl) {
            section.setThumbnailAccessory(
              new ThumbnailBuilder()
                .setURL(podcast.imageUrl)
                .setDescription(`${podcast.title} 표지`)
            );
          }
          return section;
        });
        
        container.addActionRowComponents(row =>
          row.addComponents(
            new ButtonBuilder()
              .setStyle(ButtonStyle.Secondary)
              .setLabel("자세히")
              .setCustomId(`explore:podcast:${podcast.id}:${genre}:${page}`)
          )
        );
      }
    }
    
    
    if (totalPages > 1) {
      container.addSeparatorComponents(separator =>
        separator.setSpacing(SeparatorSpacingSize.Small).setDivider(true)
      );
      
      container.addTextDisplayComponents(text =>
        text.setContent(`**${page}/${totalPages}**`)
      );
      
      container.addActionRowComponents(row =>
        row.addComponents(
          new ButtonBuilder()
            .setStyle(ButtonStyle.Secondary)
            .setLabel("이전")
            .setCustomId(`explore:page:${viewMode}:${genre}:${Math.max(1, page - 1)}`)
            .setDisabled(page <= 1),
          new ButtonBuilder()
            .setStyle(ButtonStyle.Secondary)
            .setLabel("다음")
            .setCustomId(`explore:page:${viewMode}:${genre}:${Math.min(totalPages, page + 1)}`)
            .setDisabled(page >= totalPages)
        )
      );
    }
  }
  
  components.push(container);
  return wrapDisplay(components);
}

export function buildHistoryMessage(entries) {
  const container = new ContainerBuilder().setAccentColor(ACCENT_PRIMARY);
  container.addTextDisplayComponents(text => text.setContent("🕒 **최근 재생 기록**"));
  if (!entries.length) {
    container.addTextDisplayComponents(text => text.setContent("재생 기록이 아직 없어요."));
    return wrapDisplay([container]);
  }
  const lines = entries.map(entry => {
    const playedAt = entry.playedAt
      ? new Date(entry.playedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })
      : "시간 정보 없음";
    return `**${entry.episode.title}**\n${playedAt}`;
  });
  container.addTextDisplayComponents(text => text.setContent(lines.join("\n\n")));
  return wrapDisplay([container]);
}

export function buildHelpMessage() {
  const commands = [
    { command: "/재생", description: "팟캐스트 또는 에피소드 이름으로 재생" },
    { command: "/검색", description: "키워드로 검색 후 선택" },
    { command: "/구간이동", description: "원하는 위치로 이동" },
    { command: "/속도", description: "0.25배부터 2배속까지 조절" },
    { command: "/재생기록", description: "최근 재생 목록 확인" },
    { command: "/재생목록초기화", description: "대기열 초기화" },
    { command: "/재생목록건너뛰기", description: "재생 목록 건너뛰기" }
  ];
  const container = new ContainerBuilder().setAccentColor(ACCENT_PRIMARY);
  container.addTextDisplayComponents(text => text.setContent("📖 **팟캐스트 봇 안내**"));
  container.addTextDisplayComponents(text => text.setContent("한국어 명령어로 이용할 수 있어요."));
  const list = commands.map(item => `• **${item.command}** — ${item.description}`).join("\n");
  container.addTextDisplayComponents(text => text.setContent(list));
  return wrapDisplay([container]);
}

export function buildEpisodeInfoMessage(episode, context) {
  const container = new ContainerBuilder().setAccentColor(ACCENT_PRIMARY);
  const closeSource = context?.source;

  const closeId = (() => {
    if (!closeSource) {
      return "explore:close";
    }
    if (closeSource.type === "genre") {
      return `explore:close:genre:${closeSource.genre}:${closeSource.viewMode}:${closeSource.page}`;
    }
    if (closeSource.type === "podcast") {
      const genreKey = closeSource.genre ?? "none";
      return `explore:close:podcast:${closeSource.podcastId}:${closeSource.page}:${genreKey}:${closeSource.sourcePage}`;
    }
    return "explore:close";
  })();
  
  container.addActionRowComponents(row =>
    row.addComponents(
      new ButtonBuilder()
        .setStyle(ButtonStyle.Secondary)
        .setLabel("X")
        .setCustomId(closeId)
    )
  );
  
  container.addSectionComponents(section => {
    const metaParts = [];
    if (episode.podcastTitle) {
      metaParts.push(episode.podcastTitle);
    }
    if (episode.durationSeconds) {
      metaParts.push(`길이 - ${formatDuration(episode.durationSeconds)}`);
    }
    
    const summary = sanitizeText(episode.summary ?? episode.description ?? "설명이 없어요.", 400);
    
    section.addTextDisplayComponents(
      text => text.setContent(`**${episode.title}**\n\n${metaParts.join("\n")}\n\n${summary}`)
    );
    
    if (episode.imageUrl) {
      section.setThumbnailAccessory(
        new ThumbnailBuilder()
          .setURL(episode.imageUrl)
          .setDescription(`${episode.podcastTitle} 표지`)
      );
    }
    return section;
  });
  
  container.addTextDisplayComponents(text =>
    text.setContent(`#${episode.id}`)
  );
  
  container.addActionRowComponents(row =>
    row.addComponents(
      new ButtonBuilder()
        .setStyle(ButtonStyle.Secondary)
        .setEmoji(getEmojiIdentifier("add", "➕"))
        .setCustomId(`explore:add:${episode.id}`)
    )
  );
  
  return wrapDisplay([container]);
}

export function buildPodcastEpisodesMessage(podcast, { page = 1, genre = null, sourcePage = 1 } = {}) {
  const ITEMS_PER_PAGE = 3;
  const startIdx = (page - 1) * ITEMS_PER_PAGE;
  const endIdx = startIdx + ITEMS_PER_PAGE;
  const episodes = podcast.episodes || [];
  const pageEpisodes = episodes.slice(startIdx, endIdx);
  const totalPages = Math.ceil(episodes.length / ITEMS_PER_PAGE);
  const genreKey = genre ?? "none";
  
  const container = new ContainerBuilder().setAccentColor(ACCENT_PRIMARY);
  
  container.addActionRowComponents(row =>
    row.addComponents(
      new ButtonBuilder()
        .setStyle(ButtonStyle.Secondary)
        .setLabel("< 뒤로")
        .setCustomId(`explore:back:podcasts:${genreKey}:${sourcePage}`)
    )
  );
  
  container.addSectionComponents(section => {
    section.addTextDisplayComponents(text =>
      text.setContent(`**${podcast.title}**\n에피소드 ${episodes.length}개`)
    );
    if (podcast.imageUrl) {
      section.setThumbnailAccessory(
        new ThumbnailBuilder()
          .setURL(podcast.imageUrl)
          .setDescription(`${podcast.title} 표지`)
      );
    }
    return section;
  });
  
  container.addSeparatorComponents(separator =>
    separator.setSpacing(SeparatorSpacingSize.Small).setDivider(true)
  );
  
  if (pageEpisodes.length === 0) {
    container.addTextDisplayComponents(text => 
      text.setContent("에피소드가 없어요.")
    );
  } else {
    for (const [index, episode] of pageEpisodes.entries()) {
      const globalIndex = startIdx + index + 1;
      const duration = episode.durationSeconds ? formatDuration(episode.durationSeconds) : "00:00:00";
      
      container.addTextDisplayComponents(text =>
        text.setContent(`**${globalIndex}. ${episode.title}** **#${episode.id.slice(-6)}**\n${podcast.title} → ${duration}`)
      );
      
      container.addActionRowComponents(row =>
        row.addComponents(
          new ButtonBuilder()
            .setStyle(ButtonStyle.Secondary)
            .setEmoji(getEmojiIdentifier("info", "ℹ️"))
            .setCustomId(`explore:info:podcast:${podcast.id}:${page}:${genreKey}:${sourcePage}:${episode.id}`),
          new ButtonBuilder()
            .setStyle(ButtonStyle.Secondary)
            .setEmoji(getEmojiIdentifier("add", "➕"))
            .setCustomId(`explore:add:${episode.id}`)
        )
      );
    }
  }
  
  
  if (totalPages > 1) {
    container.addSeparatorComponents(separator =>
      separator.setSpacing(SeparatorSpacingSize.Small).setDivider(true)
    );
    
    container.addTextDisplayComponents(text =>
      text.setContent(`**${page}/${totalPages}**`)
    );
    
    container.addActionRowComponents(row =>
      row.addComponents(
        new ButtonBuilder()
          .setStyle(ButtonStyle.Secondary)
          .setLabel("이전")
          .setCustomId(`explore:podcast-page:${podcast.id}:${Math.max(1, page - 1)}:${genreKey}:${sourcePage}`)
          .setDisabled(page <= 1),
        new ButtonBuilder()
          .setStyle(ButtonStyle.Secondary)
          .setLabel("다음")
          .setCustomId(`explore:podcast-page:${podcast.id}:${Math.min(totalPages, page + 1)}:${genreKey}:${sourcePage}`)
          .setDisabled(page >= totalPages)
      )
    );
  }
  
  return wrapDisplay([container]);
}
