# MangaDB

A self-hosted manga library server with a web UI and OPDS feed support.

[中文说明](README.zh.md)

## Features

- Browse and manage your manga collection through a web interface
- Reading progress, completion and history sync across devices, with offline progress saves and automatic retries on reconnect
- Manga and tag favorites sync across devices. The manga and tag lists can show only favorites.
- Horizontal and vertical paging, two-page spreads and continuous scrolling
- Tag-based organization with customizable tag types; inline tag editing on the detail page
- Batch operations: set publish date or add a tag across all mangas in a tag
- **Bulk import**: drag-and-drop ZIP/CBZ archives or image folders; filenames are auto-parsed for title, group, artist, event, parody, publish date, and tags
- OPDS v1.2 catalog feed for compatibility with e-reader apps (e.g. KOReader, Moon+ Reader, Chunky, Panels); built-in setup guide under the user menu
- Download manga as CBZ (ZIP) archives through OPDS
- User authentication with admin/user roles and a first-time setup wizard
- Admin login log: view login history with username, IP, user agent, and result
- [Installable PWA](#install-the-pwa) for mobile devices
- Mobile-responsive UI with bottom tab navigation
- Multilingual UI: Simplified Chinese, Traditional Chinese, Japanese, English
- Docker support with images published to GitHub Container Registry

## Tech Stack

- **Backend**: Node.js, Express 5, TypeScript, Prisma ORM
- **Database**: PostgreSQL
- **Frontend**: React 18, Ant Design, Vite
- **Container**: Docker, published to GitHub Container Registry

## Prerequisites

- Node.js 20+
- PostgreSQL

## Getting Started

```bash
# Install dependencies
npm install
cd web && npm install && cd ..

# Configure environment
cp .env.example .env
# Edit .env with your DATABASE_URL, PORT, and DATA_DIR

# Run database migrations
npx prisma migrate dev

# Start backend (dev mode with hot reload)
npm run dev

# Start frontend (in a separate terminal)
npm run web:dev
```

During development, open `http://localhost:5173`. Vite forwards API requests to `http://localhost:3000`. On first launch you will be redirected to a setup page to create the initial admin account.

## Manga favorite folders

Open **Favorite folders** in the manga library to create, rename or delete your folders. Select a folder name to browse its manga. Names must be unique within your account. The server records the creation and update times.

Select the star, choose one or more folders and save. Clear all selections to remove a favorite. Deleting a folder leaves the manga files and favorites in other folders intact. Changes to favorites and folders require a connection.

The database migration creates a private `Default` folder for each account with existing manga favorites and places its current favorites there. You can rename or delete this folder. Older clients use or create `Default` for new favorites and remove a manga from all folders when unfavoriting it. Tag favorites stay unchanged.

[Before](docs/favorites/web-before.png) · [After](docs/favorites/web-after.png) · [Manage folders](docs/favorites/web-manage.png) · [Select multiple folders](docs/favorites/web-picker.png)

## Reader settings

Tap the center of the page to show or hide the controls. Select the gear in the top bar to adjust the current book, or open **Reader settings** from the user menu to set defaults for new books.

- **Turn or jump to a page.** Tap the left or right edge for horizontal paging, or the top or bottom for vertical paging. You can also swipe. In all four modes, select a thumbnail, drag the slider or tap the page number to enter a destination. The info button shows book details and lets you return to the book or the original list.
- **Zoom.** Pinch to zoom from 1× to 4×. Double-tap to toggle 2× zoom, or choose 3× or Off in settings. Drag with one finger to pan. Tap **1:1** to reset. On a keyboard, use `+`, `-` and `0` to zoom in, zoom out and reset.
- **Controls and screen wake.** The controls hide after three seconds by default. You can change the delay to five seconds or disable auto-hide. Supported browsers can also keep the screen awake while you read.

- **Horizontal or vertical paging** supports single pages, two-page spreads and automatic pairing in landscape. Keep the first image separate for covers, or switch it off to pair pages 1 and 2. Use **Fit to screen** for the full image or **Fill screen** to crop it to the available space.
- **Page animation** offers None, Slide, Cover, Reveal and Fade. Slide at Standard speed (250 ms) is the default. Choose Fast (150 ms) or Slow (400 ms) to change the timing. Changing either setting previews the effect. Tap the sample to replay it. None hides the speed control and keeps your last speed. System reduced motion makes page changes instant.
- **Vertical or horizontal scrolling** lets you set the image width or height and the space between pages. In the web reader, a mouse wheel also moves the horizontal strip.
- For right-to-left manga, choose **Right to left** in either horizontal mode. Vertical paging always advances downwards and lets you choose the order within each pair.

The server syncs the original page number and whether you were paging or scrolling. The browser or installed PWA saves layout, direction and animation settings locally, so a desktop spread can reopen on the same page in single-page mode on your phone.

[Floating controls](docs/reader/web-controls.png) · [Controls hidden](docs/reader/web-reading.png) · [Reader settings](docs/reader/web-settings.png) · [Page animation and gestures](docs/reader/web-animation.png) · [Cover mid-turn](docs/reader/web-cover.png) · [Two-page view](docs/reader/web-spread.png)

## Install the PWA

MangaDB maintains one web client for desktop and mobile. You can use it in a browser or install it as a progressive web app (PWA). Open the deployed server’s **HTTPS** address on your device. The Docker image includes the PWA. When deploying from source, run `npm run build:all` and then `npm start`.

- **Android** — In [Chrome](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=en), tap **More → Install and create shortcut → Install** and follow the prompts.
- **iPhone and iPad** — In Safari, open the share menu and choose **Add to Home Screen**. On iPad, you may need to tap **View More** first. Enable **Open as Web App** if shown, then tap **Add**. [iPhone guide](https://support.apple.com/guide/iphone/iphea86e5236/ios) · [iPad guide](https://support.apple.com/guide/ipad/ipad8f1f7a29/ipados)

### Switching from the native app

MangaDB has stopped releasing native Android and iOS apps. Before uninstalling the old app, open it online and let it sync. Launch the PWA, sign in to **the same server with the same account**, and check your reading positions, completion status, history and favorites. The PWA cannot access unsynced changes, downloaded books or reader preferences stored in the old app.

### Offline use

The PWA saves reading progress locally and retries synchronization when the connection returns. Opening a manga or changing favorites or folders requires a connection. The PWA does not download entire books for offline reading. For a complete offline copy, use an [OPDS](#opds) reader to download a CBZ (ZIP) archive. The external reader manages the file.

When upgrading the server outside Docker, apply pending migrations with `npx prisma migrate deploy`. See [reading progress synchronization](docs/reading-progress.md) for conflict rules, API details and verification.

## Environment Variables

| Variable       | Default                                          | Description                            |
| -------------- | ------------------------------------------------ | -------------------------------------- |
| `DATABASE_URL` | `postgres://user:pass@localhost:5432/mangadb`    | PostgreSQL connection string           |
| `PORT`         | `3000`                                           | HTTP port the server listens on        |
| `DATA_DIR`     | `/data`                                          | Root directory where manga files live  |
| `JWT_SECRET`   | `change-this-secret`                             | Secret used to sign JWTs. Override in production. |
| `CORS_ORIGIN`  | _(unset)_                                        | Allowed CORS origin(s), comma-separated. Leave unset in production; set to `http://localhost:5173` for local development. |

## Data Directory

Manga image files are served directly from `DATA_DIR`. The `pages` field on each manga record stores the relative paths to page images within that directory.

### Large web imports

The web importer uses resumable upload sessions under `DATA_DIR/.uploads`, so archives larger than a reverse proxy's usual 1 MiB request limit do not need a larger Nginx body limit. ZIP/CBZ files and image folders are uploaded as 768 KiB chunks with four chunks in flight. Incomplete and failed sessions expire 24 hours after their last activity, while queued and processing sessions are recovered after a process restart instead of being expired. Each manga is limited to 10 GiB and 10,000 pages, and ZIP extraction is limited to 20 GiB. After all chunks arrive, import runs asynchronously and the page polls the session until it completes.

After a successful import, uploaded chunks and temporary extraction data are removed before the result is exposed. Once the web client receives that result, it acknowledges completion by deleting the server-side session; the success item remains on the current page until it is cleared or the user leaves. An unacknowledged success result has a 24-hour fallback lifetime. Expired sessions are hidden immediately and are physically removed at startup or by hourly maintenance. The **Clear done** action also deletes the corresponding server sessions, so cleared results do not return after a refresh.

The existing `POST /api/admin/import/upload` multipart endpoint remains available for older clients and keeps its original fields and response. It is synchronous and is still subject to the configured proxy request-size and timeout limits; new web uploads use the session endpoints instead. Failed sessions retain their source chunks until retry, cancellation, or expiry. Ensure `DATA_DIR` is persistent when running the application in a container.

## Docker

Pushing a `v*` tag runs the Docker-only release workflow and publishes the combined Web/API image to GitHub Container Registry for `linux/amd64`. Both the version tag and `latest` are updated:

```bash
git tag v0.5.0
git push origin v0.5.0
```

This produces `ghcr.io/wang-hz/mangadb:v0.5.0` and `ghcr.io/wang-hz/mangadb:latest`.

```bash
docker run -d \
  -e DATABASE_URL=postgres://user:pass@db:5432/mangadb \
  -e DATA_DIR=/data \
  -e JWT_SECRET=your-secret \
  -v /your/manga:/data \
  -p 3000:3000 \
  ghcr.io/wang-hz/mangadb:latest
```

The container automatically runs `prisma migrate deploy` on startup.

### Docker Compose example

```yaml
services:
  db:
    image: postgres:16-alpine
    restart: unless-stopped
    environment:
      POSTGRES_USER: manga
      POSTGRES_PASSWORD: manga
      POSTGRES_DB: mangadb
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U manga -d mangadb"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 10s

  app:
    image: ghcr.io/wang-hz/mangadb:latest
    restart: unless-stopped
    depends_on:
      db:
        condition: service_healthy
    environment:
      DATABASE_URL: postgres://manga:manga@db:5432/mangadb
      DATA_DIR: /data
      JWT_SECRET: your-secret
    volumes:
      - /your/manga:/data
    ports:
      - "3000:3000"

volumes:
  pgdata:
```

## OPDS

The OPDS v1.2 catalog is available at `/api/opds/v1.2/catalog`. It supports HTTP Basic Auth using your MangaDB username and password — no additional configuration required. A setup guide for common e-reader apps is available under the user menu → **OPDS Config**.

## Import Filename Convention

The import page auto-parses filenames using this pattern:

```
[YYYYMMDD] (Event) [Group (Artist)] Title｜Display Title (Parody) [tag1][tag2].zip
```

- `[YYYYMMDD]` or `[YYYY-MM]` → publish date
- `(Event)` → event tag
- `[Group (Artist)]` → group and artist tags; `[Author]` (no parens) → artist only
- `Title｜Display Title` → original and display title split on `｜`; single title used for both if no separator
- `(Parody)` trailing the title → parody tag
- `[tag]` → extra tags (tag type left blank, defaults to `other`)

All tag types are created automatically if they don't already exist.

## Deployment

For production or public-facing deployments:

- **Always place behind a reverse proxy** (e.g. Nginx, Caddy) that terminates TLS. Do not expose port 3000 directly to the internet.
- **Set a strong `JWT_SECRET`** — the default value `change-this-secret` is insecure.
- **Change the default database password** — do not use `manga`/`manga` from the example compose file.

## Building

```bash
# Build the installable web client and API
npm run build:all

# Backend only
npm run build

# Frontend only
npm run web:build
```

The API serves the built PWA from `web/dist/`.
