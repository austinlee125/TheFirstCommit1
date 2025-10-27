import { filterPodcastsByGenre } from "../lib/integration.js";
import { buildGenreResultMessage } from "../lib/ui.js";

export async function handleGenreSelect(interaction) {
  const [genre] = interaction.values;
  const podcasts = filterPodcastsByGenre(genre);
  const episodes = podcasts.flatMap(podcast => podcast.episodes.map(episode => ({
    ...episode,
    podcastId: podcast.id,
    podcastTitle: podcast.title,
    imageUrl: podcast.imageUrl
  })));
  const payload = buildGenreResultMessage({ genre, podcasts, episodes });
  await interaction.update({ content: null, embeds: [], ...payload });
}
