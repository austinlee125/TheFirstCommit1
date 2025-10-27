import { MessageFlags, SlashCommandBuilder } from "discord.js";
import queueManager from "../lib/queueManager.js";

export const data = new SlashCommandBuilder()
  .setName("정지")
  .setDescription("재생을 멈추고 재생목록을 비워요");

export async function execute(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  await queueManager.stop(interaction.guildId);
  await interaction.editReply({ content: "재생을 멈추고 재생목록을 비웠어요." });
}
