import { NextResponse } from "next/server";
import { createReadStream } from "node:fs";
import { ensureSourceZip, zipManifest } from "@/lib/source-zip";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { path, size, regenerated } = ensureSourceZip();
    const manifest = zipManifest();

    const stream = createReadStream(path);
    return new NextResponse(stream as unknown as ReadableStream, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Length": String(size),
        "Content-Disposition": 'attachment; filename="pulsebot.zip"',
        "Cache-Control": "no-store, private",
        "X-Zip-Regenerated": regenerated ? "true" : "false",
        "X-Zip-Files": String(manifest.included),
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Could not generate the source archive.",
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
