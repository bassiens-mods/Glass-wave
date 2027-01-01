import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { queueItems, rooms } from "@/db/schema";
import { lookupLyrics, searchInternetMusic } from "@/lib/music-search";
import {
  addBotLog,
  advanceQueue,
  enqueueTracksToRoom,
  getFullRoomState,
  getRoomBySlug,
} from "@/lib/room-service";
import { asc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const room = await getRoomBySlug(slug);
  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  const body = (await req.json()) as { input?: string };
  const raw = (body.input || "").trim();
  if (!raw) {
    return NextResponse.json({ error: "Command input is required" }, { status: 400 });
  }

  // Parse slash or bang command (e.g. /play, !p, /skip, /np, /loop track, /shuffle, /clear)
  const cmdMatch = raw.match(/^[\/!]([a-zA-Z]+)(?:\s+([\s\S]*))?$/);
  const cmd = cmdMatch ? cmdMatch[1].toLowerCase() : "search";
  const arg = cmdMatch ? (cmdMatch[2] || "").trim() : raw;

  await addBotLog({
    roomId: room.id,
    type: "command",
    command: raw,
    title: "@you",
    message: raw,
  });

  // /help
  if (cmd === "help" || cmd === "h" || cmd === "commands") {
    await addBotLog({
      roomId: room.id,
      type: "bot",
      title: "PulseBot Command Reference",
      message:
        "/play <song or YT/Spotify link> • /search <query> • /skip • /prev • /pause • /resume • /np • /shuffle • /loop [off|track|queue] • /volume <0-100> • /lyrics • /autodj • /clear",
    });
    return NextResponse.json({
      clientAction: null,
      state: await getFullRoomState(slug),
    });
  }

  // /pause or /stop
  if (cmd === "pause" || cmd === "stop") {
    await addBotLog({
      roomId: room.id,
      type: "bot",
      title: "Playback paused",
      message: "Paused the active audio deck.",
    });
    return NextResponse.json({
      clientAction: { type: "pause" },
      state: await getFullRoomState(slug),
    });
  }

  // /resume
  if (cmd === "resume" || cmd === "unpause") {
    await addBotLog({
      roomId: room.id,
      type: "bot",
      title: "Playback resumed",
      message: "Resumed the active audio deck.",
    });
    return NextResponse.json({
      clientAction: { type: "resume" },
      state: await getFullRoomState(slug),
    });
  }

  // /skip or /next
  if (cmd === "skip" || cmd === "s" || cmd === "next") {
    const state = await advanceQueue(slug, "next");
    const nowPlaying = state?.queue[state.room.currentIndex];
    await addBotLog({
      roomId: room.id,
      type: "bot",
      title: "Skipped track",
      message: nowPlaying
        ? `Now playing: ${nowPlaying.title} — ${nowPlaying.artist}`
        : "Reached end of queue.",
    });
    return NextResponse.json({
      clientAction: { type: "play" },
      state,
    });
  }

  // /prev or /back
  if (cmd === "prev" || cmd === "back" || cmd === "previous") {
    const state = await advanceQueue(slug, "prev");
    const nowPlaying = state?.queue[state.room.currentIndex];
    await addBotLog({
      roomId: room.id,
      type: "bot",
      title: "Previous track",
      message: nowPlaying ? `Now playing: ${nowPlaying.title} — ${nowPlaying.artist}` : "Queue is empty.",
    });
    return NextResponse.json({
      clientAction: { type: "play" },
      state,
    });
  }

  // /np (now playing)
  if (cmd === "np" || cmd === "nowplaying" || cmd === "queue" || cmd === "q") {
    const state = await getFullRoomState(slug);
    const current = state?.queue[state.room.currentIndex];
    await addBotLog({
      roomId: room.id,
      type: "bot",
      title: current ? "Now Playing" : "Queue Empty",
      message: current
        ? `${current.title} — ${current.artist} (${state?.queue.length || 0} tracks in queue)`
        : "No track is currently queued. Use /play <song> to start!",
      meta: current
        ? {
            title: current.title,
            artist: current.artist,
            source: current.source as "youtube" | "spotify" | "deezer" | "itunes" | "audius",
            sourceUrl: current.sourceUrl,
            thumbnailUrl: current.thumbnailUrl,
            durationMs: current.durationMs,
          }
        : null,
    });
    return NextResponse.json({
      clientAction: null,
      state,
    });
  }

  // /clear
  if (cmd === "clear") {
    await db.delete(queueItems).where(eq(queueItems.roomId, room.id));
    await db.update(rooms).set({ currentIndex: 0 }).where(eq(rooms.id, room.id));
    await addBotLog({
      roomId: room.id,
      type: "bot",
      title: "Queue cleared",
      message: "All tracks removed from the room queue.",
    });
    return NextResponse.json({
      clientAction: { type: "pause" },
      state: await getFullRoomState(slug),
    });
  }

  // /shuffle
  if (cmd === "shuffle") {
    const queue = await db
      .select()
      .from(queueItems)
      .where(eq(queueItems.roomId, room.id))
      .orderBy(asc(queueItems.position), asc(queueItems.id));
    if (queue.length > 1) {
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
    }
    await addBotLog({
      roomId: room.id,
      type: "bot",
      title: "Shuffled queue",
      message: `Randomized ${Math.max(0, queue.length - 1)} upcoming track(s).`,
    });
    return NextResponse.json({
      clientAction: null,
      state: await getFullRoomState(slug),
    });
  }

  // /loop
  if (cmd === "loop" || cmd === "repeat") {
    const nextMode =
      arg === "track" || arg === "song" || arg === "one"
        ? "track"
        : arg === "queue" || arg === "all"
          ? "queue"
          : arg === "off" || arg === "none"
            ? "off"
            : room.loopMode === "off"
              ? "track"
              : room.loopMode === "track"
                ? "queue"
                : "off";
    await db.update(rooms).set({ loopMode: nextMode }).where(eq(rooms.id, room.id));
    await addBotLog({
      roomId: room.id,
      type: "bot",
      title: `Loop mode: ${nextMode.toUpperCase()}`,
      message:
        nextMode === "track"
          ? "Repeating current track."
          : nextMode === "queue"
            ? "Repeating entire queue."
            : "Looping disabled.",
    });
    return NextResponse.json({
      clientAction: null,
      state: await getFullRoomState(slug),
    });
  }

  // /autodj
  if (cmd === "autodj" || cmd === "radio") {
    const nextAuto = !room.autoDj;
    await db.update(rooms).set({ autoDj: nextAuto }).where(eq(rooms.id, room.id));
    await addBotLog({
      roomId: room.id,
      type: "bot",
      title: `Auto-DJ Radio ${nextAuto ? "Enabled" : "Disabled"}`,
      message: nextAuto
        ? "PulseBot will automatically find related tracks when the queue ends."
        : "Playback will stop at the end of the queue.",
    });
    return NextResponse.json({
      clientAction: null,
      state: await getFullRoomState(slug),
    });
  }

  // /volume <0-100>
  if (cmd === "volume" || cmd === "vol") {
    const parsed = Number(arg);
    if (Number.isNaN(parsed)) {
      await addBotLog({
        roomId: room.id,
        type: "error",
        title: "Invalid volume",
        message: "Provide a number from 0 to 100 (e.g. /volume 75).",
      });
      return NextResponse.json({ clientAction: null, state: await getFullRoomState(slug) });
    }
    const vol = Math.max(0, Math.min(100, Math.round(parsed)));
    await db.update(rooms).set({ volume: vol }).where(eq(rooms.id, room.id));
    await addBotLog({
      roomId: room.id,
      type: "bot",
      title: `Volume set to ${vol}%`,
      message: `Updated room deck volume to ${vol}%.`,
    });
    return NextResponse.json({
      clientAction: { type: "volume", volume: vol },
      state: await getFullRoomState(slug),
    });
  }

  // /lyrics [query]
  if (cmd === "lyrics" || cmd === "ly") {
    const state = await getFullRoomState(slug);
    const current = state?.queue[state.room.currentIndex];
    const artist = arg ? "" : current?.artist || "";
    const title = arg || current?.title || "";
    if (!title) {
      await addBotLog({
        roomId: room.id,
        type: "error",
        title: "No track specified",
        message: "Play a track first or run /lyrics <song name>.",
      });
      return NextResponse.json({ clientAction: null, state });
    }
    const lyrics = await lookupLyrics(artist, title);
    await addBotLog({
      roomId: room.id,
      type: lyrics ? "bot" : "error",
      title: lyrics ? `Lyrics: ${lyrics.trackName}` : "Lyrics not found",
      message: lyrics
        ? `Loaded lyrics for ${lyrics.artistName} — ${lyrics.trackName}.`
        : `No lyrics matched "${title}".`,
    });
    return NextResponse.json({
      clientAction: { type: "lyrics", lyrics },
      state: await getFullRoomState(slug),
    });
  }

  // /play, !p, /playnow, /playnext
  if (cmd === "play" || cmd === "p" || cmd === "playnow" || cmd === "pn" || cmd === "playnext") {
    if (!arg) {
      await addBotLog({
        roomId: room.id,
        type: "error",
        title: "Missing query or link",
        message: "Try /play daft punk get lucky or paste a YouTube/Spotify link.",
      });
      return NextResponse.json({ clientAction: null, state: await getFullRoomState(slug) });
    }

    const searchRes = await searchInternetMusic(arg, "all");
    if (searchRes.results.length === 0) {
      await addBotLog({
        roomId: room.id,
        type: "error",
        title: "No results found",
        message: `Could not find any internet music matching "${arg}".`,
      });
      return NextResponse.json({
        clientAction: { type: "search", searchRes },
        state: await getFullRoomState(slug),
      });
    }

    const isCollection =
      searchRes.resolvedType === "spotify_playlist" ||
      searchRes.resolvedType === "spotify_album" ||
      searchRes.resolvedType === "youtube_playlist";

    const tracksToQueue = isCollection ? searchRes.results : [searchRes.results[0]];
    const mode =
      cmd === "playnow" || cmd === "pn"
        ? "playNow"
        : cmd === "playnext"
          ? "playNext"
          : "append";

    const state = await enqueueTracksToRoom({
      slug,
      tracks: tracksToQueue,
      mode,
      requestedBy: "@you",
      commandText: raw,
    });

    return NextResponse.json({
      clientAction: { type: "play", searchRes },
      state,
    });
  }

  // /search or plain text -> search internet and return results
  const searchTerm = cmd === "search" || cmd === "find" ? arg : raw;
  const searchRes = await searchInternetMusic(searchTerm, "all");
  await addBotLog({
    roomId: room.id,
    type: "bot",
    title: `Found ${searchRes.results.length} internet match(es)`,
    message: `Searched YouTube, Spotify/Catalog & Audius for "${searchTerm}".`,
  });

  return NextResponse.json({
    clientAction: { type: "search", searchRes },
    state: await getFullRoomState(slug),
  });
}
