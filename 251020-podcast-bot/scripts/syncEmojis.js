import "dotenv/config";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client, GatewayIntentBits } from "discord.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const iconsDir = path.join(rootDir, "icons");
const manifestPath = path.join(iconsDir, "manifest.json");
const mapPath = path.join(iconsDir, "emoji-map.json");
const docPath = path.join(rootDir, "ICON.md");

async function loadJson(filePath, fallback = {}) {
  try {
    const raw = await readFile(filePath, "utf8");
    return JSON.parse(raw);
  } catch (error) {
    if (error.code === "ENOENT") {
      return fallback;
    }
    throw error;
  }
}

function buildMarkdown(results, manifest) {
  const header = [
    "# Icon Reference",
    "",
    "Run `node scripts/syncEmojis.js` after setting `DISCORD_TOKEN` and `ICON_GUILD_ID` (or `DISCORD_GUILD_ID`) to upload or refresh custom emojis.",
    "",
    "| Key | Description | Emoji | Raw |",
    "| --- | --- | --- | --- |"
  ];
  const rows = Object.entries(manifest).map(([key, meta]) => {
    const result = results[key];
    if (!result) {
      return `| ${key} | ${meta.description ?? ""} | _(pending)_ | _(pending)_ |`;
    }
    const display = `<:${result.name}:${result.id}>`;
    return `| ${key} | ${meta.description ?? ""} | ${display} | \`<:${result.name}:${result.id}>\` |`;
  });
  return `${header.concat(rows).join("\n")}\n`;
}

function bufferHash(buffer) {
  return createHash("sha1").update(buffer).digest("hex");
}

async function main() {
  const token = process.env.DISCORD_TOKEN;
  if (!token) {
    throw new Error("DISCORD_TOKEN is required to upload emojis.");
  }
  const guildId = process.env.ICON_GUILD_ID ?? process.env.DISCORD_GUILD_ID;
  if (!guildId) {
    throw new Error("Set ICON_GUILD_ID or DISCORD_GUILD_ID to target a guild for emoji upload.");
  }

  const [manifest, existingMap] = await Promise.all([
    loadJson(manifestPath),
    loadJson(mapPath)
  ]);

  const client = new Client({ intents: [GatewayIntentBits.Guilds] });

  client.once("ready", async readyClient => {
    try {
      const guild = await client.guilds.fetch(guildId);
      const existing = await guild.emojis.fetch();
      const results = {};

      for (const [key, meta] of Object.entries(manifest)) {
        const targetName = meta.emojiName ?? `bot_${key}`;
        const filePath = path.join(iconsDir, meta.file);
        const fileBuffer = await readFile(filePath);
        const hash = bufferHash(fileBuffer);
        const previous = existingMap[key];

        let emoji = null;
        if (previous?.id) {
          emoji = existing.get(previous.id) ?? existing.find(item => item.name === targetName);
        } else {
          emoji = existing.find(item => item.name === targetName);
        }

        const needsUpload = !emoji;
        const needsRefresh = Boolean(emoji && (previous?.hash !== hash || emoji.name !== targetName));

        if (needsUpload) {
          emoji = await guild.emojis.create({ name: targetName, attachment: fileBuffer });
        } else if (needsRefresh) {
          const image = `data:image/png;base64,${fileBuffer.toString("base64")}`;
          emoji = await guild.emojis.edit(emoji, { name: targetName, image });
        }

        results[key] = {
          id: emoji.id,
          name: emoji.name,
          hash,
          file: meta.file,
          description: meta.description ?? ""
        };
      }

      await writeFile(mapPath, `${JSON.stringify(results, null, 2)}\n`, "utf8");
      await writeFile(docPath, buildMarkdown(results, manifest), "utf8");
    } catch (error) {
      console.error("Emoji sync failed", error);
      process.exitCode = 1;
    } finally {
      client.destroy();
    }
  });

  await client.login(token);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
