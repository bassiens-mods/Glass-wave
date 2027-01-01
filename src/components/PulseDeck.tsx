"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Bot,
  ChevronRight,
  Disc3,
  ExternalLink,
  FolderHeart,
  Hash,
  ListMusic,
  Loader2,
  Mic2,
  Music,
  Pause,
  Play,
  Plus,
  Radio,
  Repeat,
  Repeat1,
  Save,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Tv,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type {
  BotLogRecord,
  NormalizedTrack,
  PlaylistRecord,
  QueueItemRecord,
  RoomRecord,
  SearchResponse,
  SourceFilter,
} from "@/lib/types";
import { formatDuration, formatSeconds } from "@/lib/format";
import { CommandInput } from "./CommandInput";
import { TrackCard } from "./TrackCard";
import { SourceBadge } from "./SourceBadge";
import { EqualizerBars } from "./EqualizerBars";
import { BotFeed } from "./BotFeed";
import { LyricsPanel, type LyricsState } from "./LyricsPanel";

declare global {
  interface Window {
    YT?: {
      Player: new (
        elementId: string,
        options: {
          height?: string | number;
          width?: string | number;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YTPlayer }) => void;
            onStateChange?: (event: { data: number; target: YTPlayer }) => void;
            onError?: (event: { data: number }) => void;
          };
        }
      ) => YTPlayer;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayer {
  loadVideoById: (videoId: string) => void;
  cueVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface RecentSearchRow {
  id: number;
  query: string;
  sourceFilter: string;
  createdAt: string;
}

interface PulseDeckProps {
  initialRooms: RoomRecord[];
  initialRoomState: {
    room: RoomRecord;
    queue: QueueItemRecord[];
    logs: BotLogRecord[];
    recentSearches: RecentSearchRow[];
  };
  initialPlaylists: PlaylistRecord[];
}

const DISCOVERY_PRESETS = [
  { label: "Daft Punk", query: "Daft Punk Get Lucky" },
  { label: "Lofi Beats", query: "lofi hip hop chill beats" },
  { label: "Spotify Top Hits", query: "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M" },
  { label: "Nujabes", query: "Nujabes Feather" },
  { label: "Synthwave", query: "yt: synthwave night drive mix" },
  { label: "Audius Electronic", query: "audius: electronic" },
];

export function PulseDeck({
  initialRooms,
  initialRoomState,
  initialPlaylists,
}: PulseDeckProps) {
  const [rooms, setRooms] = useState<RoomRecord[]>(initialRooms);
  const [room, setRoom] = useState<RoomRecord>(initialRoomState.room);
  const [queue, setQueue] = useState<QueueItemRecord[]>(initialRoomState.queue);
  const [logs, setLogs] = useState<BotLogRecord[]>(initialRoomState.logs);
  const [recentSearches, setRecentSearches] = useState<RecentSearchRow[]>(
    initialRoomState.recentSearches
  );
  const [playlists, setPlaylists] = useState<PlaylistRecord[]>(initialPlaylists);

  // Command & Search UI
  const [commandInput, setCommandInput] = useState("");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [searching, setSearching] = useState(false);
  const [queueBusy, setQueueBusy] = useState(false);
  const [searchResponse, setSearchResponse] = useState<SearchResponse | null>(null);

  // Right Panel Tabs & Stage View
  const [rightTab, setRightTab] = useState<"queue" | "bot" | "lyrics">("queue");
  const [stageMode, setStageMode] = useState<"art" | "video">("art");
  const [lyrics, setLyrics] = useState<LyricsState>({ loading: false });

  // Sidebar Creation Forms
  const [showNewRoom, setShowNewRoom] = useState(false);
  const [newRoomName, setNewRoomName] = useState("");
  const [showNewPlaylist, setShowNewPlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [mobilePanel, setMobilePanel] = useState<"discover" | "queue" | "rooms">("discover");

  // Audio / YT Player State
  const [isPlaying, setIsPlaying] = useState(false);
  const [shouldAutoPlay, setShouldAutoPlay] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [volume, setVolume] = useState(initialRoomState.room.volume ?? 80);
  const [muted, setMuted] = useState(false);
  const [previewTrackKey, setPreviewTrackKey] = useState<string | null>(null);
  const [playerNotice, setPlayerNotice] = useState<string | null>(null);

  const ytPlayerRef = useRef<YTPlayer | null>(null);
  const ytReadyRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const loadedTrackSignatureRef = useRef<string | null>(null);

  // Refs for callbacks inside YT event listeners
  const roomRef = useRef(room);
  roomRef.current = room;
  const shouldAutoPlayRef = useRef(shouldAutoPlay);
  shouldAutoPlayRef.current = shouldAutoPlay;

  const currentTrack = useMemo(
    () => (queue.length > 0 ? queue[room.currentIndex] ?? queue[0] : null),
    [queue, room.currentIndex]
  );

  const currentTrackRef = useRef(currentTrack);
  currentTrackRef.current = currentTrack;

  const applyRoomState = useCallback(
    (data: {
      room: RoomRecord;
      queue: QueueItemRecord[];
      logs: BotLogRecord[];
      recentSearches?: RecentSearchRow[];
    }) => {
      if (!data?.room) return;
      setRoom(data.room);
      setQueue(data.queue || []);
      setLogs(data.logs || []);
      if (data.recentSearches) {
        setRecentSearches(data.recentSearches);
      }
    },
    []
  );

  const stopPreview = useCallback(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
    }
    setPreviewTrackKey(null);
  }, []);

  // Load room by slug
  const switchRoom = useCallback(
    async (slug: string) => {
      setQueueBusy(true);
      loadedTrackSignatureRef.current = null;
      setShouldAutoPlay(false);
      setIsPlaying(false);
      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(slug)}`);
        if (res.ok) {
          const data = await res.json();
          applyRoomState(data);
          setVolume(data.room.volume ?? 80);
        }
      } finally {
        setQueueBusy(false);
      }
    },
    [applyRoomState]
  );

  const advanceTrack = useCallback(
    async (direction: "next" | "prev") => {
      setQueueBusy(true);
      setShouldAutoPlay(true);
      try {
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(roomRef.current.slug)}/queue`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: direction }),
          }
        );
        if (res.ok) {
          const data = await res.json();
          applyRoomState(data);
        }
      } finally {
        setQueueBusy(false);
      }
    },
    [applyRoomState]
  );

  const handleTrackEnded = useCallback(() => {
    const activeRoom = roomRef.current;
    const track = currentTrackRef.current;
    if (!track) return;

    if (activeRoom.loopMode === "track") {
      setCurrentTimeSec(0);
      if (track.youtubeVideoId && ytPlayerRef.current && ytReadyRef.current) {
        ytPlayerRef.current.seekTo(0, true);
        ytPlayerRef.current.playVideo();
      } else if (audioRef.current) {
        audioRef.current.currentTime = 0;
        void audioRef.current.play();
      }
      return;
    }
    void advanceTrack("next");
  }, [advanceTrack]);

  // Initialize YouTube IFrame API once
  useEffect(() => {
    let cancelled = false;

    const initPlayer = () => {
      if (cancelled || ytPlayerRef.current || !window.YT?.Player) return;
      const el = document.getElementById("pulse-yt-player");
      if (!el) return;

      ytPlayerRef.current = new window.YT.Player("pulse-yt-player", {
        height: "100%",
        width: "100%",
        playerVars: {
          autoplay: 0,
          controls: 0,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          enablejsapi: 1,
        },
        events: {
          onReady: (ev) => {
            ytReadyRef.current = true;
            ev.target.setVolume(volume);
            const active = currentTrackRef.current;
            if (active?.youtubeVideoId) {
              loadedTrackSignatureRef.current = `${active.id}:${active.youtubeVideoId}`;
              if (shouldAutoPlayRef.current) {
                ev.target.loadVideoById(active.youtubeVideoId);
              } else {
                ev.target.cueVideoById(active.youtubeVideoId);
              }
            }
          },
          onStateChange: (ev) => {
            // 1 = PLAYING, 2 = PAUSED, 0 = ENDED, 3 = BUFFERING
            if (ev.data === 1) {
              setIsPlaying(true);
              setPlayerNotice(null);
              const d = ev.target.getDuration();
              if (d > 0) setDurationSec(d);
            } else if (ev.data === 2) {
              setIsPlaying(false);
            } else if (ev.data === 0) {
              setIsPlaying(false);
              handleTrackEnded();
            }
          },
          onError: () => {
            const active = currentTrackRef.current;
            // If embed is blocked, try HTML5 previewUrl fallback if available
            if (active?.previewUrl && audioRef.current) {
              setPlayerNotice("YouTube embed restricted by uploader — playing audio stream.");
              audioRef.current.src = active.previewUrl;
              void audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
            } else {
              setPlayerNotice("Track blocked external embed — skipping or open source link.");
              setIsPlaying(false);
            }
          },
        },
      });
    };

    if (window.YT?.Player) {
      initPlayer();
    } else {
      const existingScript = document.querySelector(
        'script[src="https://www.youtube.com/iframe_api"]'
      );
      if (!existingScript) {
        const tag = document.createElement("script");
        tag.src = "https://www.youtube.com/iframe_api";
        document.body.appendChild(tag);
      }
      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevReady?.();
        initPlayer();
      };
    }

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleTrackEnded]);

  // Sync currentTrack changes into YouTube Player or HTML5 Audio
  useEffect(() => {
    const syncTrack = async () => {
      if (!currentTrack) {
        loadedTrackSignatureRef.current = null;
        if (ytReadyRef.current && ytPlayerRef.current) {
          try {
            ytPlayerRef.current.stopVideo();
          } catch {
            // ignore
          }
        }
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.removeAttribute("src");
        }
        setIsPlaying(false);
        setCurrentTimeSec(0);
        setDurationSec(0);
        return;
      }

      // If track has no youtubeVideoId and isn't Audius, resolve it dynamically!
      let ytId = currentTrack.youtubeVideoId;
      if (!ytId && currentTrack.source !== "audius") {
        try {
          const res = await fetch("/api/resolve", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: currentTrack.title,
              artist: currentTrack.artist,
              queueItemId: currentTrack.id,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as { youtubeVideoId?: string };
            if (data.youtubeVideoId) {
              ytId = data.youtubeVideoId;
              setQueue((prev) =>
                prev.map((item) =>
                  item.id === currentTrack.id
                    ? { ...item, youtubeVideoId: ytId ?? null }
                    : item
                )
              );
            }
          }
        } catch {
          // fallback to previewUrl
        }
      }

      const sig = `${currentTrack.id}:${ytId || currentTrack.previewUrl || "none"}`;
      if (loadedTrackSignatureRef.current === sig) return;
      loadedTrackSignatureRef.current = sig;
      setCurrentTimeSec(0);
      setDurationSec(currentTrack.durationMs ? currentTrack.durationMs / 1000 : 0);
      setPlayerNotice(null);
      stopPreview();

      if (ytId && currentTrack.source !== "audius") {
        if (audioRef.current) {
          audioRef.current.pause();
        }
        if (ytReadyRef.current && ytPlayerRef.current) {
          if (shouldAutoPlayRef.current) {
            ytPlayerRef.current.loadVideoById(ytId);
          } else {
            ytPlayerRef.current.cueVideoById(ytId);
          }
        }
      } else if (currentTrack.previewUrl && audioRef.current) {
        if (ytReadyRef.current && ytPlayerRef.current) {
          try {
            ytPlayerRef.current.stopVideo();
          } catch {
            // ignore
          }
        }
        audioRef.current.src = currentTrack.previewUrl;
        audioRef.current.volume = muted ? 0 : volume / 100;
        if (shouldAutoPlayRef.current) {
          void audioRef.current
            .play()
            .then(() => setIsPlaying(true))
            .catch(() => setIsPlaying(false));
        }
      }
    };

    void syncTrack();
  }, [currentTrack, muted, stopPreview, volume]);

  // Poll YouTube player progress every 450ms when playing
  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => {
      if (
        currentTrack?.youtubeVideoId &&
        currentTrack.source !== "audius" &&
        ytPlayerRef.current &&
        ytReadyRef.current
      ) {
        try {
          const t = ytPlayerRef.current.getCurrentTime();
          const d = ytPlayerRef.current.getDuration();
          if (!Number.isNaN(t)) setCurrentTimeSec(t);
          if (d > 0) setDurationSec(d);
        } catch {
          // ignore
        }
      }
    }, 450);
    return () => clearInterval(timer);
  }, [isPlaying, currentTrack]);

  // Apply volume & mute changes to both engines
  useEffect(() => {
    const effectiveVol = muted ? 0 : volume;
    if (ytReadyRef.current && ytPlayerRef.current) {
      try {
        ytPlayerRef.current.setVolume(effectiveVol);
      } catch {
        // ignore
      }
    }
    if (audioRef.current) {
      audioRef.current.volume = effectiveVol / 100;
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.volume = effectiveVol / 100;
    }
  }, [volume, muted]);

  const togglePlayPause = useCallback(() => {
    if (!currentTrack) return;
    stopPreview();
    if (
      currentTrack.youtubeVideoId &&
      currentTrack.source !== "audius" &&
      ytPlayerRef.current &&
      ytReadyRef.current
    ) {
      if (isPlaying) {
        ytPlayerRef.current.pauseVideo();
        setShouldAutoPlay(false);
        setIsPlaying(false);
      } else {
        setShouldAutoPlay(true);
        ytPlayerRef.current.playVideo();
        setIsPlaying(true);
      }
      return;
    }

    if (audioRef.current && currentTrack.previewUrl) {
      if (isPlaying) {
        audioRef.current.pause();
        setShouldAutoPlay(false);
        setIsPlaying(false);
      } else {
        setShouldAutoPlay(true);
        void audioRef.current
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => {});
      }
    }
  }, [currentTrack, isPlaying, stopPreview]);

  const handleSeek = (sec: number) => {
    setCurrentTimeSec(sec);
    if (
      currentTrack?.youtubeVideoId &&
      currentTrack.source !== "audius" &&
      ytPlayerRef.current &&
      ytReadyRef.current
    ) {
      ytPlayerRef.current.seekTo(sec, true);
    } else if (audioRef.current) {
      audioRef.current.currentTime = sec;
    }
  };

  // Search internet music
  const runSearch = useCallback(
    async (query: string, filter: SourceFilter = sourceFilter) => {
      const q = query.trim();
      if (!q) return;
      setSearching(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(q)}&source=${encodeURIComponent(filter)}`
        );
        if (res.ok) {
          const data = (await res.json()) as SearchResponse;
          setSearchResponse(data);
        }
      } finally {
        setSearching(false);
      }
    },
    [sourceFilter]
  );

  // Fetch lyrics
  const fetchLyrics = useCallback(async (artist: string, title: string) => {
    setLyrics({ loading: true });
    setRightTab("lyrics");
    try {
      const res = await fetch(
        `/api/lyrics?artist=${encodeURIComponent(artist)}&title=${encodeURIComponent(title)}`
      );
      if (res.ok) {
        const data = await res.json();
        if (data.found && data.lyrics) {
          setLyrics({
            loading: false,
            trackName: data.lyrics.trackName,
            artistName: data.lyrics.artistName,
            plainLyrics: data.lyrics.plainLyrics || "Synced lyrics only available.",
          });
          return;
        }
      }
      setLyrics({
        loading: false,
        error: `No lyrics matched "${title}"`,
      });
    } catch {
      setLyrics({ loading: false, error: "Failed to reach lyrics service" });
    }
  }, []);

  // Submit Omnibox Command or Search
  const handleCommandSubmit = useCallback(
    async (raw: string) => {
      const trimmed = raw.trim();
      if (!trimmed) return;

      const isSlash = trimmed.startsWith("/") || trimmed.startsWith("!");
      if (!isSlash) {
        await runSearch(trimmed, sourceFilter);
        return;
      }

      setSearching(true);
      try {
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(room.slug)}/command`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ input: trimmed }),
          }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (data.state) {
          applyRoomState(data.state);
        }

        const action = data.clientAction;
        if (action?.type === "pause") {
          setShouldAutoPlay(false);
          if (ytReadyRef.current && ytPlayerRef.current) ytPlayerRef.current.pauseVideo();
          if (audioRef.current) audioRef.current.pause();
          setIsPlaying(false);
        } else if (action?.type === "resume") {
          setShouldAutoPlay(true);
          if (currentTrack?.youtubeVideoId && ytReadyRef.current && ytPlayerRef.current) {
            ytPlayerRef.current.playVideo();
          } else if (audioRef.current) {
            void audioRef.current.play();
          }
          setIsPlaying(true);
        } else if (action?.type === "play") {
          setShouldAutoPlay(true);
          if (action.searchRes) {
            setSearchResponse(action.searchRes);
          }
        } else if (action?.type === "search" && action.searchRes) {
          setSearchResponse(action.searchRes);
        } else if (action?.type === "volume" && typeof action.volume === "number") {
          setVolume(action.volume);
        } else if (action?.type === "lyrics") {
          setRightTab("lyrics");
          if (action.lyrics) {
            setLyrics({
              loading: false,
              trackName: action.lyrics.trackName,
              artistName: action.lyrics.artistName,
              plainLyrics: action.lyrics.plainLyrics,
            });
          } else {
            setLyrics({ loading: false, error: "No lyrics found for that track." });
          }
        } else {
          setRightTab("bot");
        }
        setCommandInput("");
      } finally {
        setSearching(false);
      }
    },
    [applyRoomState, currentTrack?.youtubeVideoId, room.slug, runSearch, sourceFilter]
  );

  // Enqueue single or multiple tracks
  const enqueueTracks = async (
    tracks: NormalizedTrack[],
    mode: "append" | "playNow" | "playNext" = "append"
  ) => {
    if (tracks.length === 0) return;
    setQueueBusy(true);
    if (mode === "playNow" || queue.length === 0) {
      setShouldAutoPlay(true);
    }
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(room.slug)}/queue`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tracks, mode }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        applyRoomState(data);
      }
    } finally {
      setQueueBusy(false);
    }
  };

  // Queue mutation action
  const mutateQueue = async (payload: Record<string, unknown>) => {
    setQueueBusy(true);
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(room.slug)}/queue`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      if (res.ok) {
        const data = await res.json();
        applyRoomState(data);
      }
    } finally {
      setQueueBusy(false);
    }
  };

  const updateRoomSetting = async (patch: Record<string, unknown>) => {
    const res = await fetch(`/api/rooms/${encodeURIComponent(room.slug)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = await res.json();
      applyRoomState(data);
    }
  };

  // Toggle 30s search preview
  const handleTogglePreview = (track: NormalizedTrack) => {
    if (!track.previewUrl || !previewAudioRef.current) return;
    const key = `${track.source}:${track.externalId}`;
    if (previewTrackKey === key) {
      stopPreview();
      return;
    }

    // Pause main playback so audio doesn't clash
    if (isPlaying) {
      togglePlayPause();
    }
    previewAudioRef.current.src = track.previewUrl;
    previewAudioRef.current.volume = muted ? 0 : volume / 100;
    void previewAudioRef.current
      .play()
      .then(() => setPreviewTrackKey(key))
      .catch(() => setPreviewTrackKey(null));
  };

  // Create new room
  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newRoomName.trim();
    if (!name) return;
    const res = await fetch("/api/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (res.ok) {
      const data = await res.json();
      setRooms(data.rooms);
      setNewRoomName("");
      setShowNewRoom(false);
      await switchRoom(data.room.slug);
    }
  };

  // Save current queue or create empty crate
  const handleCreatePlaylist = async (e: React.FormEvent, fromQueue = false) => {
    e.preventDefault();
    const name = newPlaylistName.trim();
    if (!name) return;
    const res = await fetch("/api/playlists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        fromRoomId: fromQueue ? room.id : undefined,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setPlaylists((prev) => [data.playlist, ...prev]);
      setNewPlaylistName("");
      setShowNewPlaylist(false);
    }
  };

  const handleSaveTrackToPlaylist = async (
    playlistId: number,
    track: NormalizedTrack
  ) => {
    const res = await fetch(`/api/playlists/${playlistId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "addTrack", track }),
    });
    if (res.ok) {
      const data = await res.json();
      setPlaylists((prev) =>
        prev.map((p) => (p.id === playlistId ? data.playlist : p))
      );
    }
  };

  const handleLoadPlaylist = async (playlistId: number, mode: "append" | "playNow") => {
    setQueueBusy(true);
    if (mode === "playNow") setShouldAutoPlay(true);
    try {
      const res = await fetch(`/api/playlists/${playlistId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "loadToRoom",
          roomSlug: room.slug,
          mode,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.state) applyRoomState(data.state);
      }
    } finally {
      setQueueBusy(false);
    }
  };

  const handleDeletePlaylist = async (playlistId: number) => {
    const res = await fetch(`/api/playlists/${playlistId}`, { method: "DELETE" });
    if (res.ok) {
      setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
    }
  };

  const cycleLoopMode = () => {
    const next =
      room.loopMode === "off"
        ? "queue"
        : room.loopMode === "queue"
          ? "track"
          : "off";
    void updateRoomSetting({ loopMode: next });
  };

  const effectiveDuration =
    durationSec > 0
      ? durationSec
      : currentTrack?.durationMs
        ? currentTrack.durationMs / 1000
        : 0;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#0B0D13] text-slate-100">
      {/* Hidden HTML5 Audio Elements */}
      <audio
        ref={audioRef}
        onTimeUpdate={(e) => setCurrentTimeSec(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          if (Number.isFinite(e.currentTarget.duration)) {
            setDurationSec(e.currentTarget.duration);
          }
        }}
        onEnded={handleTrackEnded}
        onPause={() => {
          if (currentTrack?.source === "audius" || !currentTrack?.youtubeVideoId) {
            setIsPlaying(false);
          }
        }}
        onPlay={() => setIsPlaying(true)}
      />
      <audio
        ref={previewAudioRef}
        onEnded={() => setPreviewTrackKey(null)}
      />

      {/* Mobile Top Nav Bar */}
      <header className="flex items-center justify-between border-b border-white/8 bg-[#10131C] px-3 py-2 lg:hidden">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#5865F2] text-white">
            <Bot className="h-4 w-4" />
          </div>
          <span className="text-sm font-bold">PulseBot</span>
          <span className="rounded-md bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] text-slate-300">
            {room.name}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {(["discover", "queue", "rooms"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setMobilePanel(tab)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize ${
                mobilePanel === tab
                  ? "bg-[#5865F2] text-white"
                  : "text-slate-400 hover:bg-white/5"
              }`}
            >
              {tab === "queue" ? `Queue (${queue.length})` : tab}
            </button>
          ))}
        </div>
      </header>

      {/* Main 3-Column Studio Deck */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT SIDEBAR: Rooms, Crates, Quick Commands */}
        <aside
          className={`${
            mobilePanel === "rooms" ? "flex w-full" : "hidden"
          } flex-col border-r border-white/8 bg-[#0E1119] lg:flex lg:w-64 lg:shrink-0`}
        >
          {/* Bot Header */}
          <div className="flex items-center justify-between border-b border-white/8 px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#5865F2] to-[#3B47D4] shadow-lg shadow-[#5865F2]/20">
                <Bot className="h-5 w-5 text-white" />
                <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#0E1119] bg-[#23A55A]" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold tracking-tight text-white">
                    PulseBot
                  </span>
                  <span className="rounded bg-[#5865F2]/25 px-1.5 py-[1px] text-[9px] font-bold uppercase text-[#9AA3FF]">
                    BOT
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">Internet Music Deck</p>
              </div>
            </div>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-3">
            {/* Voice / Music Rooms */}
            <div>
              <div className="mb-1.5 flex items-center justify-between px-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Music Channels
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewRoom((s) => !s)}
                  title="Create Music Channel"
                  className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              {showNewRoom && (
                <form onSubmit={handleCreateRoom} className="mb-2 flex gap-1.5 px-1">
                  <input
                    type="text"
                    value={newRoomName}
                    onChange={(e) => setNewRoomName(e.target.value)}
                    placeholder="chill-beats"
                    className="w-full rounded-lg border border-white/10 bg-[#151924] px-2.5 py-1 text-xs text-white placeholder:text-slate-500 focus:border-[#5865F2] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#5865F2] px-2.5 py-1 text-xs font-semibold text-white"
                  >
                    Add
                  </button>
                </form>
              )}

              <div className="space-y-0.5">
                {rooms.map((r) => {
                  const active = r.slug === room.slug;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        void switchRoom(r.slug);
                        setMobilePanel("discover");
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium transition ${
                        active
                          ? "bg-[#5865F2]/18 text-white"
                          : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Hash
                          className={`h-3.5 w-3.5 shrink-0 ${
                            active ? "text-[#7984F8]" : "text-slate-500"
                          }`}
                        />
                        <span className="truncate">{r.name.replace(/^#/, "")}</span>
                      </span>
                      {active && isPlaying && <EqualizerBars playing={isPlaying} />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Saved Crates / Playlists */}
            <div>
              <div className="mb-1.5 flex items-center justify-between px-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Saved Crates
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewPlaylist((s) => !s)}
                  title="New Crate"
                  className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              {showNewPlaylist && (
                <form
                  onSubmit={(e) => handleCreatePlaylist(e, queue.length > 0)}
                  className="mb-2 space-y-1.5 rounded-xl border border-white/10 bg-[#141824] p-2"
                >
                  <input
                    type="text"
                    value={newPlaylistName}
                    onChange={(e) => setNewPlaylistName(e.target.value)}
                    placeholder="Crate name..."
                    className="w-full rounded-lg border border-white/10 bg-[#0E1119] px-2.5 py-1 text-xs text-white placeholder:text-slate-500 focus:border-[#5865F2] focus:outline-none"
                  />
                  <div className="flex gap-1.5">
                    <button
                      type="submit"
                      className="flex-1 rounded-lg bg-[#5865F2] py-1 text-[11px] font-semibold text-white"
                    >
                      {queue.length > 0 ? "Save Queue" : "Create Empty"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNewPlaylist(false)}
                      className="rounded-lg border border-white/10 px-2 py-1 text-[11px] text-slate-400"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-1.5">
                {playlists.map((pl) => (
                  <div
                    key={pl.id}
                    className="group rounded-xl border border-white/[0.05] bg-[#131722] p-2 transition hover:border-white/12"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <FolderHeart className="h-3.5 w-3.5 shrink-0 text-[#3BE477]" />
                        <span className="truncate text-xs font-medium text-slate-200">
                          {pl.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeletePlaylist(pl.id)}
                        title="Delete Crate"
                        className="opacity-0 transition group-hover:opacity-100 text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between">
                      <span className="text-[10px] text-slate-500">
                        {pl.tracks.length} track(s)
                      </span>
                      {pl.tracks.length > 0 && (
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => void handleLoadPlaylist(pl.id, "playNow")}
                            className="rounded-md bg-[#5865F2]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#9AA3FF] hover:bg-[#5865F2] hover:text-white"
                          >
                            Play
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleLoadPlaylist(pl.id, "append")}
                            className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-white/15"
                          >
                            +Queue
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick Bot Commands */}
            <div>
              <div className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Bot Commands
              </div>
              <div className="flex flex-wrap gap-1.5 px-1">
                {[
                  { label: "/np", run: true },
                  { label: "/skip", run: true },
                  { label: "/shuffle", run: true },
                  { label: "/loop", run: true },
                  { label: "/lyrics", run: true },
                  { label: "/autodj", run: true },
                  { label: "/help", run: true },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => void handleCommandSubmit(item.label)}
                    className="rounded-lg border border-white/8 bg-white/[0.03] px-2 py-1 font-mono text-[11px] text-slate-300 transition hover:border-[#5865F2]/50 hover:bg-[#5865F2]/15 hover:text-white"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </aside>

        {/* CENTER STAGE: Command Bar + Internet Music Discovery */}
        <main
          className={`${
            mobilePanel === "discover" ? "flex" : "hidden"
          } min-w-0 flex-1 flex-col overflow-hidden lg:flex`}
        >
          {/* Top Channel Banner + Omnibox */}
          <div className="border-b border-white/8 bg-[#0D1017] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-white">
                    {room.name}
                  </span>
                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    Connected
                  </span>
                  {room.autoDj && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#5865F2]/30 bg-[#5865F2]/15 px-2 py-0.5 text-[10px] font-semibold text-[#9AA3FF]">
                      <Radio className="h-2.5 w-2.5" /> Auto-DJ
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  {room.description}
                </p>
              </div>

              {/* Source Filter Pills */}
              <div className="flex items-center rounded-xl border border-white/8 bg-[#121621] p-1">
                {(
                  [
                    { id: "all", label: "All Internet" },
                    { id: "youtube", label: "YouTube" },
                    { id: "catalog", label: "Spotify / Catalog" },
                    { id: "audius", label: "Audius" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setSourceFilter(tab.id);
                      if (searchResponse?.query) {
                        void runSearch(searchResponse.query, tab.id);
                      }
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      sourceFilter === tab.id
                        ? "bg-[#5865F2] text-white"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <CommandInput
              value={commandInput}
              onChange={setCommandInput}
              onSubmit={(raw) => void handleCommandSubmit(raw)}
              loading={searching}
              roomName={room.name}
            />

            {/* Quick Discovery Presets + Recent Searches */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                <Sparkles className="h-3 w-3 text-[#7984F8]" /> Try:
              </span>
              {DISCOVERY_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setCommandInput(preset.query);
                    void runSearch(preset.query, sourceFilter);
                  }}
                  className="rounded-full border border-white/8 bg-white/[0.03] px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-[#5865F2]/40 hover:bg-[#5865F2]/15 hover:text-white"
                >
                  {preset.label}
                </button>
              ))}
              {recentSearches.slice(0, 4).map((rs) => (
                <button
                  key={rs.id}
                  type="button"
                  onClick={() => {
                    setCommandInput(rs.query);
                    void runSearch(rs.query, sourceFilter);
                  }}
                  className="hidden rounded-full border border-white/[0.06] bg-white/[0.02] px-2.5 py-1 text-[11px] text-slate-400 transition hover:text-white xl:inline-flex"
                >
                  ↺ {rs.query.slice(0, 26)}
                </button>
              ))}
            </div>
          </div>

          {/* Search Results / Welcome Discovery */}
          <div className="flex-1 overflow-y-auto p-4">
            {searching ? (
              <div className="flex flex-col items-center justify-center py-20 text-slate-400">
                <Loader2 className="h-8 w-8 animate-spin text-[#5865F2]" />
                <p className="mt-3 text-sm font-medium text-slate-200">
                  Searching YouTube, Spotify links, Deezer, iTunes & Audius...
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Resolving playable streams and metadata
                </p>
              </div>
            ) : searchResponse ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      {searchResponse.collectionTitle
                        ? searchResponse.collectionTitle
                        : `Results for "${searchResponse.query}"`}
                    </h2>
                    <p className="text-xs text-slate-400">
                      {searchResponse.results.length} track(s) found across the internet
                    </p>
                  </div>

                  {searchResponse.results.length > 1 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void enqueueTracks(searchResponse.results, "playNow")
                        }
                        disabled={queueBusy}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#5865F2] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#4752C4]"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        Play All ({searchResponse.results.length})
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void enqueueTracks(searchResponse.results, "append")
                        }
                        disabled={queueBusy}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Queue All
                      </button>
                    </div>
                  )}
                </div>

                {searchResponse.results.length === 0 ? (
                  <div className="rounded-2xl border border-white/8 bg-[#11141D] p-10 text-center">
                    <Music className="mx-auto h-8 w-8 text-slate-500" />
                    <p className="mt-3 text-sm font-medium text-slate-200">
                      No tracks matched &ldquo;{searchResponse.query}&rdquo;
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Try a broader artist/title or paste a direct YouTube or Spotify URL.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {searchResponse.results.map((track) => (
                      <TrackCard
                        key={`${track.source}:${track.externalId}`}
                        track={track}
                        onPlayNow={(t) => void enqueueTracks([t], "playNow")}
                        onQueue={(t) => void enqueueTracks([t], "append")}
                        onTogglePreview={handleTogglePreview}
                        isPreviewing={
                          previewTrackKey === `${track.source}:${track.externalId}`
                        }
                        playlists={playlists}
                        onSaveToPlaylist={handleSaveTrackToPlaylist}
                        busy={queueBusy}
                      />
                    ))}
                  </div>
                )}
              </div>
            ) : (
              /* Empty State Hero / Quick Guide */
              <div className="mx-auto max-w-2xl py-6">
                <div className="rounded-3xl border border-white/8 bg-gradient-to-br from-[#141825] via-[#11141D] to-[#0E1118] p-6 shadow-2xl">
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#5865F2]/30 bg-[#5865F2]/12 px-3 py-1 text-xs font-medium text-[#9AA3FF]">
                    <Bot className="h-3.5 w-3.5" />
                    Discord Music Bot Experience — Right in Your Browser
                  </div>
                  <h1 className="mt-4 text-2xl font-bold tracking-tight text-white">
                    Find &amp; play music from anywhere on the internet
                  </h1>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">
                    Search any song, paste a <span className="text-[#3BE477]">Spotify track/playlist/album link</span> or{" "}
                    <span className="text-[#FF5577]">YouTube video/playlist</span>, or run slash commands like{" "}
                    <span className="font-mono text-[#9AA3FF]">/play</span> and{" "}
                    <span className="font-mono text-[#9AA3FF]">/lyrics</span>. Spotify links automatically bridge to full-length YouTube audio!
                  </p>

                  <div className="mt-6 grid gap-3 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => {
                        const q = "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M";
                        setCommandInput(q);
                        void runSearch(q, "all");
                      }}
                      className="group rounded-2xl border border-white/8 bg-white/[0.03] p-3.5 text-left transition hover:border-[#1DB954]/40 hover:bg-[#1DB954]/10"
                    >
                      <div className="flex items-center justify-between">
                        <SourceBadge source="spotify" />
                        <ChevronRight className="h-4 w-4 text-slate-500 group-hover:text-white" />
                      </div>
                      <div className="mt-2.5 text-xs font-semibold text-white">
                        Import Spotify Playlist
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        Pull Today&apos;s Top Hits &amp; bridge to YT
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const q = "yt: tame impala let it happen";
                        setCommandInput(q);
                        void runSearch(q, "youtube");
                      }}
                      className="group rounded-2xl border border-white/8 bg-white/[0.03] p-3.5 text-left transition hover:border-[#FF0033]/40 hover:bg-[#FF0033]/10"
                    >
                      <div className="flex items-center justify-between">
                        <SourceBadge source="youtube" />
                        <ChevronRight className="h-4 w-4 text-slate-500 group-hover:text-white" />
                      </div>
                      <div className="mt-2.5 text-xs font-semibold text-white">
                        Search YouTube
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        Full tracks, live sets, &amp; mixes
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const q = "audius: lofi chill";
                        setCommandInput(q);
                        void runSearch(q, "audius");
                      }}
                      className="group rounded-2xl border border-white/8 bg-white/[0.03] p-3.5 text-left transition hover:border-[#CC0FE0]/40 hover:bg-[#CC0FE0]/10"
                    >
                      <div className="flex items-center justify-between">
                        <SourceBadge source="audius" />
                        <ChevronRight className="h-4 w-4 text-slate-500 group-hover:text-white" />
                      </div>
                      <div className="mt-2.5 text-xs font-semibold text-white">
                        Stream Audius Indie
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        Direct full-length MP3 streams
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>

        {/* RIGHT DOCK: Persistent Player Stage + Queue / Bot Chat / Lyrics */}
        <aside
          className={`${
            mobilePanel === "queue" ? "flex w-full" : "hidden"
          } flex-col border-l border-white/8 bg-[#0E1119] lg:flex lg:w-96 lg:shrink-0`}
        >
          {/* Persistent Stage Card (always keeps #pulse-yt-player mounted!) */}
          <div className="border-b border-white/8 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <Disc3
                  className={`h-3.5 w-3.5 text-[#7984F8] ${
                    isPlaying ? "animate-spin" : ""
                  }`}
                />
                Stage Deck
              </span>
              <div className="flex items-center gap-1 rounded-lg border border-white/8 bg-[#141824] p-0.5">
                <button
                  type="button"
                  onClick={() => setStageMode("art")}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                    stageMode === "art"
                      ? "bg-[#5865F2] text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  Audio Deck
                </button>
                <button
                  type="button"
                  onClick={() => setStageMode("video")}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                    stageMode === "video"
                      ? "bg-[#5865F2] text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <Tv className="h-3 w-3" /> Video
                </button>
              </div>
            </div>

            <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-[#07090E]">
              {/* Always-mounted YouTube IFrame Target */}
              <div
                className={`absolute inset-0 transition-opacity duration-200 ${
                  stageMode === "video" &&
                  currentTrack?.youtubeVideoId &&
                  currentTrack.source !== "audius"
                    ? "opacity-100"
                    : "pointer-events-none opacity-0"
                }`}
              >
                <div id="pulse-yt-player" className="h-full w-full" />
              </div>

              {/* Clean Album Art Audio-Bot Overlay */}
              {(stageMode === "art" ||
                !currentTrack?.youtubeVideoId ||
                currentTrack.source === "audius") && (
                <div className="relative z-10 flex h-full w-full flex-col justify-between p-3.5">
                  {currentTrack?.thumbnailUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={currentTrack.thumbnailUrl}
                      alt=""
                      className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-20 blur-xl"
                    />
                  )}
                  <div className="relative flex items-center justify-between">
                    {currentTrack ? (
                      <SourceBadge source={currentTrack.source} />
                    ) : (
                      <span className="text-[11px] text-slate-500">Idle</span>
                    )}
                    {currentTrack && (
                      <a
                        href={currentTrack.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full bg-black/40 px-2 py-0.5 text-[10px] text-slate-300 hover:text-white"
                      >
                        Open <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    )}
                  </div>

                  {currentTrack ? (
                    <div className="relative flex items-center gap-3">
                      {currentTrack.thumbnailUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={currentTrack.thumbnailUrl}
                          alt={currentTrack.title}
                          className="h-16 w-16 shrink-0 rounded-xl object-cover shadow-xl"
                        />
                      ) : (
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-white/10">
                          <Music className="h-6 w-6 text-slate-400" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-white">
                          {currentTrack.title}
                        </p>
                        <p className="truncate text-xs text-slate-300">
                          {currentTrack.artist}
                        </p>
                        <p className="mt-1 text-[10px] text-slate-400">
                          Requested by {currentTrack.requestedBy}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="relative flex flex-1 items-center justify-center text-xs text-slate-500">
                      Queue a track to fire up the deck
                    </div>
                  )}
                </div>
              )}
            </div>

            {playerNotice && (
              <div className="mt-2 flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                <span className="truncate">{playerNotice}</span>
                <button
                  type="button"
                  onClick={() => setPlayerNotice(null)}
                  className="ml-2 text-amber-300 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>

          {/* Right Panel Tabs */}
          <div className="flex border-b border-white/8 px-3 pt-2">
            {(
              [
                { id: "queue", label: `Queue (${queue.length})`, icon: ListMusic },
                { id: "bot", label: "Bot Chat", icon: Bot },
                { id: "lyrics", label: "Lyrics", icon: Mic2 },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = rightTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setRightTab(t.id)}
                  className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 pb-2.5 text-xs font-semibold transition ${
                    active
                      ? "border-[#5865F2] text-white"
                      : "border-transparent text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Right Panel Body */}
          <div className="flex-1 overflow-y-auto">
            {rightTab === "queue" && (
              <div className="p-3">
                {/* Queue Toolbar */}
                {queue.length > 0 && (
                  <div className="mb-2.5 flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => void mutateQueue({ action: "shuffle" })}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/8 bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:bg-white/10"
                    >
                      <Shuffle className="h-3 w-3" /> Shuffle
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setShowNewPlaylist(true);
                          setNewPlaylistName(`${room.name.replace("#", "")} mix`);
                          setMobilePanel("rooms");
                        }}
                        title="Save current queue as crate"
                        className="inline-flex items-center gap-1 rounded-lg border border-white/8 bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:bg-white/10"
                      >
                        <Save className="h-3 w-3" /> Save
                      </button>
                      <button
                        type="button"
                        onClick={() => void mutateQueue({ action: "clear" })}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/20 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3 w-3" /> Clear
                      </button>
                    </div>
                  </div>
                )}

                {queue.length === 0 ? (
                  <div className="py-12 text-center">
                    <ListMusic className="mx-auto h-7 w-7 text-slate-500" />
                    <p className="mt-2 text-xs font-medium text-slate-300">
                      Queue is empty
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Search above or run <span className="font-mono">/play</span> to queue songs.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {queue.map((item, idx) => {
                      const active = idx === room.currentIndex;
                      return (
                        <div
                          key={item.id}
                          className={`group flex items-center gap-2.5 rounded-xl border p-2 transition ${
                            active
                              ? "border-[#5865F2]/50 bg-[#5865F2]/14"
                              : "border-white/[0.05] bg-[#131722] hover:border-white/12"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setShouldAutoPlay(true);
                              void mutateQueue({ action: "jump", index: idx });
                            }}
                            className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-slate-800"
                          >
                            {item.thumbnailUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.thumbnailUrl}
                                alt={item.title}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Music className="m-auto h-4 w-4 text-slate-500" />
                            )}
                            {active && (
                              <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                                <EqualizerBars playing={isPlaying} />
                              </div>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setShouldAutoPlay(true);
                              void mutateQueue({ action: "jump", index: idx });
                            }}
                            className="min-w-0 flex-1 text-left"
                          >
                            <p
                              className={`truncate text-xs font-semibold ${
                                active ? "text-white" : "text-slate-200"
                              }`}
                            >
                              {item.title}
                            </p>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
                              <span className="truncate">{item.artist}</span>
                              <span>•</span>
                              <span className="font-mono">
                                {formatDuration(item.durationMs)}
                              </span>
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-0.5 opacity-70 group-hover:opacity-100">
                            <button
                              type="button"
                              onClick={() =>
                                void mutateQueue({
                                  action: "move",
                                  itemId: item.id,
                                  direction: "up",
                                })
                              }
                              disabled={idx === 0}
                              className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white disabled:opacity-25"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void mutateQueue({
                                  action: "move",
                                  itemId: item.id,
                                  direction: "down",
                                })
                              }
                              disabled={idx === queue.length - 1}
                              className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white disabled:opacity-25"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void mutateQueue({
                                  action: "remove",
                                  itemId: item.id,
                                })
                              }
                              className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {rightTab === "bot" && <BotFeed logs={logs} />}

            {rightTab === "lyrics" && (
              <LyricsPanel
                lyrics={lyrics}
                hasCurrentTrack={Boolean(currentTrack)}
                onFetchCurrent={() => {
                  if (currentTrack) {
                    void fetchLyrics(currentTrack.artist, currentTrack.title);
                  }
                }}
              />
            )}
          </div>
        </aside>
      </div>

      {/* PERSISTENT BOTTOM PLAYER DECK */}
      <footer className="border-t border-white/10 bg-[#0F121B]/95 px-4 py-2.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
          {/* Now Playing Track Info */}
          <div className="flex min-w-0 flex-1 items-center gap-3 sm:max-w-xs">
            {currentTrack?.thumbnailUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={currentTrack.thumbnailUrl}
                alt={currentTrack.title}
                className="h-11 w-11 shrink-0 rounded-xl object-cover shadow-md"
              />
            ) : (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-slate-500">
                <Music className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate text-xs font-semibold text-white">
                  {currentTrack ? currentTrack.title : "Nothing playing"}
                </p>
                {isPlaying && <EqualizerBars playing />}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                <span className="truncate">
                  {currentTrack ? currentTrack.artist : "Run /play to start"}
                </span>
                {currentTrack && <SourceBadge source={currentTrack.source} compact />}
              </div>
            </div>
          </div>

          {/* Center Transport + Seek Bar */}
          <div className="flex w-full flex-col items-center gap-1.5 sm:max-w-lg sm:flex-1">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => void updateRoomSetting({ shuffle: !room.shuffle })}
                title="Shuffle"
                className={`rounded-lg p-1.5 transition ${
                  room.shuffle
                    ? "text-[#3BE477]"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Shuffle className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => void advanceTrack("prev")}
                disabled={!currentTrack || queueBusy}
                title="Previous Track"
                className="rounded-lg p-1.5 text-slate-300 transition hover:text-white disabled:opacity-35"
              >
                <SkipBack className="h-4 w-4 fill-current" />
              </button>

              <button
                type="button"
                onClick={togglePlayPause}
                disabled={!currentTrack}
                title={isPlaying ? "Pause" : "Play"}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-950 shadow-md transition hover:scale-105 disabled:opacity-40"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={() => void advanceTrack("next")}
                disabled={!currentTrack || queueBusy}
                title="Skip Track"
                className="rounded-lg p-1.5 text-slate-300 transition hover:text-white disabled:opacity-35"
              >
                <SkipForward className="h-4 w-4 fill-current" />
              </button>

              <button
                type="button"
                onClick={cycleLoopMode}
                title={`Loop: ${room.loopMode}`}
                className={`rounded-lg p-1.5 transition ${
                  room.loopMode !== "off"
                    ? "text-[#7984F8]"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {room.loopMode === "track" ? (
                  <Repeat1 className="h-4 w-4" />
                ) : (
                  <Repeat className="h-4 w-4" />
                )}
              </button>
            </div>

            <div className="flex w-full items-center gap-2">
              <span className="w-9 text-right font-mono text-[10px] text-slate-400">
                {formatSeconds(currentTimeSec)}
              </span>
              <input
                type="range"
                min={0}
                max={effectiveDuration > 0 ? effectiveDuration : 100}
                value={
                  effectiveDuration > 0
                    ? Math.min(currentTimeSec, effectiveDuration)
                    : 0
                }
                disabled={!currentTrack || effectiveDuration <= 0}
                onChange={(e) => handleSeek(Number(e.target.value))}
                className="h-1 flex-1 cursor-pointer accent-[#5865F2] disabled:cursor-default"
              />
              <span className="w-9 font-mono text-[10px] text-slate-400">
                {effectiveDuration > 0 ? formatSeconds(effectiveDuration) : "LIVE"}
              </span>
            </div>
          </div>

          {/* Right Utilities: Lyrics, Auto-DJ, Volume */}
          <div className="hidden items-center gap-2.5 md:flex">
            <button
              type="button"
              onClick={() => {
                if (currentTrack) {
                  void fetchLyrics(currentTrack.artist, currentTrack.title);
                } else {
                  setRightTab("lyrics");
                }
              }}
              title="Lyrics"
              className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                rightTab === "lyrics"
                  ? "border-[#5865F2]/60 bg-[#5865F2]/20 text-white"
                  : "border-white/8 bg-white/[0.03] text-slate-400 hover:text-white"
              }`}
            >
              Lyrics
            </button>

            <button
              type="button"
              onClick={() => void updateRoomSetting({ autoDj: !room.autoDj })}
              title="Toggle Auto-DJ endless radio"
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                room.autoDj
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-white/8 bg-white/[0.03] text-slate-400 hover:text-white"
              }`}
            >
              <Radio className="h-3 w-3" />
              Auto-DJ
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="text-slate-400 hover:text-white"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setMuted(false);
                  setVolume(v);
                }}
                onMouseUp={() => void updateRoomSetting({ volume })}
                onTouchEnd={() => void updateRoomSetting({ volume })}
                className="h-1 w-20 cursor-pointer accent-[#5865F2]"
              />
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
