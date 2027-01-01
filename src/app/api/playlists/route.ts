import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { playlists, playlistTracks, queueItems } from "@/db/schema";
import { ensureSeeded } from "@/lib/seed";
import type { NormalizedTrack } from "@/lib/types";
import { asc, desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeeded();
  const allPlaylists = await db.select().from(playlists).orderBy(desc(playlists.id));
  const allTracks = await db
    .select()
    .from(playlistTracks)
    .orderBy(asc(playlistTracks.position), asc(playlistTracks.id));

  const tracksByPlaylist = new Map<number, typeof allTracks>();
  for (const t of allTracks) {
    const list = tracksByPlaylist.get(t.playlistId) || [];
    list.push(t);
    tracksByPlaylist.set(t.playlistId, list);
  }

  return NextResponse.json({
    playlists: allPlaylists.map((p) => ({
      ...p,
      tracks: tracksByPlaylist.get(p.id) || [],
    })),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      name?: string;
      description?: string;
      fromRoomId?: number;
      tracks?: NormalizedTrack[];
    };

    const name = (body.name || "").trim();
    if (!name) {
      return NextResponse.json({ error: "Playlist name is required" }, { status: 400 });
    }

    let seedTracks: NormalizedTrack[] = body.tracks || [];
    if (body.fromRoomId && seedTracks.length === 0) {
      const roomQueue = await db
        .select()
        .from(queueItems)
        .where(eq(queueItems.roomId, body.fromRoomId))
        .orderBy(asc(queueItems.position), asc(queueItems.id));

      seedTracks = roomQueue.map((q) => ({
        source: q.source as NormalizedTrack["source"],
        externalId: q.externalId,
        youtubeVideoId: q.youtubeVideoId,
        title: q.title,
        artist: q.artist,
        album: q.album,
        durationMs: q.durationMs,
        thumbnailUrl: q.thumbnailUrl,
        previewUrl: q.previewUrl,
        sourceUrl: q.sourceUrl,
      }));
    }

    const coverUrl = seedTracks.find((t) => t.thumbnailUrl)?.thumbnailUrl || null;
    const [created] = await db
      .insert(playlists)
      .values({
        name,
        description: body.description?.trim() || `${seedTracks.length} track crate`,
        coverUrl,
      })
      .returning();

    if (seedTracks.length > 0) {
      await db.insert(playlistTracks).values(
        seedTracks.map((t, idx) => ({
          playlistId: created.id,
          position: idx,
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
        }))
      );
    }

    const tracks = await db
      .select()
      .from(playlistTracks)
      .where(eq(playlistTracks.playlistId, created.id))
      .orderBy(asc(playlistTracks.position));

    return NextResponse.json({ playlist: { ...created, tracks } }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create playlist" },
      { status: 500 }
    );
  }
}
