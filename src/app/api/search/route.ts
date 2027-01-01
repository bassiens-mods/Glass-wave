import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { recentSearches } from "@/db/schema";
import { searchInternetMusic } from "@/lib/music-search";
import type { SourceFilter } from "@/lib/types";
import { desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const query = (searchParams.get("q") || "").trim();
  const sourceParam = (searchParams.get("source") || "all") as SourceFilter;
  const validSource: SourceFilter = ["all", "youtube", "catalog", "audius"].includes(sourceParam)
    ? sourceParam
    : "all";

  if (!query) {
    const history = await db
      .select()
      .from(recentSearches)
      .orderBy(desc(recentSearches.createdAt))
      .limit(12);
    return NextResponse.json({
      query: "",
      resolvedType: "search",
      results: [],
      recentSearches: history,
    });
  }

  const response = await searchInternetMusic(query, validSource);

  // Persist search history (deduplicate exact query)
  try {
    await db.delete(recentSearches).where(eq(recentSearches.query, query));
    await db.insert(recentSearches).values({
      query,
      sourceFilter: validSource,
    });
  } catch {
    // Non-fatal
  }

  return NextResponse.json(response);
}
