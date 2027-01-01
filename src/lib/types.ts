export type MusicSource = "youtube" | "spotify" | "deezer" | "itunes" | "audius";

export type SourceFilter = "all" | "youtube" | "catalog" | "audius";

export type LoopMode = "off" | "track" | "queue";

export interface NormalizedTrack {
  source: MusicSource;
  externalId: string;
  youtubeVideoId?: string | null;
  title: string;
  artist: string;
  album?: string | null;
  durationMs?: number | null;
  thumbnailUrl?: string | null;
  previewUrl?: string | null;
  sourceUrl: string;
  viewCountText?: string | null;
}

export interface RoomRecord {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  currentIndex: number;
  loopMode: LoopMode;
  shuffle: boolean;
  autoDj: boolean;
  volume: number;
  createdAt: string;
}

export interface QueueItemRecord {
  id: number;
  roomId: number;
  position: number;
  source: MusicSource;
  externalId: string;
  youtubeVideoId: string | null;
  title: string;
  artist: string;
  album: string | null;
  durationMs: number | null;
  thumbnailUrl: string | null;
  previewUrl: string | null;
  sourceUrl: string;
  requestedBy: string;
  createdAt: string;
}

export interface BotLogMeta {
  title?: string;
  artist?: string;
  source?: MusicSource;
  sourceUrl?: string;
  thumbnailUrl?: string | null;
  durationMs?: number | null;
  position?: number;
  count?: number;
}

export interface BotLogRecord {
  id: number;
  roomId: number;
  type: "command" | "bot" | "error" | "system";
  command: string | null;
  title: string;
  message: string;
  metaJson: string | null;
  createdAt: string;
}

export interface PlaylistTrackRecord {
  id: number;
  playlistId: number;
  position: number;
  source: MusicSource;
  externalId: string;
  youtubeVideoId: string | null;
  title: string;
  artist: string;
  album: string | null;
  durationMs: number | null;
  thumbnailUrl: string | null;
  previewUrl: string | null;
  sourceUrl: string;
  createdAt: string;
}

export interface PlaylistRecord {
  id: number;
  name: string;
  description: string | null;
  coverUrl: string | null;
  createdAt: string;
  tracks: PlaylistTrackRecord[];
}

export interface SearchResponse {
  query: string;
  resolvedType: "search" | "youtube_video" | "youtube_playlist" | "spotify_track" | "spotify_playlist" | "spotify_album";
  collectionTitle?: string;
  results: NormalizedTrack[];
}
