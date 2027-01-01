import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { playlists, playlistTracks } from "@/db/schema";
import { enqueueTracksToRoom } from "@/lib/room-service";
import type { NormalizedTrack } from "@/lib/types";
import { asc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const playlistId = Number(id);
  if (Number.isNaN(playlistId)) {
    return NextResponse.json({ error: "Invalid playlist ID" }, { status: 400 });
  }

  const [playlist] = await db
    .select()
    .from(playlists)
    .where(eq(playlists.id, playlistId));
  if (!playlist) {
    return NextResponse.json({ error: "Playlist not found" }, { status: 404 });
  }

  const body = (await req.json()) as {
    action: "addTrack" | "removeTrack" | "loadToRoom";
    track?: NormalizedTrack;
    trackId?: number;
    roomSlug?: string;
    mode?: "append" | "playNow";
  };

  if (body.action === "addTrack" && body.track) {
    const existing = await db
      .select()
      .from(playlistTracks)
      .where(eq(playlistTracks.playlistId, playlistId))
      .orderBy(asc(playlistTracks.position));

    const t = body.track;
    await db.insert(playlistTracks).values({
      playlistId,
      position: existing.length,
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
    });

    if (!playlist.coverUrl && t.thumbnailUrl) {
      await db
        .update(playlists)
        .set({ coverUrl: t.thumbnailUrl })
        .where(eq(playlists.id, playlistId));
    }

    const updatedTracks = await db
      .select()
      .from(playlistTracks)
      .where(eq(playlistTracks.playlistId, playlistId))
      .orderBy(asc(playlistTracks.position));

    return NextResponse.json({ playlist: { ...playlist, tracks: updatedTracks } });
  }

  if (body.action === "removeTrack" && typeof body.trackId === "number") {
    await db.delete(playlistTracks).where(eq(playlistTracks.id, body.trackId));
    const updatedTracks = await db
      .select()
      .from(playlistTracks)
      .where(eq(playlistTracks.playlistId, playlistId))
      .orderBy(asc(playlistTracks.position));
    return NextResponse.json({ playlist: { ...playlist, tracks: updatedTracks } });
  }

  if (body.action === "loadToRoom" && body.roomSlug) {
    const tracks = await db
      .select()
      .from(playlistTracks)
      .where(eq(playlistTracks.playlistId, playlistId))
      .orderBy(asc(playlistTracks.position));

    const normalized: NormalizedTrack[] = tracks.map((t) => ({
      source: t.source as NormalizedTrack["source"],
      externalId: t.externalId,
      youtubeVideoId: t.youtubeVideoId,
      title: t.title,
      artist: t.artist,
      album: t.album,
      durationMs: t.durationMs,
      thumbnailUrl: t.thumbnailUrl,
      previewUrl: t.previewUrl,
      sourceUrl: t.sourceUrl,
    }));

    const state = await enqueueTracksToRoom({
      slug: body.roomSlug,
      tracks: normalized,
      mode: body.mode || "append",
      requestedBy: "@you",
      commandText: `/load "${playlist.name}"`,
    });

    return NextResponse.json({ state });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const playlistId = Number(id);
  if (Number.isNaN(playlistId)) {
    return NextResponse.json({ error: "Invalid playlist ID" }, { status: 400 });
  }
  await db.delete(playlists).where(eq(playlists.id, playlistId));
  return NextResponse.json({ ok: true });
}
