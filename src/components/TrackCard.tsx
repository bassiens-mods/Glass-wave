"use client";

import { useState } from "react";
import {
  Play,
  Plus,
  ExternalLink,
  Headphones,
  Pause,
  BookmarkPlus,
  Check,
  Music2,
} from "lucide-react";
import type { NormalizedTrack, PlaylistRecord } from "@/lib/types";
import { formatDuration } from "@/lib/format";
import { SourceBadge } from "./SourceBadge";

interface TrackCardProps {
  track: NormalizedTrack;
  onPlayNow: (track: NormalizedTrack) => void;
  onQueue: (track: NormalizedTrack) => void;
  onTogglePreview: (track: NormalizedTrack) => void;
  isPreviewing: boolean;
  playlists: PlaylistRecord[];
  onSaveToPlaylist: (playlistId: number, track: NormalizedTrack) => Promise<void>;
  busy?: boolean;
}

export function TrackCard({
  track,
  onPlayNow,
  onQueue,
  onTogglePreview,
  isPreviewing,
  playlists,
  onSaveToPlaylist,
  busy = false,
}: TrackCardProps) {
  const [showPlaylistPicker, setShowPlaylistPicker] = useState(false);
  const [savedId, setSavedId] = useState<number | null>(null);

  const handleSave = async (playlistId: number) => {
    await onSaveToPlaylist(playlistId, track);
    setSavedId(playlistId);
    setTimeout(() => {
      setShowPlaylistPicker(false);
      setSavedId(null);
    }, 900);
  };

  return (
    <div className="group relative flex items-center gap-3.5 rounded-2xl border border-white/[0.06] bg-[#11141D]/90 p-2.5 transition hover:border-white/15 hover:bg-[#161A26]">
      {/* Thumbnail + Play Now overlay */}
      <button
        type="button"
        onClick={() => onPlayNow(track)}
        disabled={busy}
        title="Play now in room"
        className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-slate-800"
      >
        {track.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={track.thumbnailUrl}
            alt={track.title}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-slate-500">
            <Music2 className="h-5 w-5" />
          </div>
        )}
        <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition group-hover:opacity-100">
          <Play className="h-5 w-5 fill-white text-white" />
        </div>
      </button>

      {/* Metadata */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-semibold text-white">
            {track.title}
          </p>
          <SourceBadge source={track.source} />
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
          <span className="truncate font-medium text-slate-300">
            {track.artist}
          </span>
          {track.album && track.album !== "YouTube" && (
            <>
              <span className="text-slate-600">•</span>
              <span className="truncate text-slate-400">{track.album}</span>
            </>
          )}
          {track.viewCountText && (
            <>
              <span className="text-slate-600">•</span>
              <span className="text-slate-500">{track.viewCountText}</span>
            </>
          )}
        </div>
      </div>

      {/* Duration */}
      <span className="hidden font-mono text-xs text-slate-400 sm:inline">
        {formatDuration(track.durationMs)}
      </span>

      {/* Actions */}
      <div className="flex shrink-0 items-center gap-1.5">
        {track.previewUrl && (
          <button
            type="button"
            onClick={() => onTogglePreview(track)}
            title={
              track.source === "audius"
                ? isPreviewing
                  ? "Pause Audius stream"
                  : "Listen to Audius stream"
                : isPreviewing
                  ? "Stop 30s preview"
                  : "Instant 30s preview"
            }
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
              isPreviewing
                ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-300"
                : "border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/20 hover:bg-white/[0.08]"
            }`}
          >
            {isPreviewing ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Headphones className="h-3.5 w-3.5" />
            )}
            <span className="hidden md:inline">
              {isPreviewing ? "Stop" : track.source === "audius" ? "Listen" : "Preview"}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onPlayNow(track)}
          disabled={busy}
          title="Play Now"
          className="inline-flex items-center gap-1 rounded-xl bg-[#5865F2] px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#4752C4] disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span className="hidden sm:inline">Play</span>
        </button>

        <button
          type="button"
          onClick={() => onQueue(track)}
          disabled={busy}
          title="Add to Queue"
          className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-white/20 hover:bg-white/10 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Queue</span>
        </button>

        {/* Save to Playlist */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowPlaylistPicker((prev) => !prev)}
            title="Save to Crate / Playlist"
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300 transition hover:border-white/20 hover:bg-white/10"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
          </button>

          {showPlaylistPicker && (
            <div className="absolute right-0 top-full z-30 mt-1.5 w-48 rounded-xl border border-white/12 bg-[#161B26] p-1.5 shadow-2xl">
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Save to Crate
              </div>
              {playlists.length === 0 ? (
                <div className="px-2 py-1.5 text-xs text-slate-400">
                  Create a crate in the sidebar first.
                </div>
              ) : (
                playlists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => handleSave(pl.id)}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs text-slate-200 transition hover:bg-white/8"
                  >
                    <span className="truncate">{pl.name}</span>
                    {savedId === pl.id && (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    )}
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <a
          href={track.sourceUrl}
          target="_blank"
          rel="noreferrer"
          title="Open original link"
          className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-400 transition hover:border-white/20 hover:text-white"
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  );
}
