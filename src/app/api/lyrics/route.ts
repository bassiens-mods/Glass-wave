import { NextRequest, NextResponse } from "next/server";
import { lookupLyrics } from "@/lib/music-search";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const artist = (searchParams.get("artist") || "").trim();
  const title = (searchParams.get("title") || "").trim();

  if (!title && !artist) {
    return NextResponse.json({ error: "artist or title is required" }, { status: 400 });
  }

  const lyrics = await lookupLyrics(artist, title);
  if (!lyrics) {
    return NextResponse.json({ found: false, lyrics: null });
  }

  return NextResponse.json({ found: true, lyrics });
}
