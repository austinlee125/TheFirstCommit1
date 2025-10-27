import {
  AudioPlayerStatus,
  createAudioPlayer,
  createAudioResource,
  entersState,
  getVoiceConnection,
  joinVoiceChannel,
  VoiceConnectionStatus,
  NoSubscriberBehavior,
  StreamType
} from "@discordjs/voice";
import { Collection } from "discord.js";
import prism from "prism-media";
import prisma from "./prisma.js";

async function ensureEpisode(episode) {
  const record = await prisma.episode.upsert({
    where: { externalId: episode.id },
    update: {
      title: episode.title,
      description: episode.summary ?? episode.description ?? null,
      audioUrl: episode.audioUrl,
      durationSeconds: episode.durationSeconds ?? null,
      podcastTitle: episode.podcastTitle ?? null,
      podcastId: episode.podcastId ?? null,
      imageUrl: episode.imageUrl ?? null
    },
    create: {
      externalId: episode.id,
      title: episode.title,
      description: episode.summary ?? episode.description ?? null,
      audioUrl: episode.audioUrl,
      durationSeconds: episode.durationSeconds ?? null,
      podcastTitle: episode.podcastTitle ?? null,
      podcastId: episode.podcastId ?? null,
      imageUrl: episode.imageUrl ?? null
    }
  });
  return record;
}

async function ensureGuild(guildId) {
  return prisma.guild.upsert({
    where: { guildId },
    update: {},
    create: { guildId }
  });
}

async function storeHistory(guildId, episodeRecord) {
  const guildRecord = await ensureGuild(guildId);
  await prisma.playbackHistory.create({
    data: {
      guildId: guildRecord.id,
      episodeId: episodeRecord.id
    }
  });
}

async function savePlaylist(guildId, queue) {
  const guildRecord = await ensureGuild(guildId);
  await prisma.playlistItem.deleteMany({ where: { guildId: guildRecord.id } });
  if (!queue.length) return;
  await prisma.playlistItem.createMany({
    data: queue.map((episode, index) => ({
      guildId: guildRecord.id,
      episodeId: episode.id,
      position: index
    }))
  });
}

async function restorePlaylist(guildId) {
  const guildRecord = await prisma.guild.findUnique({
    where: { guildId },
    include: {
      playlist: {
        orderBy: { position: "asc" },
        include: { episode: true }
      }
    }
  });
  if (!guildRecord) {
    return { queue: [], speed: 1 };
  }
  return {
    queue: guildRecord.playlist.map(item => item.episode),
    speed: guildRecord.playbackSpeed
  };
}

async function updateSpeed(guildId, speed) {
  await prisma.guild.upsert({
    where: { guildId },
    update: { playbackSpeed: speed },
    create: { guildId, playbackSpeed: speed }
  });
}

async function buildAudioResource(url, speed, seekSeconds = 0) {
  const args = [
    "-reconnect",
    "1",
    "-reconnect_streamed",
    "1",
    "-reconnect_delay_max",
    "5",
  ];
  if (seekSeconds > 0) {
    args.push("-ss", String(seekSeconds));
  }
  args.push(
    "-i",
    url,
    "-analyzeduration",
    "0",
    "-loglevel",
    "0"
  );
  if (speed && speed !== 1) {
    const clamped = Math.min(2, Math.max(0.5, speed));
    args.push("-filter:a", `atempo=${clamped}`);
  }
  args.push("-f", "s16le", "-ar", "48000", "-ac", "2");
  const ffmpeg = new prism.FFmpeg({ args });
  const opus = new prism.opus.Encoder({ rate: 48000, channels: 2, frameSize: 960 });
  const stream = ffmpeg.pipe(opus);
  return createAudioResource(stream, { inputType: StreamType.Opus });
}

class GuildPlayback {
  constructor({ guildId, speed }) {
    this.guildId = guildId;
    this.player = createAudioPlayer({
      behaviors: {
        noSubscriber: NoSubscriberBehavior.Pause
      }
    });
    this.speed = speed ?? 1;
    this.queue = [];
    this.current = null;
    this.connection = null;
    this.startedAt = null;
    this.pausedAt = null;
    this.nextAction = null;
    this.voiceChannelId = null;
    this.voiceChannelName = null;

    this.player.on(AudioPlayerStatus.Idle, () => {
      this.current = null;
      this.startedAt = null;
      this.pausedAt = null;
      const action = this.nextAction ?? "advance";
      this.nextAction = null;
      if ((action === "advance" || action === "skip") && this.queue.length > 0) {
        this.queue.shift();
        savePlaylist(this.guildId, this.queue).catch(console.error);
      }
      this.playNext().catch(console.error);
    });

    this.player.on("error", error => {
      console.error("오디오 플레이어 오류", error);
      this.playNext().catch(console.error);
    });
  }

  async reconnectIfNeeded(channel) {
    if (this.connection && this.connection.joinConfig.channelId === channel.id) {
      return this.connection;
    }
    const connection = joinVoiceChannel({
      channelId: channel.id,
      guildId: channel.guild.id,
      adapterCreator: channel.guild.voiceAdapterCreator
    });
    this.connection = connection;
    connection.subscribe(this.player);
    await entersState(connection, VoiceConnectionStatus.Ready, 20_000);
    return connection;
  }

  async setQueue(queue) {
    this.queue = queue;
    await savePlaylist(this.guildId, queue);
  }

  async enqueue(episodeRecord) {
    this.queue.push(episodeRecord);
    await savePlaylist(this.guildId, this.queue);
  }

  async playEpisode(episodeRecord, voiceChannel) {
    if (!voiceChannel) {
      throw new Error("VOICE_CHANNEL_REQUIRED");
    }
    await this.reconnectIfNeeded(voiceChannel);
    this.voiceChannelId = voiceChannel.id;
    this.voiceChannelName = voiceChannel.name;
    await this.enqueue(episodeRecord);
    if (this.current) {
      return { queued: true };
    }
    await this.playNext();
    return { queued: false };
  }

  async playNext() {
    const next = this.queue[0];
    if (!next) {
      return;
    }
  const resource = await buildAudioResource(next.audioUrl, this.speed, 0);
    this.current = next;
    this.startedAt = Date.now();
    this.player.play(resource);
    await storeHistory(this.guildId, next);
  }

  async skip() {
    this.nextAction = "skip";
    this.player.stop(true);
  }

  async stop() {
    this.queue = [];
    await savePlaylist(this.guildId, this.queue);
    this.nextAction = "stop";
    this.player.stop(true);
    this.current = null;
    this.startedAt = null;
  }

  async pause() {
    if (!this.current) {
      throw new Error("NOTHING_PLAYING");
    }
    this.pausedAt = Date.now();
    this.player.pause(true);
  }

  async resume() {
    if (!this.current) {
      throw new Error("NOTHING_PLAYING");
    }
    this.player.unpause();
    if (this.pausedAt) {
      const pausedDuration = Date.now() - this.pausedAt;
      this.startedAt += pausedDuration;
      this.pausedAt = null;
    }
  }

  async seek(seconds) {
    if (!this.current) {
      throw new Error("NOTHING_PLAYING");
    }
    const safeSeconds = Math.max(0, seconds);
    const resource = await buildAudioResource(this.current.audioUrl, this.speed, safeSeconds);
    this.player.play(resource);
    this.startedAt = Date.now() - safeSeconds * 1000;
    this.pausedAt = null;
  }

  getPositionSeconds() {
    if (!this.current || !this.startedAt) {
      return null;
    }
    const base = (Date.now() - this.startedAt) / 1000;
    return Math.max(0, base);
  }

  async setSpeed(speed) {
    this.speed = speed;
    await updateSpeed(this.guildId, speed);
    if (this.current) {
      await this.seek(this.getPositionSeconds() ?? 0);
    }
  }

  async clearPlaylist() {
    this.queue = this.current ? [this.current] : [];
    if (this.current) {
      await savePlaylist(this.guildId, [this.current]);
    } else {
      await savePlaylist(this.guildId, []);
    }
  }

  async skipToIndex(index) {
    if (index <= 0 || index >= this.queue.length) {
      throw new Error("INVALID_INDEX");
    }
    this.queue = this.queue.slice(index);
    await savePlaylist(this.guildId, this.queue);
    this.nextAction = "restart";
    this.player.stop(true);
  }

  async disconnect() {
    this.queue = [];
    await savePlaylist(this.guildId, []);
    this.player.stop(true);
    if (this.connection) {
      this.connection.destroy();
      this.connection = null;
    }
    this.voiceChannelId = null;
    this.voiceChannelName = null;
  }

  async getState() {
    
    let hasPrevious = false;
    try {
      const guildRecord = await prisma.guild.findUnique({
        where: { guildId: this.guildId },
        include: {
          history: {
            orderBy: { playedAt: "desc" },
            skip: 1,
            take: 1
          }
        }
      });
      hasPrevious = Boolean(guildRecord?.history?.length);
    } catch (error) {
  console.error("이전 재생 이력 확인 중 오류:", error);
    }
    
    return {
      current: this.current,
      queue: this.queue,
      speed: this.speed,
      positionSeconds: this.getPositionSeconds(),
      paused: Boolean(this.pausedAt),
      hasPrevious,
      voiceChannelId: this.voiceChannelId,
      voiceChannelName: this.voiceChannelName
    };
  }
}

class QueueManager {
  constructor() {
    this.playbacks = new Collection();
  }

  async initGuild(guildId) {
    if (this.playbacks.has(guildId)) {
      return this.playbacks.get(guildId);
    }
    const { queue, speed } = await restorePlaylist(guildId);
    const playback = new GuildPlayback({ guildId, speed });
    if (queue.length) {
      playback.queue = queue;
    }
    this.playbacks.set(guildId, playback);
    return playback;
  }

  async play({ guildId, episode, voiceChannel }) {
    const playback = await this.initGuild(guildId);
    const episodeRecord = await ensureEpisode(episode);
    const { queued } = await playback.playEpisode(episodeRecord, voiceChannel);
    return { playback: await playback.getState(), queued };
  }

  async skip(guildId) {
    const playback = await this.initGuild(guildId);
    await playback.skip();
    return await playback.getState();
  }

  async stop(guildId) {
    const playback = await this.initGuild(guildId);
    await playback.stop();
    return await playback.getState();
  }

  async resume(guildId) {
    const playback = await this.initGuild(guildId);
    await playback.resume();
    return await playback.getState();
  }

  async pause(guildId) {
    const playback = await this.initGuild(guildId);
    await playback.pause();
    return await playback.getState();
  }

  async seek(guildId, seconds) {
    const playback = await this.initGuild(guildId);
    await playback.seek(seconds);
    return await playback.getState();
  }

  async setSpeed(guildId, speed) {
    const playback = await this.initGuild(guildId);
    await playback.setSpeed(speed);
    return await playback.getState();
  }

  async clearPlaylist(guildId) {
    const playback = await this.initGuild(guildId);
    await playback.clearPlaylist();
    return await playback.getState();
  }

  async skipToIndex(guildId, index) {
    const playback = await this.initGuild(guildId);
    await playback.skipToIndex(index);
    return await playback.getState();
  }

  async removeFromQueue(guildId, index) {
    const playback = await this.initGuild(guildId);
    if (index < 0 || index >= playback.queue.length) {
      throw new Error("INVALID_INDEX");
    }
    playback.queue.splice(index, 1);
    await savePlaylist(guildId, playback.queue);
    return await playback.getState();
  }

  async previous(guildId) {
    const playback = await this.initGuild(guildId);
    const guildRecord = await prisma.guild.findUnique({
      where: { guildId },
      include: {
        history: {
          orderBy: { playedAt: "desc" },
          skip: 1,
          take: 1,
          include: { episode: true }
        }
      }
    });
    const previousEntry = guildRecord?.history?.[0];
    if (!previousEntry) {
      throw new Error("NO_PREVIOUS");
    }
    playback.queue.unshift(previousEntry.episode);
    await savePlaylist(guildId, playback.queue);
    playback.nextAction = "restart";
    playback.player.stop(true);
    return await playback.getState();
  }

  async disconnect(guildId) {
    const playback = await this.initGuild(guildId);
    await playback.disconnect();
    this.playbacks.delete(guildId);
    return { current: null, queue: [], speed: 1, positionSeconds: null };
  }

  async getState(guildId) {
    const playback = await this.initGuild(guildId);
    return await playback.getState();
  }

}

const queueManager = new QueueManager();

export default queueManager;
