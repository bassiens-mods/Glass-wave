"use client";

export function EqualizerBars({ playing = true }: { playing?: boolean }) {
  return (
    <span className="inline-flex h-3.5 items-end gap-[2px]" aria-hidden="true">
      <span
        className={`w-[3px] origin-bottom rounded-full bg-[#5865F2] ${
          playing ? "h-3.5 animate-eq-1" : "h-1.5 opacity-60"
        }`}
      />
      <span
        className={`w-[3px] origin-bottom rounded-full bg-[#3BE477] ${
          playing ? "h-3.5 animate-eq-2" : "h-2 opacity-60"
        }`}
      />
      <span
        className={`w-[3px] origin-bottom rounded-full bg-[#5865F2] ${
          playing ? "h-3.5 animate-eq-3" : "h-1 opacity-60"
        }`}
      />
    </span>
  );
}
