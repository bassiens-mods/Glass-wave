# PulseBot

A Discord-music-bot-style **internet music finder and multi-room jukebox**.

Search and play music from anywhere on the internet — YouTube, Spotify links,
Deezer, Apple Music, and Audius — with slash commands, persistent room queues,
Auto-DJ, and lyrics. All backed by **Next.js 16 + Drizzle ORM + PostgreSQL**.

---

## Features

| | |
|---|---|
| **Multi-source search** | YouTube (page metadata), Deezer, iTunes/Apple Music, Audius — queried concurrently |
| **Link resolvers** | Paste a Spotify track/album/playlist or YouTube video/playlist URL and it imports it |
| **Spotify → YouTube bridge** | Spotify/Catalog tracks are resolved to full-length YouTube audio automatically |
| **Discord-style rooms** | `#lofi-chill`, `#late-night-drives`, `#gaming-hype`, plus custom channels |
| **Slash commands** | `/play` `/playnow` `/search` `/skip` `/prev` `/np` `/shuffle` `/loop` `/lyrics` `/autodj` `/volume` `/clear` `/help` |
| **Bot Chat feed** | Rich command responses and track embeds, just like a Discord bot |
| **Auto-DJ** | When the queue runs out, it finds and queues a related track |
| **Lyrics** | Fetched from LRCLIB (`/lyrics`), or via the Lyrics tab |
| **Saved Crates** | Persist any queue or individual track to Postgres and reload it into any room |
| **Dual playback engine** | YouTube IFrame API (video or audio-only deck) + HTML5 Audio for Audius and 30s previews |

---

## Run it locally (Web)

Requires **Node 22+** and a running **PostgreSQL**.

```bash
# 1. Install
npm ci

# 2. Point at your database
cp .env.example .env
#    then edit DATABASE_URL

# 3. Create the tables (self-seeds rooms + a starter crate on first boot)
npx drizzle-kit push

# 4. Go
npm run dev
```

Open <http://localhost:3000>.

## Build as Desktop App (.EXE)

The project is configured with **Electron**. To create a standalone `.exe` for Windows:

```bash
# 1. Install dependencies
npm install

# 2. Build the website and the executable
npm run electron:build
```

The resulting `.exe` will be in the `dist/` folder.

> **Note:** You must run this command on a Windows machine to generate a `.exe`. If you run it on Mac, it creates a `.dmg`; on Linux, it creates an `.AppImage`.


The app is fully self-seeding — you don't need to insert anything by hand.

---

## Scripts

```bash
npm run dev          # dev server
npm run build        # production build
npm run start        # serve the production build
npm run lint         # eslint
npm run typecheck    # tsc --noEmit
npx drizzle-kit push # apply schema to DATABASE_URL
```

---

## How the pieces fit

```
src/
  app/
    page.tsx                       # loads rooms, queue, logs, crates from Postgres
    api/
      search/                      # GET  q= & source=  -> merged internet results
      resolve/                     # POST title/artist -> YouTube videoId (on demand)
      lyrics/                      # GET  artist & title -> LRCLIB lyrics
      rooms/                       # GET/POST list + create
        [slug]/                    # GET/PATCH/DELETE one room
          queue/                   # POST enqueue / PATCH move,remove,clear,shuffle,jump,next,prev
          command/                 # POST executes slash commands, returns bot log + client action
      playlists/                   # GET/POST list + create
        [id]/                      # POST addTrack, removeTrack, loadToRoom / DELETE
  lib/
    music-search.ts                # all external providers + URL/URI parsing + lyrics
    room-service.ts                # queue mutations, Auto-DJ, bot logging
    seed.ts                        # idempotent room + crate seeding
    format.ts                      # duration / link-detection helpers
  components/
    PulseDeck.tsx                  # the whole 3-column studio + player engine
    CommandInput.tsx               # omnibox with slash autocomplete
    TrackCard.tsx                  # search result row (play, queue, preview, save)
    BotFeed.tsx LyricsPanel.tsx SourceBadge.tsx EqualizerBars.tsx
  db/
    schema.ts                      # Drizzle table definitions
    index.ts                       # pool + drizzle client
```

**Tables:** `rooms`, `queue_items`, `bot_logs`, `playlists`, `playlist_tracks`, `recent_searches`

---

## Deploying

The app needs a real Postgres. Free options: **Neon**, **Supabase**, **Railway**.

1. Create a Postgres database and copy its connection string.
2. Set the repo secret `DATABASE_URL` to that string.
3. Push the schema once: `npx drizzle-kit push --url "$DATABASE_URL" --force`
4. Build and run `npm run start`.

Example with a `deploy.yml` triggered on push to `main`:

```yaml
# jobs: checkout -> npm ci -> drizzle-kit push --force -> npm run build -> npm run start
# with env:
#   DATABASE_URL: ${{ secrets.DATABASE_URL }}
```

> The app calls out to public APIs (iTunes, Deezer, Audius, YouTube, LRCLIB)
> at request time. Those need egress access — fine on any normal host, but
> blocked in some locked-down runners.

---

## CI

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every push:

```
npm ci → drizzle-kit push → next typegen → tsc --noEmit → next build
→ boots next start → curls /api/health, /, /api/rooms, /api/search
```

It starts its own throwaway Postgres as a service container, so it needs **no
secrets** and proves the app actually runs, not just that it compiles.

---

## Notes

- `.env` is gitignored. Only `.env.example` is committed.
- Spotify catalog results carry a 30-second preview; pressing **Play** bridges
  them to full-length YouTube audio. Audius streams play in full natively.
- Some YouTube uploads disable embedding. When that happens the player falls
  back to the preview stream and shows a notice.
