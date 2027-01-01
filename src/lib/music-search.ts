import type { NormalizedTrack, SearchResponse, SourceFilter } from "./types";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

function parseDurationText(text?: string | null): number | null {
  if (!text) return null;
  const cleaned = text.trim();
  if (!/^\d+(?::\d{1,2}){1,2}$/.test(cleaned)) return null;
  const parts = cleaned.split(":").map(Number);
  if (parts.some((n) => Number.isNaN(n))) return null;
  if (parts.length === 2) {
    return (parts[0] * 60 + parts[1]) * 1000;
  }
  if (parts.length === 3) {
    return (parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000;
  }
  return null;
}

function extractText(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const obj = node as Record<string, unknown>;
  if (typeof obj.simpleText === "string") return obj.simpleText;
  if (Array.isArray(obj.runs)) {
    return obj.runs
      .map((r) => (r && typeof r === "object" && typeof (r as Record<string, unknown>).text === "string" ? (r as Record<string, unknown>).text : ""))
      .join("");
  }
  return "";
}

function extractYtInitialData(html: string): Record<string, unknown> | null {
  const markers = [
    "var ytInitialData = ",
    "window[\"ytInitialData\"] = ",
    "ytInitialData = ",
  ];
  for (const marker of markers) {
    const startIdx = html.indexOf(marker);
    if (startIdx === -1) continue;
    const jsonStart = html.indexOf("{", startIdx + marker.length);
    if (jsonStart === -1) continue;
    // Walk braces carefully respecting strings
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = jsonStart; i < html.length; i++) {
      const ch = html[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
      } else {
        if (ch === '"') {
          inString = true;
        } else if (ch === "{") {
          depth++;
        } else if (ch === "}") {
          depth--;
          if (depth === 0) {
            try {
              return JSON.parse(html.slice(jsonStart, i + 1)) as Record<string, unknown>;
            } catch {
              break;
            }
          }
        }
      }
    }
  }
  return null;
}

export async function searchYouTube(query: string, limit = 10): Promise<NormalizedTrack[]> {
  try {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=EgIQAQ%253D%253D`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": UA,
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(9000),
      cache: "no-store",
    });
    if (!res.ok) return [];
    const html = await res.text();
    const data = extractYtInitialData(html);
    if (!data) return [];

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const contents = (data as any)?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents;
    if (!Array.isArray(contents)) return [];

    const tracks: NormalizedTrack[] = [];
    for (const section of contents) {
      const items = section?.itemSectionRenderer?.contents;
      if (!Array.isArray(items)) continue;
      for (const item of items) {
        const video = item?.videoRenderer;
        if (!video || !video.videoId) continue;
        const videoId = String(video.videoId);
        const title = extractText(video.title) || "Untitled Video";
        const artist =
          extractText(video.ownerText) ||
          extractText(video.longBylineText) ||
          "YouTube Creator";
        const durationText = extractText(video.lengthText);
        const durationMs = parseDurationText(durationText);
        const viewCountText = extractText(video.shortViewCountText) || extractText(video.viewCountText) || null;
        const thumbs = video.thumbnail?.thumbnails;
        const thumbnailUrl =
          Array.isArray(thumbs) && thumbs.length > 0
            ? String(thumbs[thumbs.length - 1].url)
            : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

        tracks.push({
          source: "youtube",
          externalId: videoId,
          youtubeVideoId: videoId,
          title,
          artist,
          album: "YouTube",
          durationMs,
          thumbnailUrl,
          previewUrl: null,
          sourceUrl: `https://www.youtube.com/watch?v=${videoId}`,
          viewCountText,
        });
        if (tracks.length >= limit) return tracks;
      }
    }
    return tracks;
  } catch {
    return [];
  }
}

export async function searchDeezer(query: string, limit = 8): Promise<NormalizedTrack[]> {
  try {
    const res = await fetch(
      `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=${limit}`,
      { signal: AbortSignal.timeout(7000), cache: "no-store" }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: Array<{
        id: number;
        title: string;
        duration: number;
        preview?: string;
        link?: string;
        artist?: { name?: string };
        album?: { title?: string; cover_big?: string; cover_medium?: string };
      }>;
    };
    if (!Array.isArray(json.data)) return [];
    return json.data.map((item) => ({
      source: "deezer" as const,
      externalId: String(item.id),
      youtubeVideoId: null,
      title: item.title,
      artist: item.artist?.name ?? "Unknown Artist",
      album: item.album?.title ?? null,
      durationMs: item.duration ? item.duration * 1000 : null,
      thumbnailUrl: item.album?.cover_big ?? item.album?.cover_medium ?? null,
      previewUrl: item.preview || null,
      sourceUrl: item.link || `https://www.deezer.com/track/${item.id}`,
      viewCountText: null,
    }));
  } catch {
    return [];
  }
}

export async function searchItunes(query: string, limit = 8): Promise<NormalizedTrack[]> {
  try {
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=${limit}`,
      { signal: AbortSignal.timeout(7000), cache: "no-store" }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      results?: Array<{
        trackId: number;
        trackName: string;
        artistName: string;
        collectionName?: string;
        trackTimeMillis?: number;
        artworkUrl100?: string;
        previewUrl?: string;
        trackViewUrl?: string;
      }>;
    };
    if (!Array.isArray(json.results)) return [];
    return json.results.map((item) => ({
      source: "itunes" as const,
      externalId: String(item.trackId),
      youtubeVideoId: null,
      title: item.trackName,
      artist: item.artistName,
      album: item.collectionName ?? null,
      durationMs: item.trackTimeMillis ?? null,
      thumbnailUrl: item.artworkUrl100
        ? item.artworkUrl100.replace("100x100bb", "600x600bb")
        : null,
      previewUrl: item.previewUrl || null,
      sourceUrl: item.trackViewUrl || `https://music.apple.com/song/${item.trackId}`,
      viewCountText: null,
    }));
  } catch {
    return [];
  }
}

export async function searchAudius(query: string, limit = 8): Promise<NormalizedTrack[]> {
  try {
    const res = await fetch(
      `https://discoveryprovider.audius.co/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=PulseBot`,
      { signal: AbortSignal.timeout(7000), cache: "no-store" }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: Array<{
        id: string;
        title: string;
        duration?: number;
        permalink?: string;
        play_count?: number;
        user?: { name?: string };
        artwork?: { "480x480"?: string; "150x150"?: string };
      }>;
    };
    if (!Array.isArray(json.data)) return [];
    return json.data.slice(0, limit).map((item) => ({
      source: "audius" as const,
      externalId: item.id,
      youtubeVideoId: null,
      title: item.title,
      artist: item.user?.name ?? "Audius Artist",
      album: "Audius Stream",
      durationMs: item.duration ? item.duration * 1000 : null,
      thumbnailUrl: item.artwork?.["480x480"] ?? item.artwork?.["150x150"] ?? null,
      previewUrl: `https://discoveryprovider.audius.co/v1/tracks/${item.id}/stream?app_name=PulseBot`,
      sourceUrl: item.permalink
        ? `https://audius.co${item.permalink}`
        : `https://audius.co/tracks/${item.id}`,
      viewCountText: item.play_count ? `${item.play_count.toLocaleString()} plays` : null,
    }));
  } catch {
    return [];
  }
}

export async function resolveTrackToYouTube(title: string, artist: string): Promise<string | null> {
  const q = `${artist} ${title} official audio`.trim();
  const results = await searchYouTube(q, 3);
  if (results.length > 0 && results[0].youtubeVideoId) {
    return results[0].youtubeVideoId;
  }
  const fallback = await searchYouTube(`${artist} ${title}`.trim(), 2);
  return fallback[0]?.youtubeVideoId ?? null;
}

function parseYouTubeUrl(input: string): { videoId?: string; listId?: string } | null {
  try {
    const trimmed = input.trim();
    const url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    const host = url.hostname.replace(/^www\./, "");
    if (host === "youtu.be") {
      const videoId = url.pathname.split("/").filter(Boolean)[0];
      const listId = url.searchParams.get("list") ?? undefined;
      return videoId ? { videoId, listId } : null;
    }
    if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
      const listId = url.searchParams.get("list") ?? undefined;
      if (url.pathname === "/playlist" && listId) {
        return { listId };
      }
      if (url.pathname.startsWith("/shorts/")) {
        const videoId = url.pathname.split("/")[2];
        return videoId ? { videoId, listId } : null;
      }
      const videoId = url.searchParams.get("v") ?? undefined;
      if (videoId || listId) return { videoId, listId };
    }
  } catch {
    return null;
  }
  return null;
}

function parseSpotifyUrl(input: string): { type: "track" | "playlist" | "album"; id: string } | null {
  const trimmed = input.trim();
  const uriMatch = trimmed.match(/^spotify:(track|playlist|album):([A-Za-z0-9]+)$/);
  if (uriMatch) {
    return { type: uriMatch[1] as "track" | "playlist" | "album", id: uriMatch[2] };
  }
  try {
    const url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    const host = url.hostname.replace(/^www\./, "");
    if (host !== "open.spotify.com") return null;
    const parts = url.pathname.split("/").filter(Boolean);
    // Handle optional intl-xx prefix like /intl-es/track/...
    const cleanParts = parts[0]?.startsWith("intl-") ? parts.slice(1) : parts;
    const type = cleanParts[0];
    const id = cleanParts[1];
    if ((type === "track" || type === "playlist" || type === "album") && id) {
      return { type, id };
    }
  } catch {
    return null;
  }
  return null;
}

export async function resolveYouTubeVideo(videoId: string): Promise<NormalizedTrack | null> {
  try {
    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
      { signal: AbortSignal.timeout(7000), cache: "no-store" }
    );
    if (oembedRes.ok) {
      const data = (await oembedRes.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };
      return {
        source: "youtube",
        externalId: videoId,
        youtubeVideoId: videoId,
        title: data.title || `YouTube Video (${videoId})`,
        artist: data.author_name || "YouTube",
        album: "YouTube",
        durationMs: null,
        thumbnailUrl: data.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        previewUrl: null,
        sourceUrl: watchUrl,
      };
    }
  } catch {
    // fallback below
  }
  return {
    source: "youtube",
    externalId: videoId,
    youtubeVideoId: videoId,
    title: `YouTube Track (${videoId})`,
    artist: "YouTube",
    album: "YouTube",
    durationMs: null,
    thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    previewUrl: null,
    sourceUrl: `https://www.youtube.com/watch?v=${videoId}`,
  };
}

export async function resolveYouTubePlaylist(listId: string, limit = 25): Promise<{ title: string; tracks: NormalizedTrack[] }> {
  try {
    const res = await fetch(`https://www.youtube.com/playlist?list=${encodeURIComponent(listId)}`, {
      headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9" },
      signal: AbortSignal.timeout(9000),
      cache: "no-store",
    });
    if (!res.ok) return { title: "YouTube Playlist", tracks: [] };
    const html = await res.text();
    const data = extractYtInitialData(html);
    if (!data) return { title: "YouTube Playlist", tracks: [] };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const d = data as any;
    const playlistTitle =
      d?.metadata?.playlistMetadataRenderer?.title ||
      extractText(d?.header?.playlistHeaderRenderer?.title) ||
      "YouTube Playlist";

    const items =
      d?.contents?.twoColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content
        ?.sectionListRenderer?.contents?.[0]?.itemSectionRenderer?.contents?.[0]
        ?.playlistVideoListRenderer?.contents;

    if (!Array.isArray(items)) return { title: playlistTitle, tracks: [] };

    const tracks: NormalizedTrack[] = [];
    for (const item of items) {
      const pv = item?.playlistVideoRenderer;
      if (!pv?.videoId) continue;
      const videoId = String(pv.videoId);
      const thumbs = pv.thumbnail?.thumbnails;
      tracks.push({
        source: "youtube",
        externalId: videoId,
        youtubeVideoId: videoId,
        title: extractText(pv.title) || "Untitled",
        artist: extractText(pv.shortBylineText) || "YouTube",
        album: playlistTitle,
        durationMs: parseDurationText(extractText(pv.lengthText)),
        thumbnailUrl:
          Array.isArray(thumbs) && thumbs.length > 0
            ? String(thumbs[thumbs.length - 1].url)
            : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        previewUrl: null,
        sourceUrl: `https://www.youtube.com/watch?v=${videoId}`,
      });
      if (tracks.length >= limit) break;
    }
    return { title: playlistTitle, tracks };
  } catch {
    return { title: "YouTube Playlist", tracks: [] };
  }
}

export async function resolveSpotifyUrl(
  type: "track" | "playlist" | "album",
  id: string,
  limit = 25
): Promise<{ title: string; tracks: NormalizedTrack[] }> {
  try {
    const embedUrl = `https://open.spotify.com/embed/${type}/${id}`;
    const res = await fetch(embedUrl, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(9000),
      cache: "no-store",
    });
    if (!res.ok) return { title: "Spotify", tracks: [] };
    const html = await res.text();
    const match = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
    if (!match) return { title: "Spotify", tracks: [] };

    const nextData = JSON.parse(match[1]);
    const entity = nextData?.props?.pageProps?.state?.data?.entity;
    if (!entity) return { title: "Spotify", tracks: [] };

    const images = entity?.visualIdentity?.image || entity?.coverArt?.sources || [];
    const collectionCover =
      Array.isArray(images) && images.length > 0
        ? String(images[0].url || images[images.length - 1].url)
        : null;

    if (type === "track") {
      const artists = Array.isArray(entity.artists)
        ? entity.artists.map((a: { name?: string }) => a.name).filter(Boolean).join(", ")
        : entity.subtitle || "Spotify Artist";
      const title = entity.name || entity.title || "Spotify Track";
      const ytId = await resolveTrackToYouTube(title, artists);
      return {
        title,
        tracks: [
          {
            source: "spotify",
            externalId: id,
            youtubeVideoId: ytId,
            title,
            artist: artists,
            album: "Spotify Track",
            durationMs: typeof entity.duration === "number" ? entity.duration : null,
            thumbnailUrl: collectionCover,
            previewUrl: entity.audioPreview?.url || null,
            sourceUrl: `https://open.spotify.com/track/${id}`,
          },
        ],
      };
    }

    const collectionTitle = entity.name || entity.title || (type === "album" ? "Spotify Album" : "Spotify Playlist");
    const rawTracks = Array.isArray(entity.trackList) ? entity.trackList.slice(0, limit) : [];
    const tracks: NormalizedTrack[] = rawTracks.map((t: Record<string, unknown>, idx: number) => {
      const uri = typeof t.uri === "string" ? t.uri : "";
      const trackId = uri.split(":")[2] || `${id}_${idx}`;
      const audioPreview = t.audioPreview as { url?: string } | undefined;
      return {
        source: "spotify" as const,
        externalId: trackId,
        youtubeVideoId: null, // resolved on-demand or queued so playlist imports stay instant!
        title: String(t.title || "Spotify Track"),
        artist: String(t.subtitle || "Spotify Artist").replace(/\u00a0/g, " "),
        album: collectionTitle,
        durationMs: typeof t.duration === "number" ? t.duration : null,
        thumbnailUrl: collectionCover,
        previewUrl: audioPreview?.url || null,
        sourceUrl: uri.startsWith("spotify:track:")
          ? `https://open.spotify.com/track/${trackId}`
          : `https://open.spotify.com/${type}/${id}`,
      };
    });

    // Eagerly resolve the first track to YouTube so playback starts immediately if queued!
    if (tracks.length > 0) {
      tracks[0].youtubeVideoId = await resolveTrackToYouTube(tracks[0].title, tracks[0].artist);
    }

    return { title: collectionTitle, tracks };
  } catch {
    return { title: "Spotify", tracks: [] };
  }
}

export async function searchInternetMusic(
  rawQuery: string,
  sourceFilter: SourceFilter = "all"
): Promise<SearchResponse> {
  const query = rawQuery.trim();
  if (!query) {
    return { query, resolvedType: "search", results: [] };
  }

  // 1. Check for Spotify URL / URI
  const sp = parseSpotifyUrl(query);
  if (sp) {
    const resolved = await resolveSpotifyUrl(sp.type, sp.id);
    return {
      query,
      resolvedType:
        sp.type === "track"
          ? "spotify_track"
          : sp.type === "album"
            ? "spotify_album"
            : "spotify_playlist",
      collectionTitle: resolved.title,
      results: resolved.tracks,
    };
  }

  // 2. Check for YouTube URL / Playlist
  const yt = parseYouTubeUrl(query);
  if (yt) {
    if (yt.listId && !yt.videoId) {
      const resolved = await resolveYouTubePlaylist(yt.listId);
      return {
        query,
        resolvedType: "youtube_playlist",
        collectionTitle: resolved.title,
        results: resolved.tracks,
      };
    }
    if (yt.videoId) {
      const video = await resolveYouTubeVideo(yt.videoId);
      return {
        query,
        resolvedType: "youtube_video",
        results: video ? [video] : [],
      };
    }
  }

  // 3. Support prefix overrides like `yt: ...`, `sp: ...`, `audius: ...`
  let effectiveFilter = sourceFilter;
  let searchTerm = query;
  if (/^yt:\s*/i.test(query)) {
    effectiveFilter = "youtube";
    searchTerm = query.replace(/^yt:\s*/i, "");
  } else if (/^(sp|spotify|apple|deezer):\s*/i.test(query)) {
    effectiveFilter = "catalog";
    searchTerm = query.replace(/^(sp|spotify|apple|deezer):\s*/i, "");
  } else if (/^audius:\s*/i.test(query)) {
    effectiveFilter = "audius";
    searchTerm = query.replace(/^audius:\s*/i, "");
  }

  if (effectiveFilter === "youtube") {
    const ytResults = await searchYouTube(searchTerm, 14);
    return { query, resolvedType: "search", results: ytResults };
  }

  if (effectiveFilter === "catalog") {
    const [deezer, itunes] = await Promise.all([
      searchDeezer(searchTerm, 8),
      searchItunes(searchTerm, 6),
    ]);
    return { query, resolvedType: "search", results: [...deezer, ...itunes] };
  }

  if (effectiveFilter === "audius") {
    const audius = await searchAudius(searchTerm, 12);
    return { query, resolvedType: "search", results: audius };
  }

  // "all" -> run YouTube + Deezer + iTunes + Audius concurrently and interleave cleanly!
  const [ytResults, deezer, itunes, audius] = await Promise.all([
    searchYouTube(searchTerm, 8),
    searchDeezer(searchTerm, 5),
    searchItunes(searchTerm, 4),
    searchAudius(searchTerm, 3),
  ]);

  const combined: NormalizedTrack[] = [];
  const maxLen = Math.max(ytResults.length, deezer.length, itunes.length, audius.length);
  for (let i = 0; i < maxLen; i++) {
    if (ytResults[i]) combined.push(ytResults[i]);
    if (deezer[i]) combined.push(deezer[i]);
    if (itunes[i]) combined.push(itunes[i]);
    if (audius[i]) combined.push(audius[i]);
  }

  return { query, resolvedType: "search", results: combined };
}

export async function lookupLyrics(artist: string, title: string): Promise<{
  trackName: string;
  artistName: string;
  plainLyrics: string | null;
  syncedLyrics: string | null;
} | null> {
  try {
    // Clean common YouTube title noise like "(Official Video)", "[Lyrics]", "ft."
    const cleanTitle = title
      .replace(/\(official.*?\)/gi, "")
      .replace(/\[official.*?\]/gi, "")
      .replace(/\(lyrics.*?\)/gi, "")
      .replace(/\[lyrics.*?\]/gi, "")
      .replace(/\(audio.*?\)/gi, "")
      .replace(/\|.*$/, "")
      .trim();
    const q = `${artist} ${cleanTitle}`.trim();
    const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`, {
      signal: AbortSignal.timeout(7000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const list = (await res.json()) as Array<{
      trackName?: string;
      artistName?: string;
      plainLyrics?: string;
      syncedLyrics?: string;
    }>;
    const best = list.find((item) => item.plainLyrics || item.syncedLyrics);
    if (!best) return null;
    return {
      trackName: best.trackName || cleanTitle,
      artistName: best.artistName || artist,
      plainLyrics: best.plainLyrics || null,
      syncedLyrics: best.syncedLyrics || null,
    };
  } catch {
    return null;
  }
}
