import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { rooms, botLogs } from "@/db/schema";
import { ensureSeeded } from "@/lib/seed";
import { asc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const allRooms = await ensureSeeded();
  return NextResponse.json({ rooms: allRooms });
}

export async function POST(req: NextRequest) {
  try {
    await ensureSeeded();
    const body = (await req.json()) as { name?: string; description?: string };
    const rawName = (body.name || "").trim();
    if (!rawName) {
      return NextResponse.json({ error: "Room name is required" }, { status: 400 });
    }

    const cleanSlug = rawName
      .toLowerCase()
      .replace(/^#+/, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 32);

    if (!cleanSlug) {
      return NextResponse.json({ error: "Invalid room name" }, { status: 400 });
    }

    const existing = await db.select().from(rooms).where(eq(rooms.slug, cleanSlug));
    if (existing.length > 0) {
      return NextResponse.json({ error: "Room already exists" }, { status: 409 });
    }

    const displayName = rawName.startsWith("#") ? rawName : `#${cleanSlug}`;
    const [created] = await db
      .insert(rooms)
      .values({
        slug: cleanSlug,
        name: displayName,
        description: body.description?.trim() || "Custom internet jukebox room",
      })
      .returning();

    await db.insert(botLogs).values({
      roomId: created.id,
      type: "system",
      title: `Created ${created.name}`,
      message: "Run /play <song or url> to drop your first track.",
    });

    const allRooms = await db.select().from(rooms).orderBy(asc(rooms.id));
    return NextResponse.json({ room: created, rooms: allRooms }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create room" },
      { status: 500 }
    );
  }
}
