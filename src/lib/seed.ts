import { db } from "@/db";
import { rooms, queueItems, botLogs, playlists, playlistTracks } from "@/db/schema";
import { asc, eq } from "drizzle-orm";

const DEFAULT_ROOMS = [
  {
    slug: "lofi-chill",
    name: "#lofi-chill",
    description: "24/7 study beats, mellow jazzhop, & ambient internet finds",
  },
  {
    slug: "late-night-drives",
    name: "#late-night-drives",
    description: "Synthwave, R&B, and midnight cruiser tracks",
  },
  {
    slug: "gaming-hype",
    name: "#gaming-hype",
    description: "High-BPM electronic, phonk, & boss-fight energy",
  },
];

export async function ensureSeeded() {
  const existing = await db.select().from(rooms).orderBy(asc(rooms.id));
  if (existing.length > 0) {
    return existing;
  }

  const insertedRooms = await db
    .insert(rooms)
    .values(DEFAULT_ROOMS)
    .returning();

  const lofiRoom = insertedRooms[0];
  if (lofiRoom) {
    await db.insert(queueItems).values([
      {
        roomId: lofiRoom.id,
        position: 0,
        source: "youtube",
        externalId: "jfKfPfyJRdk",
        youtubeVideoId: "jfKfPfyJRdk",
        title: "lofi hip hop radio 📚 beats to relax/study to",
        artist: "Lofi Girl",
        album: "YouTube Live Radio",
        durationMs: null,
        thumbnailUrl: "https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg",
        previewUrl: null,
        sourceUrl: "https://www.youtube.com/watch?v=jfKfPfyJRdk",
        requestedBy: "@PulseBot",
      },
      {
        roomId: lofiRoom.id,
        position: 1,
        source: "youtube",
        externalId: "WrO9PTpuSSs",
        youtubeVideoId: "WrO9PTpuSSs",
        title: "Nujabes - Feather (feat. Cise Starr & Akin)",
        artist: "Nujabes",
        album: "Modal Soul",
        durationMs: 176000,
        thumbnailUrl: "https://i.ytimg.com/vi/WrO9PTpuSSs/hqdefault.jpg",
        previewUrl: null,
        sourceUrl: "https://www.youtube.com/watch?v=WrO9PTpuSSs",
        requestedBy: "@PulseBot",
      },
    ]);

    await db.insert(botLogs).values([
      {
        roomId: lofiRoom.id,
        type: "system",
        command: null,
        title: "PulseBot connected to #lofi-chill",
        message:
          "Type a song name, paste any YouTube or Spotify link, or run slash commands like /play, /skip, /shuffle, /loop, or /lyrics.",
        metaJson: null,
      },
    ]);
  }

  // Seed one starter crate playlist if none exist
  const existingPlaylists = await db.select().from(playlists);
  if (existingPlaylists.length === 0) {
    const [crate] = await db
      .insert(playlists)
      .values({
        name: "Night Shift Essentials",
        description: "Curated starter crate ready to load into any room",
        coverUrl: "https://i.ytimg.com/vi/WrO9PTpuSSs/hqdefault.jpg",
      })
      .returning();

    if (crate) {
      await db.insert(playlistTracks).values([
        {
          playlistId: crate.id,
          position: 0,
          source: "youtube",
          externalId: "WrO9PTpuSSs",
          youtubeVideoId: "WrO9PTpuSSs",
          title: "Nujabes - Feather (feat. Cise Starr & Akin)",
          artist: "Nujabes",
          album: "Modal Soul",
          durationMs: 176000,
          thumbnailUrl: "https://i.ytimg.com/vi/WrO9PTpuSSs/hqdefault.jpg",
          previewUrl: null,
          sourceUrl: "https://www.youtube.com/watch?v=WrO9PTpuSSs",
        },
        {
          playlistId: crate.id,
          position: 1,
          source: "youtube",
          externalId: "FGBhQbmPwH8",
          youtubeVideoId: "FGBhQbmPwH8",
          title: "Daft Punk - One More Time",
          artist: "Daft Punk",
          album: "Discovery",
          durationMs: 320000,
          thumbnailUrl: "https://i.ytimg.com/vi/FGBhQbmPwH8/hqdefault.jpg",
          previewUrl: null,
          sourceUrl: "https://www.youtube.com/watch?v=FGBhQbmPwH8",
        },
      ]);
    }
  }

  return db.select().from(rooms).orderBy(asc(rooms.id));
}

export async function reindexRoomQueue(roomId: number) {
  const items = await db
    .select()
    .from(queueItems)
    .where(eq(queueItems.roomId, roomId))
    .orderBy(asc(queueItems.position), asc(queueItems.id));

  for (let i = 0; i < items.length; i++) {
    if (items[i].position !== i) {
      await db
        .update(queueItems)
        .set({ position: i })
        .where(eq(queueItems.id, items[i].id));
    }
  }
}
