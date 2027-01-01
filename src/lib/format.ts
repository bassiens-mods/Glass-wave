export function formatDuration(ms?: number | null): string {
  if (!ms || ms <= 0 || Number.isNaN(ms)) return "LIVE";
  const totalSec = Math.floor(ms / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function formatSeconds(sec?: number | null): string {
  if (sec === undefined || sec === null || Number.isNaN(sec) || sec < 0) {
    return "0:00";
  }
  const total = Math.floor(sec);
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function detectLinkHint(input: string): string | null {
  const s = input.trim();
  if (/open\.spotify\.com\/(intl-[a-z]+\/)?playlist/i.test(s)) return "Spotify Playlist Detected";
  if (/open\.spotify\.com\/(intl-[a-z]+\/)?album/i.test(s)) return "Spotify Album Detected";
  if (/open\.spotify\.com\/(intl-[a-z]+\/)?track/i.test(s) || /^spotify:track:/i.test(s)) {
    return "Spotify Track Detected (Bridges to Full YT Audio)";
  }
  if (/youtube\.com\/playlist\?list=/i.test(s)) return "YouTube Playlist Detected";
  if (/(youtube\.com\/watch|youtu\.be\/|music\.youtube\.com)/i.test(s)) return "YouTube Link Detected";
  return null;
}
