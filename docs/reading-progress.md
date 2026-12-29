# Reading progress synchronization

The browser and installed PWA synchronize reading positions, paged/scroll mode,
reading/completed state and recent-reading visibility for the same user on the
same MangaDB server. OPDS clients do not participate in this protocol.

Horizontal and vertical paging both send `paged`. Both continuous directions send
`scroll`. The web URL keeps `mode=flip` or `mode=scroll`. Direction, axis, pairing,
image size, spacing, page animation, speed, control timeout, double-tap zoom and
screen wake are local preferences. New books
start in the device's default mode unless an explicit route overrides it.

A turn to a two-page spread saves its first logical page, except that turning
to the final spread saves the final page and completes the book. Jumping to an
exact page, restoring progress, rotating the screen or changing the layout
preserves the source index, even when a second page appears beside it. From
the penultimate page in an already visible final pair, the next button can
still advance to the last page.

The reader records an accepted turn once, as soon as the destination is confirmed.
Closing the book or rotating the screen during the animation preserves that page.
Previewing an effect, dragging a page partway or cancelling a turn leaves the
saved position unchanged.

The [previous toolbar](reader/web-before.png), [floating controls](reader/web-controls.png)
and [unobstructed page](reader/web-reading.png) all show page 5 of the same test book.
Showing or hiding the controls leaves `pageIndex: 4` unchanged. The slider previews
a destination until release. Canceling a drag, panning a zoomed image or browsing
thumbnails leaves the saved page unchanged. Selecting a thumbnail or entering a
page number jumps directly to the source page and resets zoom.

## Upgrade

Apply pending migrations and build the API and PWA when deploying from source.

```bash
npx prisma migrate deploy
npm run prisma:generate
npm run build:all
```

The `reading_progress` table is owned by `(user_uuid, manga_uuid)`. Deleting a
user or manga cascades to its progress. No environment variables are added.
This release keeps the server records and the existing browser database format.
If you used the retired native app, [sync before switching](../README.md#switching-from-the-native-app).
The PWA cannot import unsynced records from another app's private storage.

## Synchronization and conflicts

The PWA saves local state and the latest pending change for each manga in one
IndexedDB transaction. Records are scoped to the server origin and account UUID.
Transactions serialize writes across tabs. Failed requests retain the queue for
retry, including after restart. Acknowledging that a manga no longer exists clears
its local entry if the pending operation ID still matches.
New local edits made during an upload cannot be cleared by that upload's response.

The PWA syncs at login, on focus, on reconnect, on reader entry and every 15
seconds while visible. It also attempts to sync when the reader closes or the
page goes into the background. Reader startup waits up to 1.2 seconds for sync
and then uses the available local position. Remote changes update the catalog,
details and history. An open reader keeps its position until the next visit.
Explicit page/mode URL parameters override saved progress. History shows up to
100 manga summaries. Older records remain available for continuation.

The winning operation is the one with the latest millisecond timestamp. Equal
timestamps use the lexically greater operation UUID. PostgreSQL performs the
comparison atomically. Upload arrival order and page distance do not determine
the winner, so backward reading and explicit rereads are supported. Devices use
server-time calibration for new operations. The client corrects queued timestamps
more than a minute ahead of the server clock. If disconnected devices have
inaccurate clocks, offline operations may appear out of order.

Marking unread stores a timestamped deletion tombstone rather than removing the
server row. Removing from recent preserves position/completion and stores the
visibility change. Reopening unhides the manga. Rereading resets position and
completion. Reaching the final page marks completion; a one-page reread remains
reading until a subsequent reading visit. Current page counts constrain restored
and submitted page indexes.

## API

All endpoints require the existing bearer-token or cookie authentication under
`/api/mangadb/reading-progress`. Ownership always comes from authentication, never
from a body/query user UUID. Web clients send `X-MangaDB-User` as an assertion;
a different authenticated user returns 403 before reading or writing any progress.
Responses use `Cache-Control: no-store` and vary on the assertion header. The
service worker leaves API requests to the browser. IndexedDB supplies offline
progress and the pending upload queue.

- `GET /`: query `limit` (1–100, default 100) and optional `after` manga UUID.
  Returns `{ items, next, serverTime }`, ordered by manga UUID, including tombstones.
- `GET /:uuid`: returns `{ item, serverTime }`; `item` is null if no progress exists.
- `POST /`: accepts `{ operations }` (1–100 entries) and returns
  `{ items, missing, serverTime }` with canonical winners and missing manga UUIDs.
  Partial success before an interrupted request is safe to retry with the same
  operation IDs. Invalid payloads return 400. Timestamps more than one minute
  ahead of server time return 409 with `serverTime` before writes begin.

An operation contains:

```ts
{
  mangaUuid: string
  pageIndex: number // zero-based integer
  mode: 'paged' | 'scroll'
  state: 'reading' | 'completed'
  hiddenFromRecent: boolean
  deleted: boolean
  updatedAt: string // ISO UTC timestamp with millisecond precision
  operationId: string // UUID, stable across retries
}
```

Canonical records also include `pageCount` and a `manga` summary with UUID, titles,
publication date, cover index and creation/update timestamps. A submitted operation
losing a conflict receives the existing winner; retries do not refresh its time.

## Verification

```bash
npm test
npm run typecheck
npm run build:all
```

Database/HTTP tests are skipped by the default suite and must run against a
separately migrated disposable PostgreSQL database:

```bash
PROGRESS_TEST_DATABASE_URL='postgresql://USER:PASSWORD@HOST:PORT/TEST_DB' npm run test:progress:integration
```

Coverage includes atomic concurrent writes, user isolation, authentication,
stale-tab assertions, repeated/out-of-order uploads, deletion tombstones, missing
manga, offline queue recreation, edits during upload, scrolling page selection
and URL overrides.

For browser acceptance, sign in to the same server and account in two isolated
browser contexts. Confirm that progress syncs in both directions. Check offline
progress changes followed by reconnection, immediate exit after rereading, tab
notifications and an account change while the service worker is active. On Android
and iOS, install the PWA and verify progress after backgrounding and reopening it.
