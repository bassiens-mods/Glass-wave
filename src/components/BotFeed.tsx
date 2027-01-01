"use client";

import { useEffect, useRef } from "react";
import { Bot, User, AlertCircle, ExternalLink } from "lucide-react";
import type { BotLogMeta, BotLogRecord } from "@/lib/types";
import { formatDuration } from "@/lib/format";
import { SourceBadge } from "./SourceBadge";

export function BotFeed({ logs }: { logs: BotLogRecord[] }) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs.length]);

  return (
    <div className="flex flex-col gap-3 p-3">
      {logs.map((log) => {
        let meta: BotLogMeta | null = null;
        if (log.metaJson) {
          try {
            meta = JSON.parse(log.metaJson) as BotLogMeta;
          } catch {
            meta = null;
          }
        }

        if (log.type === "command") {
          return (
            <div key={log.id} className="flex items-start gap-2.5">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-700/70 text-slate-200">
                <User className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-200">@you</span>
                  <span className="text-[10px] text-slate-500">
                    {new Date(log.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-xs text-[#9AA3FF]">{log.message}</p>
              </div>
            </div>
          );
        }

        const isError = log.type === "error";

        return (
          <div key={log.id} className="flex items-start gap-2.5">
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                isError
                  ? "bg-rose-500/20 text-rose-400"
                  : "bg-[#5865F2]/25 text-[#8A94FF]"
              }`}
            >
              {isError ? (
                <AlertCircle className="h-3.5 w-3.5" />
              ) : (
                <Bot className="h-3.5 w-3.5" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-white">PulseBot</span>
                <span className="rounded bg-[#5865F2] px-1 py-[1px] text-[9px] font-bold uppercase tracking-wider text-white">
                  APP
                </span>
                <span className="text-[10px] text-slate-500">
                  {new Date(log.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>

              <div
                className={`mt-1.5 rounded-xl border bg-[#151926] p-2.5 ${
                  isError
                    ? "border-l-[3px] border-white/8 border-l-rose-500"
                    : "border-l-[3px] border-white/8 border-l-[#5865F2]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white">
                      {log.title}
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
                      {log.message}
                    </p>
                    {meta && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {meta.source && <SourceBadge source={meta.source} />}
                        {meta.durationMs && (
                          <span className="font-mono text-[11px] text-slate-400">
                            {formatDuration(meta.durationMs)}
                          </span>
                        )}
                        {meta.sourceUrl && (
                          <a
                            href={meta.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-[#7984F8] hover:underline"
                          >
                            Source <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                  {meta?.thumbnailUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={meta.thumbnailUrl}
                      alt={meta.title || "Track"}
                      className="h-12 w-12 shrink-0 rounded-lg object-cover"
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}
