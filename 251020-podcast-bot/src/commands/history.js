import { MessageFlags, SlashCommandBuilder } from "discord.js";
import prisma from "../lib/prisma.js";
import { buildHistoryMessage } from "../lib/ui.js";

export const data = new SlashCommandBuilder()
  .setName("재생기록")
  .setDescription("최근 재생 기록을 확인해요");

export async function execute(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const guildRecord = await prisma.guild.findUnique({
    where: { guildId: interaction.guildId },
    include: {
      history: {
        orderBy: { playedAt: "desc" },
        take: 10,
        include: { episode: true }
      }
    }
  });
  if (!guildRecord || !guildRecord.history.length) {
    const payload = buildHistoryMessage([]);
    await interaction.editReply(payload);
    return;
  }
  const payload = buildHistoryMessage(guildRecord.history);
  await interaction.editReply(payload);
}
