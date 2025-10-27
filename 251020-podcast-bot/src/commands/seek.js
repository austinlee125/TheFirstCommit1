import { MessageFlags, SlashCommandBuilder } from "discord.js";
import queueManager from "../lib/queueManager.js";
import { buildNowPlayingMessage } from "../lib/ui.js";
import { parseTimestamp } from "../lib/time.js";

export const data = new SlashCommandBuilder()
  .setName("구간이동")
  .setDescription("원하는 시점으로 이동해요")
  .addStringOption(option =>
    option
      .setName("시간")
      .setDescription("1:23:45 또는 12:34 형태로 입력")
      .setRequired(true)
  );

export async function execute(interaction) {
  const raw = interaction.options.getString("시간", true);
  const seconds = parseTimestamp(raw);
  if (seconds == null) {
    await interaction.reply({ content: "시간 형식을 이해하지 못했어요.", flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    const state = await queueManager.seek(interaction.guildId, seconds);
    const payload = buildNowPlayingMessage(state, {
      requester: interaction.user.username,
      status: `${raw} 위치로 이동했어요.`,
      showQueue: true
    });
    await interaction.editReply(payload);
  } catch (error) {
    console.error(error);
    await interaction.editReply({ content: "재생 중인 에피소드가 없어요." });
  }
}
