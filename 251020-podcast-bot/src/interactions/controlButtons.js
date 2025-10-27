import {
  ActionRowBuilder,
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle
} from "discord.js";
import queueManager from "../lib/queueManager.js";
import { buildNowPlayingMessage, buildQueueMessage } from "../lib/ui.js";

const SPEED_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

function getNextSpeed(current) {
  const base = typeof current === "number" ? current : 1;
  const index = SPEED_STEPS.findIndex(step => Math.abs(step - base) < 0.001);
  if (index === -1) {
    return SPEED_STEPS[0];
  }
  return SPEED_STEPS[(index + 1) % SPEED_STEPS.length];
}

export async function handleControlButton(interaction) {
  const { customId } = interaction;
  console.log(`컨트롤 버튼 입력: ${customId}`, {
    guildId: interaction.guildId,
    userId: interaction.user.id
  });
  if (!interaction.guild) {
    await interaction.reply({ content: "길드에서만 사용할 수 있어요.", flags: MessageFlags.Ephemeral });
    return;
  }
  if (customId === "control-list") {
    const state = await queueManager.getState(interaction.guildId);
    const payload = buildQueueMessage(state, { includeCurrent: true });
    const alreadyReplied = interaction.deferred || interaction.replied;
    const flags = (payload.flags ?? 0) | MessageFlags.Ephemeral;
    const response = { content: null, embeds: [], ...payload, flags };
    if (alreadyReplied) {
      if (typeof interaction.followUp === "function") {
        await interaction.followUp(response);
      } else {
        await interaction.update(response);
      }
    } else {
      await interaction.reply(response);
    }
    return;
  }
  
  
  if (customId.startsWith("queue:remove:")) {
    const [, , indexPart, referenceId] = customId.split(":");
    const parsedIndex = parseInt(indexPart, 10);
    console.log("대기열 제거 요청", { parsedIndex, referenceId, guildId: interaction.guildId });
    try {
      const snapshot = await queueManager.getState(interaction.guildId);
      const candidates = snapshot.queue ?? [];
      let targetIndex = Number.isNaN(parsedIndex) ? -1 : parsedIndex;

      if (referenceId) {
        const resolvedIndex = candidates.findIndex(item => {
          const identifier = String(item?.externalId ?? item?.id ?? "");
          return identifier === referenceId;
        });
        if (resolvedIndex > 0) {
          targetIndex = resolvedIndex;
        }
      }

      if (!(targetIndex > 0 && targetIndex < candidates.length)) {
        console.log("대기열 제거 실패 - 대상 없음", { parsedIndex, referenceId });
        await interaction.reply({
          content: "이미 제거됐거나 찾을 수 없는 항목이에요.",
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const state = await queueManager.removeFromQueue(interaction.guildId, targetIndex);
      console.log("대기열 제거 완료", { targetIndex, guildId: interaction.guildId });
      const payload = buildQueueMessage(state, { includeCurrent: true });
      const flags = (payload.flags ?? 0) | MessageFlags.Ephemeral;
      await interaction.update({ content: null, embeds: [], ...payload, flags });
    } catch (error) {
      console.error("대기열 항목 제거 중 오류", error);
      await interaction.reply({ 
        content: "목록에서 제거하는 중 오류가 발생했어요.", 
        flags: MessageFlags.Ephemeral 
      });
    }
    return;
  }

  if (customId === "control-seek") {
    const modal = new ModalBuilder()
      .setCustomId("control:seek")
      .setTitle("재생 위치 이동");
    modal.addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("timestamp")
          .setLabel("이동할 위치 (HH:MM:SS 또는 MM:SS)")
          .setPlaceholder("00:01:23 또는 1:23")
          .setRequired(true)
          .setStyle(TextInputStyle.Short)
      )
    );
    await interaction.showModal(modal);
    return;
  }

  let state;
  let status;
  try {
    switch (customId) {
      case "control-prev":
        try {
          state = await queueManager.previous(interaction.guildId);
          status = "이전 에피소드를 재생할게요.";
        } catch (error) {
          if (error.message === "NO_PREVIOUS") {
            
            await interaction.deferUpdate();
            return;
          }
          throw error;
        }
        break;
      case "control-pause":
        state = await queueManager.pause(interaction.guildId);
        status = "재생을 일시정지했어요.";
        break;
      case "control-play":
        state = await queueManager.resume(interaction.guildId);
        status = "재생을 다시 시작했어요.";
        break;
      case "control-skip":
        try {
          state = await queueManager.skip(interaction.guildId);
          status = "다음 에피소드로 이동했어요.";
        } catch (error) {
          if (error.message === "NO_NEXT") {
            
            await interaction.deferUpdate();
            return;
          }
          throw error;
        }
        break;
      case "control-stop":
        state = await queueManager.stop(interaction.guildId);
        status = "재생을 멈추고 목록을 정리했어요.";
        break;
      case "control-speed":
        {
          const currentState = await queueManager.getState(interaction.guildId);
          const nextSpeed = getNextSpeed(currentState.speed);
          state = await queueManager.setSpeed(interaction.guildId, nextSpeed);
          status = `재생 속도를 ${nextSpeed.toFixed(2)}배로 설정했어요.`;
        }
        break;
      default:
        await interaction.reply({ content: "알 수 없는 컨트롤입니다.", flags: MessageFlags.Ephemeral });
        return;
    }
  } catch (error) {
    console.error(error);
    const message = error.message === "NO_PREVIOUS"
      ? "이전 에피소드를 찾지 못했어요."
      : error.message === "NOTHING_PLAYING"
        ? "재생 중인 팟캐스트가 없어요."
        : "요청을 처리하는 중 오류가 발생했어요.";
    await interaction.reply({ content: message, flags: MessageFlags.Ephemeral });
    return;
  }
  const payload = buildNowPlayingMessage(state, {
    requester: interaction.user.username,
    status,
    showQueue: true
  });
  console.log("컨트롤 버튼 처리 완료", { customId, guildId: interaction.guildId, status });
  await interaction.update({ content: null, embeds: [], ...payload });
}
