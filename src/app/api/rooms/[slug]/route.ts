import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { rooms } from "@/db/schema";
import { getFullRoomState, getRoomBySlug } from "@/lib/room-service";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const state = await getFullRoomState(slug);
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
    currentIndex?: number;
    loopMode?: "off" | "track" | "queue";
    shuffle?: boolean;
    autoDj?: boolean;
    volume?: number;
  };

  const updates: Partial<typeof rooms.$inferInsert> = {};
  if (typeof body.currentIndex === "number") {
    updates.currentIndex = Math.max(0, Math.floor(body.currentIndex));
  }
  if (body.loopMode && ["off", "track", "queue"].includes(body.loopMode)) {
    updates.loopMode = body.loopMode;
  }
  if (typeof body.shuffle === "boolean") {
    updates.shuffle = body.shuffle;
  }
  if (typeof body.autoDj === "boolean") {
    updates.autoDj = body.autoDj;
  }
  if (typeof body.volume === "number") {
    updates.volume = Math.max(0, Math.min(100, Math.round(body.volume)));
  }

  if (Object.keys(updates).length > 0) {
    await db.update(rooms).set(updates).where(eq(rooms.id, room.id));
  }

  const state = await getFullRoomState(slug);
  return NextResponse.json(state);
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  if (slug === "lofi-chill") {
    return NextResponse.json(
      { error: "Default #lofi-chill room cannot be deleted" },
      { status: 400 }
    );
  }
  const room = await getRoomBySlug(slug);
  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }
  await db.delete(rooms).where(eq(rooms.id, room.id));
  return NextResponse.json({ ok: true });
}
