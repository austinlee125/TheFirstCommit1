const samplePodcasts = [
  {
    id: "podcast-2400001",
    title: "참새 다래",
    description: "푸른 솔향 스며든 들꽃 이야기.",
    imageUrl: "https://picsum.photos/seed/podcast1/256/256",
    genres: ["코미디", "일상"],
    episodes: [
      {
        id: "episode-2400001",
        title: "노을 바람 고운길",
        summary: "잔잔한 돌길 위로 춤추는 달빛 숨결.",
        durationSeconds: 1800,
        audioUrl: "http://localhost:8000/output.mp3",
        publishedAt: new Date("2024-09-20")
      },
      {
        id: "episode-2400002",
        title: "별무리 살구향",
        summary: "은하수 아래 따스한 바람결.",
        durationSeconds: 1920,
        audioUrl: "http://localhost:8000/output.mp3",
        publishedAt: new Date("2024-09-27")
      }
    ]
  },
  {
    id: "podcast-2400002",
    title: "달빛 오솔길",
    description: "고운 안개 머금은 새벽 산책.",
    imageUrl: "https://picsum.photos/seed/podcast2/256/256",
    genres: ["교육", "과학"],
    episodes: [
      {
        id: "episode-2400003",
        title: "새벽비 향연",
        summary: "소나무 사이로 고인 푸른 공기.",
        durationSeconds: 2100,
        audioUrl: "http://localhost:8000/output.mp3",
        publishedAt: new Date("2024-10-03")
      },
      {
        id: "episode-2400004",
        title: "귤꽃 노래결",
        summary: "잔디 끝에서 반짝인 햇살 숨.",
        durationSeconds: 1980,
        audioUrl: "http://localhost:8000/output.mp3",
        publishedAt: new Date("2024-10-10")
      }
    ]
  }
];

const genres = [
  "코미디",
  "드라마",
  "호러",
  "교양",
  "스포츠",
  "음악",
  "뉴스",
  "경제",
  "과학",
  "일상",
  "타임트래블"
];

function normalise(str) {
  return str.normalize("NFKC").toLowerCase();
}

export function listGenres() {
  return genres.slice();
}

export function fetchPodcasts() {
  return samplePodcasts.map(podcast => ({
    ...podcast,
    episodes: podcast.episodes.map(episode => ({
      ...episode,
      publishedAt: episode.publishedAt.toISOString()
    }))
  }));
}

export function filterPodcastsByGenre(genre) {
  if (!genre) {
    return fetchPodcasts();
  }
  const key = normalise(genre);
  return fetchPodcasts().filter(podcast =>
    (podcast.genres ?? []).some(item => normalise(item) === key)
  );
}

export function searchPodcasts(keyword) {
  if (!keyword) {
    return fetchPodcasts();
  }
  const key = normalise(keyword);
  return fetchPodcasts().filter(podcast => normalise(podcast.title).includes(key));
}

export function searchEpisodes(keyword) {
  const key = normalise(keyword);
  return fetchPodcasts().flatMap(podcast =>
    podcast.episodes
      .filter(ep => normalise(ep.title).includes(key) || normalise(ep.summary || "").includes(key))
      .map(ep => ({
        ...ep,
        podcastId: podcast.id,
        podcastTitle: podcast.title,
        imageUrl: podcast.imageUrl
      }))
  );
}

export function getPodcastById(id) {
  return fetchPodcasts().find(podcast => podcast.id === id) ?? null;
}

export function getEpisodeById(id) {
  for (const podcast of fetchPodcasts()) {
    const episode = podcast.episodes.find(ep => ep.id === id);
    if (episode) {
      return {
        ...episode,
        podcastId: podcast.id,
        podcastTitle: podcast.title,
        imageUrl: podcast.imageUrl
      };
    }
  }
  return null;
}

export function resolveEpisode({ podcastQuery, episodeQuery }) {
  if (!podcastQuery && !episodeQuery) {
    return null;
  }
  const podcasts = podcastQuery ? searchPodcasts(podcastQuery) : fetchPodcasts();
  if (!podcasts.length) {
    return null;
  }
  if (!episodeQuery) {
    const podcast = podcasts[0];
    const [latest] = podcast.episodes
      .slice()
      .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
    if (!latest) {
      return null;
    }
    return {
      ...latest,
      podcastId: podcast.id,
      podcastTitle: podcast.title,
      imageUrl: podcast.imageUrl
    };
  }
  const candidates = searchEpisodes(episodeQuery);
  const match = candidates.find(candidate => !podcastQuery || candidate.podcastId === podcasts[0].id);
  return match ?? candidates[0] ?? null;
}
