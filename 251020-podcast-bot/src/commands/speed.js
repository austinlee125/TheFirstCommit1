import { MessageFlags, SlashCommandBuilder } from "discord.js";
import queueManager from "../lib/queueManager.js";
import { buildNowPlayingMessage } from "../lib/ui.js";

const speedChoices = [
  { label: "0.25x", value: 0.25 },
  { label: "1.0x", value: 1 },
  { label: "1.25x", value: 1.25 },
  { label: "1.5x", value: 1.5 },
  { label: "2.0x", value: 2 }
];

export const data = new SlashCommandBuilder()
  .setName("속도")
  .setDescription("재생 속도를 설정해요")
  .addNumberOption(option => {
    option
      .setName("배속")
      .setDescription("재생 배속 (0.25 - 2.0)")
      .setRequired(true);
    speedChoices.forEach(choice => option.addChoices({ name: choice.label, value: choice.value }));
    return option;
  });

export async function execute(interaction) {
  const value = interaction.options.getNumber("배속", true);
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const state = await queueManager.setSpeed(interaction.guildId, value);
  const payload = buildNowPlayingMessage(state, {
    requester: interaction.user.username,
    status: `재생 속도를 ${value}배로 설정했어요.`,
    showQueue: true
  });
  await interaction.editReply(payload);
}
