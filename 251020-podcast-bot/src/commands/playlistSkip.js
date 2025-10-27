import { MessageFlags, SlashCommandBuilder } from "discord.js";
import queueManager from "../lib/queueManager.js";
import { buildNowPlayingMessage } from "../lib/ui.js";

export const data = new SlashCommandBuilder()
  .setName("재생목록건너뛰기")
  .setDescription("재생목록에서 원하는 위치로 건너뛰어요")
  .addIntegerOption(option =>
    option
      .setName("번호")
      .setDescription("재생목록 상의 번호 (2 이상)")
      .setMinValue(2)
      .setRequired(true)
  );

export async function execute(interaction) {
  const position = interaction.options.getInteger("번호", true);
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    const state = await queueManager.skipToIndex(interaction.guildId, position - 1);
    const payload = buildNowPlayingMessage(state, {
      requester: interaction.user.username,
      status: `${position}번째 항목으로 이동했어요.`,
      showQueue: true
    });
    await interaction.editReply(payload);
  } catch (error) {
    console.error(error);
    await interaction.editReply({ content: "해당 위치로 건너뛸 수 없어요." });
  }
}
