import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { queueItems, rooms } from "@/db/schema";
import {
  addBotLog,
  advanceQueue,
  enqueueTracksToRoom,
  getFullRoomState,
  getRoomBySlug,
} from "@/lib/room-service";
import { resolveTrackToYouTube } from "@/lib/music-search";
import { reindexRoomQueue } from "@/lib/seed";
import type { NormalizedTrack } from "@/lib/types";
import { asc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const body = (await req.json()) as {
    tracks?: NormalizedTrack[];
    mode?: "append" | "playNow" | "playNext";
    requestedBy?: string;
  };

  if (!Array.isArray(body.tracks) || body.tracks.length === 0) {
    return NextResponse.json({ error: "tracks array is required" }, { status: 400 });
  }

  const state = await enqueueTracksToRoom({
    slug,
    tracks: body.tracks,
    mode: body.mode || "append",
    requestedBy: body.requestedBy || "@you",
  });

  if (!state) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }
  return NextResponse.json(state);
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const room = await getRoomBySlug(slug);
  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  const body = (await req.json()) as {
    action: "move" | "remove" | "clear" | "shuffle" | "jump" | "next" | "prev";
    itemId?: number;
    direction?: "up" | "down";
    index?: number;
  };

  if (body.action === "next" || body.action === "prev") {
    const state = await advanceQueue(slug, body.action);
    return NextResponse.json(state);
  }

  const queue = await db
    .select()
    .from(queueItems)
    .where(eq(queueItems.roomId, room.id))
    .orderBy(asc(queueItems.position), asc(queueItems.id));

  if (body.action === "clear") {
    await db.delete(queueItems).where(eq(queueItems.roomId, room.id));
    await db.update(rooms).set({ currentIndex: 0 }).where(eq(rooms.id, room.id));
    await addBotLog({
      roomId: room.id,
      type: "bot",
      title: "Queue cleared",
      message: "Removed all tracks from the room queue.",
    });
    return NextResponse.json(await getFullRoomState(slug));
  }

  if (body.action === "remove" && typeof body.itemId === "number") {
    const idx = queue.findIndex((q) => q.id === body.itemId);
    if (idx !== -1) {
      await db.delete(queueItems).where(eq(queueItems.id, body.itemId));
      await reindexRoomQueue(room.id);
      let newIndex = room.currentIndex;
      if (idx < room.currentIndex) {
        newIndex = Math.max(0, room.currentIndex - 1);
      } else if (idx === room.currentIndex && newIndex >= queue.length - 1) {
        newIndex = Math.max(0, queue.length - 2);
      }
      await db.update(rooms).set({ currentIndex: newIndex }).where(eq(rooms.id, room.id));
    }
    return NextResponse.json(await getFullRoomState(slug));
  }

  if (body.action === "move" && typeof body.itemId === "number" && body.direction) {
    const idx = queue.findIndex((q) => q.id === body.itemId);
    if (idx !== -1) {
      const targetIdx = body.direction === "up" ? idx - 1 : idx + 1;
      if (targetIdx >= 0 && targetIdx < queue.length) {
        const a = queue[idx];
        const b = queue[targetIdx];
        await db.update(queueItems).set({ position: b.position }).where(eq(queueItems.id, a.id));
        await db.update(queueItems).set({ position: a.position }).where(eq(queueItems.id, b.id));

        // Keep currentIndex pointing at the same playing track
        if (room.currentIndex === idx) {
          await db.update(rooms).set({ currentIndex: targetIdx }).where(eq(rooms.id, room.id));
        } else if (room.currentIndex === targetIdx) {
          await db.update(rooms).set({ currentIndex: idx }).where(eq(rooms.id, room.id));
        }
      }
    }
    return NextResponse.json(await getFullRoomState(slug));
  }

  if (body.action === "shuffle" && queue.length > 1) {
    // Keep currently playing item at index 0, shuffle remaining
    const current = queue[room.currentIndex];
    const others = queue.filter((_, i) => i !== room.currentIndex);
    for (let i = others.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [others[i], others[j]] = [others[j], others[i]];
    }
    const reordered = current ? [current, ...others] : others;
    for (let i = 0; i < reordered.length; i++) {
      await db.update(queueItems).set({ position: i }).where(eq(queueItems.id, reordered[i].id));
    }
    await db.update(rooms).set({ currentIndex: 0 }).where(eq(rooms.id, room.id));
    await addBotLog({
      roomId: room.id,
      type: "bot",
      title: "Queue shuffled",
      message: `Shuffled ${others.length} upcoming track(s).`,
    });
    return NextResponse.json(await getFullRoomState(slug));
  }

  if (body.action === "jump" && typeof body.index === "number") {
    const safeIdx = Math.max(0, Math.min(queue.length - 1, body.index));
    const target = queue[safeIdx];
    if (target && !target.youtubeVideoId && target.source !== "audius") {
      const ytId = await resolveTrackToYouTube(target.title, target.artist);
      if (ytId) {
        await db
          .update(queueItems)
          .set({ youtubeVideoId: ytId })
          .where(eq(queueItems.id, target.id));
      }
    }
    await db.update(rooms).set({ currentIndex: safeIdx }).where(eq(rooms.id, room.id));
    return NextResponse.json(await getFullRoomState(slug));
  }

  return NextResponse.json(await getFullRoomState(slug));
}
