import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..", "..");
const emojiMapPath = path.join(rootDir, "icons", "emoji-map.json");

let cache = null;

function loadEmojiMap() {
  if (cache) {
    return cache;
  }
  try {
    const raw = fs.readFileSync(emojiMapPath, "utf8");
    cache = JSON.parse(raw);
  } catch (error) {
    cache = {};
  }
  return cache;
}

export function reloadEmojiMap() {
  cache = null;
  return loadEmojiMap();
}

export function getEmojiIdentifier(key, fallback) {
  const map = loadEmojiMap();
  const entry = map[key];
  if (entry?.id && entry?.name) {
    return { id: entry.id, name: entry.name };
  }
  return fallback;
}

export function formatEmoji(key, fallback = "") {
  const map = loadEmojiMap();
  const entry = map[key];
  if (entry?.id && entry?.name) {
    return `<:${entry.name}:${entry.id}>`;
  }
  return fallback;
}
