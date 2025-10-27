import { MessageFlags, SlashCommandBuilder } from "discord.js";
import { buildHelpMessage } from "../lib/ui.js";

export const data = new SlashCommandBuilder()
  .setName("도움말")
  .setDescription("사용 가능한 명령어를 안내해요");

export async function execute(interaction) {
  const payload = buildHelpMessage();
  const flags = (payload.flags ?? 0) | MessageFlags.Ephemeral;
  await interaction.reply({ ...payload, flags });
}
