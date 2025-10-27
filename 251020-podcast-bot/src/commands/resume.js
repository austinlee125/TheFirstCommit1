import { MessageFlags, SlashCommandBuilder } from "discord.js";
import queueManager from "../lib/queueManager.js";
import { buildNowPlayingMessage } from "../lib/ui.js";

export const data = new SlashCommandBuilder()
  .setName("이어듣기")
  .setDescription("일시정지된 재생을 다시 시작해요");

export async function execute(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    const state = await queueManager.resume(interaction.guildId);
    const payload = buildNowPlayingMessage(state, {
      requester: interaction.user.username,
      status: "재생을 다시 시작했어요.",
      showQueue: true
    });
    await interaction.editReply(payload);
  } catch (error) {
    console.error(error);
    await interaction.editReply({ content: "재생 중인 팟캐스트가 없어요." });
  }
}
