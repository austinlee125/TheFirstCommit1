import { MessageFlags, SlashCommandBuilder } from "discord.js";
import queueManager from "../lib/queueManager.js";
import { buildNowPlayingMessage } from "../lib/ui.js";

export const data = new SlashCommandBuilder()
  .setName("재생목록초기화")
  .setDescription("대기 중인 재생목록을 초기화해요");

export async function execute(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const state = await queueManager.clearPlaylist(interaction.guildId);
  const payload = buildNowPlayingMessage(state, {
    requester: interaction.user.username,
    status: "재생목록을 초기화했어요.",
    showQueue: true
  });
  await interaction.editReply(payload);
}
