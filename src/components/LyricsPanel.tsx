"use client";

import { Mic2, Loader2, RefreshCw } from "lucide-react";

export interface LyricsState {
  loading: boolean;
  trackName?: string;
  artistName?: string;
  plainLyrics?: string | null;
  error?: string | null;
}

export function LyricsPanel({
  lyrics,
  onFetchCurrent,
  hasCurrentTrack,
}: {
  lyrics: LyricsState;
  onFetchCurrent: () => void;
  hasCurrentTrack: boolean;
}) {
  if (lyrics.loading) {
    return (
      <div className="flex flex-col items-center justify-center py-14 text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin text-[#5865F2]" />
        <p className="mt-2 text-xs">Fetching lyrics from LRCLIB...</p>
      </div>
    );
  }

  if (!lyrics.plainLyrics) {
    return (
      <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/[0.05] text-slate-400">
          <Mic2 className="h-5 w-5" />
        </div>
        <p className="mt-3 text-sm font-medium text-slate-200">
          {lyrics.error || "No lyrics loaded yet"}
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Run <span className="font-mono text-[#7984F8]">/lyrics</span> or load lyrics for the playing track.
        </p>
        {hasCurrentTrack && (
          <button
            type="button"
            onClick={onFetchCurrent}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#5865F2] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#4752C4]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Load Current Track Lyrics
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="p-4">
      <div className="mb-3 flex items-center justify-between border-b border-white/8 pb-2.5">
        <div className="min-w-0">
          <h4 className="truncate text-sm font-semibold text-white">
            {lyrics.trackName}
          </h4>
          <p className="truncate text-xs text-slate-400">{lyrics.artistName}</p>
        </div>
        {hasCurrentTrack && (
          <button
            type="button"
            onClick={onFetchCurrent}
            title="Refresh lyrics for current track"
            className="rounded-lg border border-white/10 p-1.5 text-slate-400 transition hover:bg-white/5 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <pre className="whitespace-pre-wrap font-sans text-xs leading-6 text-slate-200">
        {lyrics.plainLyrics}
      </pre>
    </div>
  );
}
