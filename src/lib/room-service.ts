import { db } from "@/db";
import { rooms, queueItems, botLogs, recentSearches } from "@/db/schema";
import { ensureSeeded, reindexRoomQueue } from "@/lib/seed";
import { resolveTrackToYouTube, searchYouTube } from "@/lib/music-search";
import type { BotLogMeta, NormalizedTrack } from "@/lib/types";
import { asc, desc, eq } from "drizzle-orm";

export async function getRoomBySlug(slug: string) {
  await ensureSeeded();
  const [room] = await db.select().from(rooms).where(eq(rooms.slug, slug));
  return room || null;
}

export async function getFullRoomState(slug: string) {
  const room = await getRoomBySlug(slug);
  if (!room) return null;

  const queue = await db
    .select()
    .from(queueItems)
    .where(eq(queueItems.roomId, room.id))
    .orderBy(asc(queueItems.position), asc(queueItems.id));

  const logs = await db
    .select()
    .from(botLogs)
    .where(eq(botLogs.roomId, room.id))
    .orderBy(desc(botLogs.id))
    .limit(40);

  const searches = await db
    .select()
    .from(recentSearches)
    .orderBy(desc(recentSearches.id))
    .limit(10);

  // Clamp currentIndex safely
  let currentIndex = room.currentIndex;
  if (queue.length === 0) {
    currentIndex = 0;
  } else if (currentIndex >= queue.length) {
    currentIndex = queue.length - 1;
  } else if (currentIndex < 0) {
    currentIndex = 0;
  }

  if (currentIndex !== room.currentIndex) {
    await db
      .update(rooms)
      .set({ currentIndex })
      .where(eq(rooms.id, room.id));
    room.currentIndex = currentIndex;
  }

  return {
    room,
    queue,
    logs: logs.reverse(),
    recentSearches: searches,
  };
}

export async function addBotLog(params: {
  roomId: number;
  type: "command" | "bot" | "error" | "system";
  command?: string | null;
  title: string;
  message: string;
  meta?: BotLogMeta | null;
}) {
  await db.insert(botLogs).values({
    roomId: params.roomId,
    type: params.type,
    command: params.command ?? null,
    title: params.title,
    message: params.message,
    metaJson: params.meta ? JSON.stringify(params.meta) : null,
  });
}

export async function enqueueTracksToRoom(params: {
  slug: string;
  tracks: NormalizedTrack[];
  mode?: "append" | "playNow" | "playNext";
  requestedBy?: string;
  commandText?: string;
}) {
  const room = await getRoomBySlug(params.slug);
  if (!room) return null;

  const mode = params.mode || "append";
  const requestedBy = params.requestedBy || "@you";
  const tracks = params.tracks;
  if (tracks.length === 0) {
    return getFullRoomState(params.slug);
  }

  // Ensure the first track is playable immediately if mode is playNow or queue was empty
  const existingQueue = await db
    .select()
    .from(queueItems)
    .where(eq(queueItems.roomId, room.id))
    .orderBy(asc(queueItems.position), asc(queueItems.id));

  const firstTrack = { ...tracks[0] };
  if (
    !firstTrack.youtubeVideoId &&
    firstTrack.source !== "audius" &&
    (mode === "playNow" || existingQueue.length === 0)
  ) {
    firstTrack.youtubeVideoId = await resolveTrackToYouTube(
      firstTrack.title,
      firstTrack.artist
    );
  }
  const normalizedList = [firstTrack, ...tracks.slice(1)];

  if (mode === "playNow") {
    // Insert right after currentIndex (or at 0 if empty) and jump to it
    const insertAt = existingQueue.length === 0 ? 0 : Math.min(room.currentIndex + 1, existingQueue.length);
    // Shift items >= insertAt
    for (let i = existingQueue.length - 1; i >= insertAt; i--) {
      await db
        .update(queueItems)
        .set({ position: existingQueue[i].position + normalizedList.length })
        .where(eq(queueItems.id, existingQueue[i].id));
    }

    await db.insert(queueItems).values(
      normalizedList.map((t, idx) => ({
        roomId: room.id,
        position: insertAt + idx,
        source: t.source,
        externalId: t.externalId,
        youtubeVideoId: t.youtubeVideoId ?? null,
        title: t.title,
        artist: t.artist,
        album: t.album ?? null,
        durationMs: t.durationMs ?? null,
        thumbnailUrl: t.thumbnailUrl ?? null,
        previewUrl: t.previewUrl ?? null,
        sourceUrl: t.sourceUrl,
        requestedBy,
      }))
    );

    await db
      .update(rooms)
      .set({ currentIndex: insertAt })
      .where(eq(rooms.id, room.id));
  } else if (mode === "playNext" && existingQueue.length > 0) {
    const insertAt = Math.min(room.currentIndex + 1, existingQueue.length);
    for (let i = existingQueue.length - 1; i >= insertAt; i--) {
      await db
        .update(queueItems)
        .set({ position: existingQueue[i].position + normalizedList.length })
        .where(eq(queueItems.id, existingQueue[i].id));
    }
    await db.insert(queueItems).values(
      normalizedList.map((t, idx) => ({
        roomId: room.id,
        position: insertAt + idx,
        source: t.source,
        externalId: t.externalId,
        youtubeVideoId: t.youtubeVideoId ?? null,
        title: t.title,
        artist: t.artist,
        album: t.album ?? null,
        durationMs: t.durationMs ?? null,
        thumbnailUrl: t.thumbnailUrl ?? null,
        previewUrl: t.previewUrl ?? null,
        sourceUrl: t.sourceUrl,
        requestedBy,
      }))
    );
  } else {
    const startPos = existingQueue.length;
    await db.insert(queueItems).values(
      normalizedList.map((t, idx) => ({
        roomId: room.id,
        position: startPos + idx,
        source: t.source,
        externalId: t.externalId,
        youtubeVideoId: t.youtubeVideoId ?? null,
        title: t.title,
        artist: t.artist,
        album: t.album ?? null,
        durationMs: t.durationMs ?? null,
        thumbnailUrl: t.thumbnailUrl ?? null,
        previewUrl: t.previewUrl ?? null,
        sourceUrl: t.sourceUrl,
        requestedBy,
      }))
    );
  }

  await reindexRoomQueue(room.id);

  const lead = normalizedList[0];
  await addBotLog({
    roomId: room.id,
    type: "bot",
    command: params.commandText ?? null,
    title:
      normalizedList.length > 1
        ? `Queued ${normalizedList.length} tracks`
        : mode === "playNow"
          ? "Now Playing"
          : mode === "playNext"
            ? "Playing Next"
            : "Added to Queue",
    message:
      normalizedList.length > 1
        ? `${lead.title} — ${lead.artist} and ${normalizedList.length - 1} more track(s)`
        : `${lead.title} — ${lead.artist}`,
    meta: {
      title: lead.title,
      artist: lead.artist,
      source: lead.source,
      sourceUrl: lead.sourceUrl,
      thumbnailUrl: lead.thumbnailUrl,
      durationMs: lead.durationMs,
      count: normalizedList.length,
    },
  });

  return getFullRoomState(params.slug);
}

export async function advanceQueue(slug: string, direction: "next" | "prev") {
  const room = await getRoomBySlug(slug);
  if (!room) return null;

  const queue = await db
    .select()
    .from(queueItems)
    .where(eq(queueItems.roomId, room.id))
    .orderBy(asc(queueItems.position), asc(queueItems.id));

  if (queue.length === 0) {
    return getFullRoomState(slug);
  }

  let nextIdx = room.currentIndex;

  if (direction === "prev") {
    nextIdx = room.currentIndex > 0 ? room.currentIndex - 1 : room.loopMode === "queue" ? queue.length - 1 : 0;
  } else {
    if (room.shuffle && queue.length > 1) {
      let rand = Math.floor(Math.random() * queue.length);
      if (rand === room.currentIndex) {
        rand = (rand + 1) % queue.length;
      }
      nextIdx = rand;
    } else if (room.currentIndex + 1 < queue.length) {
      nextIdx = room.currentIndex + 1;
    } else if (room.loopMode === "queue") {
      nextIdx = 0;
    } else if (room.autoDj) {
      // Auto-DJ: find a related track based on the current track!
      const current = queue[room.currentIndex];
      const seedQuery = `${current.artist} ${current.title.split("-")[0]} mix`;
      const related = await searchYouTube(seedQuery, 6);
      const existingIds = new Set(queue.map((q) => q.youtubeVideoId || q.externalId));
      const pick = related.find((r) => r.youtubeVideoId && !existingIds.has(r.youtubeVideoId));
      if (pick) {
        const newPos = queue.length;
        await db.insert(queueItems).values({
          roomId: room.id,
          position: newPos,
          source: pick.source,
          externalId: pick.externalId,
          youtubeVideoId: pick.youtubeVideoId ?? null,
          title: pick.title,
          artist: pick.artist,
          album: pick.album ?? null,
          durationMs: pick.durationMs ?? null,
          thumbnailUrl: pick.thumbnailUrl ?? null,
          previewUrl: pick.previewUrl ?? null,
          sourceUrl: pick.sourceUrl,
          requestedBy: "@AutoDJ",
        });
        nextIdx = newPos;
        await addBotLog({
          roomId: room.id,
          type: "bot",
          title: "Auto-DJ Radio queued a track",
          message: `${pick.title} — ${pick.artist}`,
          meta: {
            title: pick.title,
            artist: pick.artist,
            source: pick.source,
            sourceUrl: pick.sourceUrl,
            thumbnailUrl: pick.thumbnailUrl,
            durationMs: pick.durationMs,
          },
        });
      } else {
        nextIdx = room.currentIndex;
      }
    } else {
      nextIdx = room.currentIndex;
    }
  }

  // Ensure the target item has a YouTube videoId if it's a Spotify/Deezer/iTunes track
  const updatedQueue = await db
    .select()
    .from(queueItems)
    .where(eq(queueItems.roomId, room.id))
    .orderBy(asc(queueItems.position), asc(queueItems.id));

  const target = updatedQueue[nextIdx];
  if (target && !target.youtubeVideoId && target.source !== "audius") {
    const resolvedId = await resolveTrackToYouTube(target.title, target.artist);
    if (resolvedId) {
      await db
        .update(queueItems)
        .set({ youtubeVideoId: resolvedId })
        .where(eq(queueItems.id, target.id));
    }
  }

  await db
    .update(rooms)
    .set({ currentIndex: nextIdx })
    .where(eq(rooms.id, room.id));

  return getFullRoomState(slug);
}
