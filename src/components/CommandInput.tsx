"use client";

import { useState, useRef } from "react";
import { Search, Terminal, Sparkles, Loader2, ArrowRight } from "lucide-react";
import { detectLinkHint } from "@/lib/format";

export const SLASH_COMMANDS = [
  { cmd: "/play", args: "<song or YT/Spotify url>", desc: "Find & queue top match (or full playlist)" },
  { cmd: "/playnow", args: "<song or url>", desc: "Queue and jump to track immediately" },
  { cmd: "/search", args: "<query>", desc: "Search across YouTube, Spotify/Catalog & Audius" },
  { cmd: "/skip", args: "", desc: "Skip to the next track in queue" },
  { cmd: "/prev", args: "", desc: "Return to the previous track" },
  { cmd: "/np", args: "", desc: "Show Now Playing embed in Bot Chat" },
  { cmd: "/shuffle", args: "", desc: "Shuffle upcoming tracks in queue" },
  { cmd: "/loop", args: "[off|track|queue]", desc: "Cycle or set loop mode" },
  { cmd: "/lyrics", args: "[song]", desc: "Fetch synced or plain lyrics" },
  { cmd: "/autodj", args: "", desc: "Toggle Auto-DJ endless radio mode" },
  { cmd: "/volume", args: "<0-100>", desc: "Set room playback volume" },
  { cmd: "/clear", args: "", desc: "Clear all tracks from queue" },
  { cmd: "/help", args: "", desc: "Print bot commands in Bot Chat" },
];

interface CommandInputProps {
  value: string;
  onChange: (val: string) => void;
  onSubmit: (raw: string) => void;
  loading?: boolean;
  roomName: string;
}

export function CommandInput({
  value,
  onChange,
  onSubmit,
  loading = false,
  roomName,
}: CommandInputProps) {
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const trimmed = value.trim();
  const isSlash = trimmed.startsWith("/") || trimmed.startsWith("!");
  const linkHint = detectLinkHint(trimmed);

  const matchingCommands = isSlash
    ? SLASH_COMMANDS.filter((c) => {
        const typed = trimmed.toLowerCase().replace(/^!/, "/").split(/\s+/)[0];
        return c.cmd.startsWith(typed) && !trimmed.includes(" ");
      })
    : [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed || loading) return;
    onSubmit(trimmed);
  };

  return (
    <div className="relative">
      <form
        onSubmit={handleSubmit}
        className={`flex items-center gap-2.5 rounded-2xl border bg-[#11141D] px-3.5 py-2.5 transition-all ${
          focused
            ? "border-[#5865F2] shadow-[0_0_0_3px_rgba(88,101,242,0.18)]"
            : "border-white/10 hover:border-white/20"
        }`}
      >
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#5865F2]/15 text-[#7984F8]">
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : isSlash ? (
            <Terminal className="h-4 w-4" />
          ) : (
            <Search className="h-4 w-4" />
          )}
        </div>

        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 160)}
          placeholder={`Search internet music or run /play in ${roomName} (paste YT or Spotify links)...`}
          className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
        />

        {linkHint && (
          <span className="hidden shrink-0 items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-1 text-[11px] font-medium text-emerald-300 sm:inline-flex">
            <Sparkles className="h-3 w-3" />
            {linkHint}
          </span>
        )}

        <button
          type="submit"
          disabled={!trimmed || loading}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#5865F2] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#4752C4] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isSlash ? "Run" : "Find"}
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </form>

      {focused && matchingCommands.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden rounded-2xl border border-white/10 bg-[#151924] p-1.5 shadow-2xl">
          <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            PulseBot Slash Commands
          </div>
          <div className="max-h-64 overflow-y-auto">
            {matchingCommands.map((item) => (
              <button
                key={item.cmd}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  const nextVal = item.args ? `${item.cmd} ` : item.cmd;
                  onChange(nextVal);
                  if (!item.args) {
                    onSubmit(item.cmd);
                  } else {
                    inputRef.current?.focus();
                  }
                }}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left transition hover:bg-white/6"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[#7984F8]">
                    {item.cmd}
                  </span>
                  {item.args && (
                    <span className="font-mono text-[11px] text-slate-400">
                      {item.args}
                    </span>
                  )}
                </div>
                <span className="text-xs text-slate-400">{item.desc}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
