import { MessageFlags, SlashCommandBuilder } from "discord.js";
import queueManager from "../lib/queueManager.js";

export const data = new SlashCommandBuilder()
  .setName("나가기")
  .setDescription("봇을 음성 채널에서 나가게 합니다");

export async function execute(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  await queueManager.disconnect(interaction.guildId);
  await interaction.editReply({ content: "연결을 종료했어요." });
}
