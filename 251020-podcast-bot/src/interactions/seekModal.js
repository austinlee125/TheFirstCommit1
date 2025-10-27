import { MessageFlags } from "discord.js";
import queueManager from "../lib/queueManager.js";
import { buildNowPlayingMessage } from "../lib/ui.js";
import { parseTimestamp } from "../lib/time.js";

export async function handleSeekModal(interaction) {
  const timestampRaw = interaction.fields.getTextInputValue("timestamp");
  const seconds = parseTimestamp(timestampRaw);
  if (seconds == null || Number.isNaN(seconds) || seconds < 0) {
    await interaction.reply({ content: "시간 형식을 이해하지 못했어요.", flags: MessageFlags.Ephemeral });
    return;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    const state = await queueManager.seek(interaction.guildId, Math.max(0, seconds));
    if (interaction.message) {
      const payload = buildNowPlayingMessage(state, {
        requester: interaction.user.username,
        status: `${timestampRaw} 위치로 이동했어요.`,
        showQueue: true
      });
      await interaction.message.edit({ content: null, embeds: [], ...payload });
    }
    await interaction.editReply({ content: `${timestampRaw} 위치로 이동했어요.` });
  } catch (error) {
    console.error(error);
    const message = error.message === "NOTHING_PLAYING"
      ? "재생 중인 에피소드가 없어요."
      : "재생 위치를 이동하는 중 오류가 발생했어요.";
    await interaction.editReply({ content: message });
  }
}
