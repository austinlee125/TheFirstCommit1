import { MessageFlags, SlashCommandBuilder } from "discord.js";
import queueManager from "../lib/queueManager.js";
import { buildNowPlayingMessage } from "../lib/ui.js";

export const data = new SlashCommandBuilder()
  .setName("스킵")
  .setDescription("다음 에피소드로 넘어갑니다");

export async function execute(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    const state = await queueManager.skip(interaction.guildId);
    const payload = buildNowPlayingMessage(state, {
      requester: interaction.user.username,
      status: "다음 에피소드로 이동했어요.",
      showQueue: true
    });
    await interaction.editReply(payload);
  } catch (error) {
    console.error(error);
    await interaction.editReply({ content: "재생 중인 에피소드가 없어요." });
  }
}
