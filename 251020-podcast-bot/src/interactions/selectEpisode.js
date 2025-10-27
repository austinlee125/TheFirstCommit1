import queueManager from "../lib/queueManager.js";
import { getEpisodeById } from "../lib/integration.js";
import { buildNowPlayingMessage } from "../lib/ui.js";

export async function handleEpisodeSelect(interaction) {
  const [episodeId] = interaction.values;
  const episode = getEpisodeById(episodeId);
  if (!episode) {
    await interaction.reply({ content: "선택한 에피소드를 찾지 못했어요.", ephemeral: true });
    return;
  }
  const member = interaction.guild.members.cache.get(interaction.user.id) ?? (await interaction.guild.members.fetch(interaction.user.id));
  const voiceChannel = member?.voice?.channel;
  if (!voiceChannel) {
    await interaction.reply({ content: "먼저 음성 채널에 접속해주세요.", ephemeral: true });
    return;
  }
  await interaction.deferReply();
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
