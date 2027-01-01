import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
} from "drizzle-orm/pg-core";

export const rooms = pgTable("rooms", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  currentIndex: integer("current_index").notNull().default(0),
  loopMode: text("loop_mode").notNull().default("off"), // 'off' | 'track' | 'queue'
  shuffle: boolean("shuffle").notNull().default(false),
  autoDj: boolean("auto_dj").notNull().default(true),
  volume: integer("volume").notNull().default(80),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const queueItems = pgTable("queue_items", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id")
    .notNull()
    .references(() => rooms.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  source: text("source").notNull(), // 'youtube' | 'spotify' | 'deezer' | 'itunes' | 'audius'
  externalId: text("external_id").notNull(),
  youtubeVideoId: text("youtube_video_id"),
  title: text("title").notNull(),
  artist: text("artist").notNull(),
  album: text("album"),
  durationMs: integer("duration_ms"),
  thumbnailUrl: text("thumbnail_url"),
  previewUrl: text("preview_url"),
  sourceUrl: text("source_url").notNull(),
  requestedBy: text("requested_by").notNull().default("@listener"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const botLogs = pgTable("bot_logs", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id")
    .notNull()
    .references(() => rooms.id, { onDelete: "cascade" }),
  type: text("type").notNull(), // 'command' | 'bot' | 'error' | 'system'
  command: text("command"),
  title: text("title").notNull(),
  message: text("message").notNull(),
  metaJson: text("meta_json"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const playlists = pgTable("playlists", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  coverUrl: text("cover_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const playlistTracks = pgTable("playlist_tracks", {
  id: serial("id").primaryKey(),
  playlistId: integer("playlist_id")
    .notNull()
    .references(() => playlists.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  source: text("source").notNull(),
  externalId: text("external_id").notNull(),
  youtubeVideoId: text("youtube_video_id"),
  title: text("title").notNull(),
  artist: text("artist").notNull(),
  album: text("album"),
  durationMs: integer("duration_ms"),
  thumbnailUrl: text("thumbnail_url"),
  previewUrl: text("preview_url"),
  sourceUrl: text("source_url").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const recentSearches = pgTable("recent_searches", {
  id: serial("id").primaryKey(),
  query: text("query").notNull(),
  sourceFilter: text("source_filter").notNull().default("all"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
