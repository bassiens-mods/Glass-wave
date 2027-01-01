import { db } from "@/db";
import { playlists, playlistTracks } from "@/db/schema";
import { ensureSeeded } from "@/lib/seed";
import { getFullRoomState } from "@/lib/room-service";
import { PulseDeck } from "@/components/PulseDeck";
import type {
  BotLogRecord,
  LoopMode,
  MusicSource,
  PlaylistRecord,
  QueueItemRecord,
  RoomRecord,
} from "@/lib/types";
import { asc, desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

function serializeRoom(r: typeof import("@/db/schema").rooms.$inferSelect): RoomRecord {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    description: r.description,
    currentIndex: r.currentIndex,
    loopMode: (r.loopMode as LoopMode) || "off",
    shuffle: r.shuffle,
    autoDj: r.autoDj,
    volume: r.volume,
    createdAt: r.createdAt.toISOString(),
  };
}

export default async function HomePage() {
  const seededRooms = await ensureSeeded();
  const activeSlug = seededRooms[0]?.slug || "lofi-chill";
  const rawState = await getFullRoomState(activeSlug);

  if (!rawState) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#0B0D13] text-slate-200">
        <p>Failed to initialize music deck.</p>
      </main>
    );
  }

  const allPlaylists = await db
    .select()
    .from(playlists)
    .orderBy(desc(playlists.id));
  const allTracks = await db
    .select()
    .from(playlistTracks)
    .orderBy(asc(playlistTracks.position), asc(playlistTracks.id));

  const tracksByPlaylist = new Map<number, PlaylistRecord["tracks"]>();
  for (const t of allTracks) {
    const list = tracksByPlaylist.get(t.playlistId) || [];
    list.push({
      id: t.id,
      playlistId: t.playlistId,
      position: t.position,
      source: t.source as MusicSource,
      externalId: t.externalId,
      youtubeVideoId: t.youtubeVideoId,
      title: t.title,
      artist: t.artist,
      album: t.album,
      durationMs: t.durationMs,
      thumbnailUrl: t.thumbnailUrl,
      previewUrl: t.previewUrl,
      sourceUrl: t.sourceUrl,
      createdAt: t.createdAt.toISOString(),
    });
    tracksByPlaylist.set(t.playlistId, list);
  }

  const serializedPlaylists: PlaylistRecord[] = allPlaylists.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    coverUrl: p.coverUrl,
    createdAt: p.createdAt.toISOString(),
    tracks: tracksByPlaylist.get(p.id) || [],
  }));

  const serializedQueue: QueueItemRecord[] = rawState.queue.map((q) => ({
    id: q.id,
    roomId: q.roomId,
    position: q.position,
    source: q.source as MusicSource,
    externalId: q.externalId,
    youtubeVideoId: q.youtubeVideoId,
    title: q.title,
    artist: q.artist,
    album: q.album,
    durationMs: q.durationMs,
    thumbnailUrl: q.thumbnailUrl,
    previewUrl: q.previewUrl,
    sourceUrl: q.sourceUrl,
    requestedBy: q.requestedBy,
    createdAt: q.createdAt.toISOString(),
  }));

  const serializedLogs: BotLogRecord[] = rawState.logs.map((l) => ({
    id: l.id,
    roomId: l.roomId,
    type: l.type as BotLogRecord["type"],
    command: l.command,
    title: l.title,
    message: l.message,
    metaJson: l.metaJson,
    createdAt: l.createdAt.toISOString(),
  }));

  const serializedSearches = rawState.recentSearches.map((s) => ({
    id: s.id,
    query: s.query,
    sourceFilter: s.sourceFilter,
    createdAt: s.createdAt.toISOString(),
  }));

  return (
    <PulseDeck
      initialRooms={seededRooms.map(serializeRoom)}
      initialRoomState={{
        room: serializeRoom(rawState.room),
        queue: serializedQueue,
        logs: serializedLogs,
        recentSearches: serializedSearches,
      }}
      initialPlaylists={serializedPlaylists}
    />
  );
}
