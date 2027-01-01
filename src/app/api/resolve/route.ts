import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { queueItems } from "@/db/schema";
import { resolveTrackToYouTube } from "@/lib/music-search";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      title?: string;
      artist?: string;
      queueItemId?: number;
    };
    const title = (body.title || "").trim();
    const artist = (body.artist || "").trim();

    if (!title) {
      return NextResponse.json({ error: "title is required" }, { status: 400 });
    }

    const youtubeVideoId = await resolveTrackToYouTube(title, artist);
    if (!youtubeVideoId) {
      return NextResponse.json(
        { error: "Could not resolve a matching YouTube stream" },
        { status: 404 }
      );
    }

    if (body.queueItemId) {
      await db
        .update(queueItems)
        .set({ youtubeVideoId })
        .where(eq(queueItems.id, body.queueItemId));
    }

    return NextResponse.json({ youtubeVideoId });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Resolution failed" },
      { status: 500 }
    );
  }
}
