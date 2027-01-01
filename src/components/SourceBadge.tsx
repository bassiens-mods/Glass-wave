"use client";

import type { MusicSource } from "@/lib/types";

const CONFIG: Record<
  MusicSource,
  { label: string; bg: string; text: string; dot: string }
> = {
  youtube: {
    label: "YouTube",
    bg: "bg-[#FF0033]/12 border-[#FF0033]/30",
    text: "text-[#FF5577]",
    dot: "bg-[#FF0033]",
  },
  spotify: {
    label: "Spotify",
    bg: "bg-[#1DB954]/12 border-[#1DB954]/30",
    text: "text-[#3BE477]",
    dot: "bg-[#1DB954]",
  },
  deezer: {
    label: "Deezer",
    bg: "bg-[#A238FF]/12 border-[#A238FF]/30",
    text: "text-[#C580FF]",
    dot: "bg-[#A238FF]",
  },
  itunes: {
    label: "Apple",
    bg: "bg-pink-500/12 border-pink-500/30",
    text: "text-pink-300",
    dot: "bg-pink-400",
  },
  audius: {
    label: "Audius",
    bg: "bg-[#CC0FE0]/12 border-[#CC0FE0]/30",
    text: "text-[#EC6DFF]",
    dot: "bg-[#CC0FE0]",
  },
};

export function SourceBadge({
  source,
  compact = false,
}: {
  source: MusicSource;
  compact?: boolean;
}) {
  const cfg = CONFIG[source] || CONFIG.youtube;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium tracking-tight ${cfg.bg} ${cfg.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {compact ? cfg.label.slice(0, 2).toUpperCase() : cfg.label}
    </span>
  );
}
