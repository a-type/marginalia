# Margins

Margins is a Bible reader with decentralized social commentary. Bible text is
loaded from USFM, and annotations, highlights, profiles, follows, and annotation
likes are stored as ATProto records. Likes are public and reference the annotation
URI and CID. Unliking deletes the like record.

## Development

The project uses Node.js 24 and the pnpm version pinned in the root
`package.json`. Copy `.env.example` to `.env`, set `HAPPYVIEW_SESSION_SECRET`
to at least 64 random characters, and set `HAPPYVIEW_TOKEN_ENCRYPTION_KEY` to a
base64-encoded 32-byte key. For example:

```sh
openssl rand -base64 48
openssl rand -base64 32
```

Margins uses HappyView v3. The provisioning command enables service-proxy routing, preserves the existing
proxy mode, and adds `com.atproto.repo.putRecord`, `com.atproto.repo.getRecord`,
and `com.atproto.repo.deleteRecord` to an allowlist when needed.
It stops with an error if the proxy policy explicitly blocks these methods.
If you already have a `.env`, set
`HAPPYVIEW_VERSION=3.0.0-beta.51`, then pull and restart HappyView before provisioning.
If provisioning reports HappyView v2, check that `HAPPYVIEW_BASE_URL` points to
the upgraded instance and that the old container has been recreated.
The v3 database upgrade is irreversible; back up any data you want to keep first:

```sh
docker compose pull happyview
docker compose up --build -d happyview annotation-indexer
```

Start HappyView and the Vite development server:

```sh
docker compose up --build -d happyview annotation-indexer
pnpm install
pnpm --filter @marginsbible/bible build
pnpm exec dotenv -e .env -- pnpm --filter @marginsbible/app dev
```

Open `http://127.0.0.1:7654`. Vite proxies `/api/*` to HappyView and rewrites
root-level `/xrpc/*` requests to HappyView's `/api/xrpc/*` routes. The HappyView
dashboard is available at `http://127.0.0.1:7654/api/dashboard`. The command
above passes the root `.env` to the app; when running the app directly, Vite
instead loads environment files from `app/`. Rebuild the Bible package after
changing its source.

Sign in to the HappyView dashboard and create an admin API key with
`settings:manage`, `scripts:manage`, `plugins:read`, `plugins:create`, `lexicons:create`, `backfill:create`,
`api-clients:view`, `api-clients:create`, and `api-clients:edit` permissions.
Set that key as `HAPPYVIEW_ADMIN_KEY` in `.env`, then provision the source
lexicons and TypeScript scripts:

```sh
pnpm happyview:provision
```

Run `pnpm happyview:check` to type-check and test the TypeScript scripts.

Provisioning installs version `1.0.0-beta.3` of the official TypeScript
interpreter and the `happyview.db` and `happyview.http` libraries from the
HappyProto registry. These versions require HappyView `3.0.0-beta.51` or newer
in v3.
The HTTP library can reach internal services; only trusted operators should
have permission to install scripts. Registry access is required on startup.
HappyView blocks requests to private addresses by default. Compose and Railway
allow their indexer host explicitly; if you use a different private indexer
host, add it to HappyView's `ALLOW_PRIVATE_HOSTS` (or
`HAPPYVIEW_ALLOW_PRIVATE_HOSTS` for Compose).

Initialize the annotation index using the rebuild instructions below before
loading chapter annotations.

When `VITE_HAPPYVIEW_CLIENT_KEY` is unset, provisioning creates a **public**
HappyView API client and prints its `hvc_` key. Add the key to
`VITE_HAPPYVIEW_CLIENT_KEY` in `.env`, then restart Vite. Subsequent
provisioning runs use that key to update the existing client rather than
creating another one. The key is public and is intentionally included in the
browser bundle; never put the HappyView admin API key there.

Each record lexicon is uploaded with backfill enabled, so HappyView starts
indexing existing network records on its first upload. Lexicons and query
scripts can be re-provisioned safely:

```sh
pnpm lexicons
docker compose up --build -d annotation-indexer
pnpm happyview:provision
```

Rebuild the production app image as well after changing lexicon schemas.

## Reading tabs and navigation

The app supports multiple reading tabs, each with different locations or translations.

At viewport widths of 1200px and above, Home appears in a sidebar beside other
tab views. The Home button toggles that sidebar and remembers the preference on
the device. Below that breakpoint, the Home button navigates to the home page.
The `/` route retains its normal restore behavior and displays Home alone in the
main content area when the home page is shown.

The active translation preference changes only through the reader's translation
switcher or the initial first-time setup. Opening or revisiting a tab in another
translation, including a lectionary link or an annotation's source translation,
does not change that preference.

Each tab scrolls through one book, loading and unloading nearby chapters as the
user scrolls. The scrollbar represents only that book, with estimated space for
chapters outside the loaded window. At the book's boundaries, previous/next-book
buttons navigate the same tab to the adjacent available book's first chapter;
scrolling alone never crosses into another book. Book order follows the selected
translation, including partial editions.

When a new chapter becomes the most visible in the viewport, the URL is updated to reference that chapter, as well as the UI. This doesn't actually change the underlying route, it uses [route masking](https://tanstack.com/router/latest/docs/guide/route-masking), which updates the browser's URL without changing the active router state.

Additionally, scroll position is tracked. As a user scrolls down through a chapter, if the tab is left and returned to - or the page is refreshed - the viewport should be in the same place within the text. "Same place" means not a physical scroll position, but a position within a given chapter - best represented as a percentage from the beginning of the chapter. Storing scroll position isn't put in the URL and doesn't cause any re-rendering. It isn't restored when sharing a link, but is when refreshing the page.

Besides scroll position, reader position is also determined by selected verses. Barring stored scroll data, if there are selected verses, the reader view will scroll to the first one when opened. This happens on first tab load, but also when refreshing the page or sending the page as a link.

When selecting a verse directly, no change is made to the scroll position. However, when opening an annotation, the page does scroll to the first verse annotated.

## Daily lectionary

Returning visitors can view daily scripture links on the home tab, choose a
lectionary tradition, and browse dates with the calendar. Citations come from
[LectServe](https://www.lectserve.com/html/about). The available options match
its documented support: RCL and ACNA Sundays/feasts, and ACNA Daily Office
using either the civil or liturgical calendar. There is no traditions endpoint.
All three response sections are displayed with their own dates and traditions:
Daily Office, the selected day's services, and Sunday readings. An empty
weekday feast section does not hide Daily Office or upcoming Sunday readings.
Selecting RCL or ACNA changes the Sunday/feast tradition and uses the ACNA civil
Daily Office; selecting a Daily Office calendar uses ACNA Sunday/feast readings.
Links use the selected Bible
translation. Citations which cannot be resolved remain visible as text.
Each reading opens a new Bible reading tab with all cited verses underlined as a
pericope, independently of verse selection and saved highlights. The pericope
stays fixed for the lifetime of that tab, including when selecting verses,
changing reading locations or translations, and revisiting or reloading the tab.
Discontinuous, optional, cross-chapter, and whole-chapter readings are supported.
Each group also offers **Open all in tabs**, which opens every resolvable
reading in that group and activates the first new tab.
For `verses` links, tabs restore their initial selection when revisited, including after
reloading the app. Clearing or changing the selection, or navigating to another
reading location, removes the tab's saved selection; later selections are not saved.

Reader URLs accept a `verses` search parameter containing comma-separated full
verse IDs and ranges, such as `?verses=JHN/3:8-JHN/4:2,JHN/4:5` or
`?verses=GEN/50:26-EXO/1:2`. Both endpoints of each range must be full verse IDs.
The `pericope` parameter uses the same format, for example
`?pericope=JHN/3:8-JHN/4:2,JHN/4:5`, without selecting those verses.
Both parameters can be used together. Without a saved scroll position or a
selection, a pericope link scrolls to the first verse of the pericope. Initial
verse positioning is immediate so loading neighboring chapters cannot interrupt it.
Whole-chapter citations are resolved to the translation's actual first and last
verses before navigation. Ranges resolve against the selected translation. All chapters
can be read in order, including across book boundaries, with dividers between
them. The reader keeps the most visible chapter and up to three neighboring chapters
on each side rendered; scrolling loads further chapters as needed and stops at the
ends of the translation. Scrolling replaces the current URL with the visible
chapter without adding history entries; explicit location changes, chapter
buttons, and tab switches add entries. The router masks the visible URL while keeping the
original reading route active, and full verse IDs retain their meaning in the
visible URL when shared. A tab remembers its visible
chapter and original selection. Opening a URL with a selection outside its
chapter starts at the URL's chapter. Otherwise, opening a selection positions
its first verse near the top when possible, unless a saved reading position is
restored. A reading tab's link points to its visible chapter. A fresh shared
URL opens a new reading tab rather than inheriting the scroll position of
another tab at the same location.
Browser find-in-page can only search the
chapters currently rendered.
Chapter navigation uses the most visible chapter and clears the selection.
The first selected verse is primary for highlights and viewing
annotations; starting a new annotation includes the entire selection, which must
belong to one book. Clicking a verse replaces the URL selection with that single
verse without repositioning the reader, rather than extending the selection.

Vite and Caddy proxy `/lectserve/date/YYYY-MM-DD` to LectServe's
`/date/YYYY-MM-DD` endpoint because the API does not allow cross-origin browser
requests. Other static hosts must provide the same proxy; the app's static
server alone does not provide it. Reading data is cached in memory by date and
tradition. Book-name aliases live in `app/src/lib/bible/book-names.ts`; add
alternative names to a book's list to reuse the many-to-one resolver elsewhere.

## Downloading USFM sources

Settings includes a searchable Fetch Bible catalog with language filtering and
direct on-device downloads. Only editions whose declared licenses permit
commercial use are offered; missing, unknown, noncommercial, quantity-limited,
or otherwise restricted terms are excluded. This policy is also enforced when
loading remote metadata, not just in the catalog UI, and cannot be disabled.
Results and translation settings link to publisher attribution and license
terms, including attribution, share-alike, and no-derivatives requirements.
Downloaded editions retain this information in IndexedDB for offline access.
Bundled editions remain available without contacting Fetch Bible.

Download a translation from [Fetch Bible](https://v1.fetch.bible):

```sh
pnpm usfm:download eng_asv
```

This downloads every book listed in the translation's `extra.json` to
`app/public/usfm/eng_asv/`, preserving filenames such as `gen.usfm`. After all
downloads succeed, it saves the complete `extra.json` alongside the books.
The reader derives uppercase book IDs, localized names, chapter counts, and
lowercase USFM filenames directly from this metadata. The standard 66 books
are placed in Bible order, followed by any additional books; no separate
translation manifest is needed.

Use `--output <directory>` to override the `app/public/usfm` destination root.
Running the command again overwrites the downloaded files. Downloading
sources does not register a new translation in the reader's built-in catalog,
which supplies edition titles that are not included in `extra.json`.

## Original-language interlinear

Selecting verses in the reader toolbar offers **Original text**. The dialog
loads Berean Standard Bible Interlinear chapter data from the
[AO Bible API](https://bible.helloao.org/), one chapter at a time. Words show
the original Hebrew, Aramaic, or Greek text, transliteration, Strong's number,
and English gloss. Some words have no gloss in the source. The dialog can
reorder words using their BSB positions to approximate English word order;
the default is the source-language order. This is not a word-by-word alignment
to the currently selected reading translation.

The [AO dataset listing](https://bible.helloao.org/docs/) identifies the BSB
and its interlinear tables as public domain. The data is served by AO Lab and
adapted to its API format. See the [Berean Bible](https://berean.bible/) and
[AO Bible API](https://bible.helloao.org/) for source details.

Previously loaded chapters are cached by the service worker for up to one year
(subject to browser storage eviction). No interlinear corpus is downloaded at
installation. Chapters that have not been cached require a network connection;
unavailable verses or chapters are reported rather than inferred from the
reading translation.

### Strong's lexicon lookup

Each Strong's number in the interlinear opens a nested lexicon dialog. It loads
`https://bible.helloao.org/api/d/stepbible-lexicon/lexicon/{ID}.json`, with the
ID zero-padded to four digits (for example `H0853`), and shows every sense:
lemma, transliteration, part of speech, gloss, and definition. The data is the
Translators Brief lexicons of Extended Strong's (TBESH/TBESG) by
[STEPBible.org / Tyndale House, Cambridge](https://github.com/STEPBible/STEPBible-Data),
licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and
adapted by the AO Bible API. That attribution is shown in every dialog.
Recognized usage citations remain in the definition's paragraph flow as inline
buttons, preserving surrounding spacing and punctuation. Open a reference to
read the cited verse or range in a popover in the current reading
translation, without navigating away or shifting the definition text. Passages load only when opened and
reuse locally stored translation data where available. Unrecognized citation
syntax remains visible as source text rather than being guessed.
Entries are cached by the service worker (`lexicon-stepbible-v1`, up to 2000
entries for one year).

## Production deployment

Set `APP_URL` to the app's exact public HTTPS origin and `APP_DOMAIN` to its
hostname, for example:

```dotenv
APP_URL=https://margins.example.com
APP_DOMAIN=margins.example.com
```

Set the HappyView secrets in `.env`. The public client key can be added after
the first deployment. Start the stack:

```sh
docker compose up --build -d
```

Sign in to the HappyView dashboard at
`https://margins.example.com/api`, create an admin API key with
`settings:manage`, `scripts:manage`, `plugins:read`, `plugins:create`, `lexicons:create`, `backfill:create`,
`api-clients:view`, `api-clients:create`, and `api-clients:edit`, and set it as
`HAPPYVIEW_ADMIN_KEY` in `.env`. Provision the backend:

```sh
docker compose --profile setup run --rm --build happyview-provision
```

If `VITE_HAPPYVIEW_CLIENT_KEY` is unset, provisioning creates a **public**
HappyView API client for `APP_URL` and prints its `hvc_` key. Set the key as
`VITE_HAPPYVIEW_CLIENT_KEY` in `.env`, then rebuild and restart the app:

```sh
docker compose up --build -d app
```

Caddy terminates TLS and routes `/api/*` to HappyView, rewrites `/xrpc/*` to
`/api/xrpc/*`, and sends all other requests to the static SPA server. The app
image serves Vite's `app/dist/` output with history fallback for direct route
loads.
OAuth client metadata is generated during the build, so changing `APP_URL`
requires rebuilding the app. HappyView uses `BASE_PATH=/api`; its `PUBLIC_URL`
remains the app origin without that path. The HappyView container is bound to
loopback on host port 3001 and is not directly exposed to the network.

## Railway deployment

`.railway/railway.ts` configures the app, HappyView, the annotation indexer,
Caddy, and separate persistent volumes for both SQLite databases. The app and
indexer Dockerfiles build their workspace dependencies from the repository
root. Only Caddy has a public domain: `marginsbible.com` on port 80. Railway
terminates public TLS, while Caddy routes requests to the other services over
Railway's private network. HappyView's
`PUBLIC_URL`, Caddy's private upstreams, and its `/api` path use Railway
reference variables so they stay aligned with the source service settings.

Set `SESSION_SECRET` and `TOKEN_ENCRYPTION_KEY` on the Railway `happyview`
service before deploying. Set `VITE_HAPPYVIEW_CLIENT_KEY` on `margins` after
creating the public HappyView API client; this key is included in the browser
build and is intentionally public. The IaC config preserves these values when
planning subsequent changes.

### Private annotation indexer

The `annotation-indexer` service uses Node.js 24's built-in SQLite driver.
Its image contains the indexer's TypeScript source (run with Node's native
type stripping), built shared ATProto/Bible packages, and only their production
npm dependencies. `pnpm deploy --prod --legacy` creates a self-contained
dependency tree without requiring changes to the workspace's dependency-linking
configuration. Package file allowlists exclude tests, local data, and secrets;
frontend and development dependencies remain in the build stage.
It has no public domain, published container
port, or Caddy route. Its unauthenticated HTTP API is for trusted private
services only; do not expose it through public ingress.

HappyView record hooks forward annotation, follow, and like creates, updates, and
deletes to the indexer. A write is acknowledged only after the projection
transaction commits. The chapter XRPC query continues to authenticate through
HappyView, forwarding only `caller_did`, the book, and the chapter. The
indexer resolves self/followed authors and exact chapter membership in SQL
before loading documents. Cross-book and noncontiguous verse selections work;
blank comments and invalid records are logged and excluded. Results retain
newest-first ordering, ascending URI ties, and the existing all-results shape.

Home defaults to **Recommended** (`com.marginsbible.annotation.listRecommended`),
a public feed ranked by creation time plus `log2(1 + likes)` days. One like
offsets a day of age, three offset two days, and seven offset three. Each
account other than the author counts once per annotation URI. Future-dated
posts are excluded until their creation time. Ties use descending URI.
Signed-in readers can switch to **Following**
(`com.marginsbible.annotation.listFollowing`) for followed accounts only,
newest first. Both feeds preview verses in the current translation and open
annotations in a new reading tab.

Deploy the updated indexer, re-provision HappyView, then rebuild the index
as described below to include existing likes.
Highlights and the caller's annotation sync endpoint still use HappyView.

Provisioning substitutes `ANNOTATION_INDEXER_URL` into the Lua scripts. For
Compose, the default is `http://annotation-indexer:3000`. For Railway, set it
to `http://annotation-indexer.railway.internal:3000` (or the service's actual
private domain) in the environment running `pnpm happyview:provision`.
Changing this address requires re-provisioning. If HappyView runs in Compose
but the indexer runs on the host, use `http://host.docker.internal:<port>`; do
not use `localhost`, which refers to the HappyView container. The indexer must
listen on a Docker-reachable interface. Compose provisioning and rebuild
containers use the same configured URL; for a rebuild command running directly
on the host, use `http://127.0.0.1:<port>` instead. The indexer listens on `::`
to support Railway's private IPv6 network. Keep it at one replica with its own
persistent volume; never mount HappyView's live database into it.

#### Initial indexing and reconciliation

Deploy the indexer, then provision HappyView's hooks and queries. Hooks are
installed before collection backfill is enabled. Re-provisioning an existing
lexicon does not replay its existing records into the sidecar, so initialize
the index explicitly. The indexer returns an error, not a misleading empty
chapter, until its first successful rebuild. `GET /health` reports `ready`.

The rebuild command needs a HappyView admin key with `records:read` in
addition to the permissions used by provisioning. In Compose:

```sh
docker compose --profile setup run --rm --build annotation-indexer-rebuild
```

In Railway, run the command **inside the private network**, for
example from an SSH shell in the indexer service:

```sh
# In prod, these variables are already set in the indexer container
# HAPPYVIEW_BASE_URL=http://happyview.railway.internal:3000/api \
# HAPPYVIEW_ADMIN_KEY='<admin key with records:read>' \
# ANNOTATION_INDEXER_URL=http://127.0.0.1:3000 \
node src/rebuild-main.ts
```

For local development without Docker, build the indexer and its shared
packages, then start the indexer:

```sh
pnpm --filter '@marginsbible/indexer...' --recursive build
INDEXER_DATABASE_PATH=/path/to/index.sqlite HOST=127.0.0.1 PORT=3002 \
  pnpm --filter @marginsbible/indexer start
```

Set `ANNOTATION_INDEXER_URL` to an address reachable by both HappyView and the
rebuild command. Run the rebuild with the root `.env` settings:

```sh
pnpm exec dotenv -e .env -- pnpm --filter @marginsbible/indexer rebuild-indexes
```

Rebuilds stage a full export and atomically replace the live projection,
including removal of records no longer in HappyView. Existing reads remain
available during export. **Run with ingestion/backfills quiescent:** HappyView
v2.15's admin export uses offset pagination, not a stable snapshot. If a
record hook arrives during export, the rebuild refuses to publish, preserves
the live index, and reports a conflict. Retry after activity has stopped.
Also pause other administrative record changes during export; they do not
necessarily invoke hooks. A failed/interrupted export leaves the live data
intact and can be restarted with the same command.

HappyView's hook delivery is eventual, retries failures, and ultimately fails
open with a dead-letter event. Monitor and replay hook failures in HappyView;
an indexer outage must not be treated as a successful query with empty results.
Run a rebuild after missed events, administrative deletions, or index loss.
There is no distributed transaction between the services: ingestion can
temporarily lead or lag HappyView storage. A rebuild reconciles against
HappyView's stored records.

#### Index stats

To summarize what the indexer holds (readiness, rebuild state, annotation,
author, book/chapter, and follow counts, plus top books, chapters, authors, and
followed users), run this from an SSH shell in the indexer service. It opens the
database read-only, so it is safe while the indexer is running:

```sh
node src/stats-main.ts          # human-readable
node src/stats-main.ts --json   # machine-readable
```

It reads `INDEXER_DATABASE_PATH` (default `/data/annotations.sqlite`). In
Compose, use `docker compose exec annotation-indexer node src/stats-main.ts`.
Locally, use `INDEXER_DATABASE_PATH=/path/to/index.sqlite pnpm --filter
@marginsbible/indexer stats`.

The index stores full annotation documents, exact chapter memberships,
follow edges, and likes keyed by record URI.

## Progressive web app

`vite-plugin-pwa` generates the web app manifest and a Workbox service worker
during the app build. The static app shell links the manifest and install icons,
and the plugin injects its service-worker registration script. Service workers
are disabled in development; to test installation on `http://127.0.0.1:3000`,
build with that origin and start the static app server:

```sh
APP_URL=http://127.0.0.1:3000 pnpm --filter '@marginsbible/app...' --recursive build
pnpm --filter @marginsbible/app start
```

The worker precaches the app shell and built JavaScript, CSS, and fonts, allowing
offline app launch and route navigation. OAuth and API requests remain
network-only. Translation text already stored in the browser can be read while
the app is open. Browser-managed IndexedDB stores downloaded USFM and prepared
verse text; storage can be evicted and is not a backup.

In Settings, **Check for updates** explicitly checks the service worker for a new
app version. When an update is ready, **Update and reload** appears beside it;
selecting it applies the update and reloads the app.

Caddy serves `/sw.js` with `Cache-Control: no-store` so browser and CDN caches
cannot hide a newly deployed service worker from update checks. Keep this URL
excluded from any CDN rules that override origin cache headers. When deploying
this header for the first time, purge `https://marginsbible.com/sw.js` from the CDN
once: an already-cached response will not receive the new header until it expires
or is purged. Deploy the Caddy service as well as the app when changing this
policy.

Settings includes start and finish/download controls for investigating missed
touch scrolling. Touch diagnostic JSON labels each gesture summary with
`scrollMode` (`book`) and the starting maximum scroll offset (`max`).
Book-scoped scrolling is always enabled; there is no scroll-range setting.

WEB starts downloading in the background by default. Deleting WEB suppresses
future automatic downloads until the user explicitly downloads it again. Other
known translations are fetched a book at a time for ordinary reading; use
Settings > Translations to download one for offline reading and local search.
Search preparation is separate from downloading, can be retried without a
network connection, and does not block reading. Search runs locally in a
worker: unquoted words are ANDed, quoted text matches an exact token phrase,
and matches stay within one verse. Results are ordered by the selected edition's
book order. ZIP archives of USFM books and whole-Bible USFM files can be
imported locally; partial editions are supported.

Updates take effect after all app tabs/windows are closed, without forcing a
reload while someone is writing.

The icons are intentionally blank white squares. Replace `app/public/icon.svg`
and run `pnpm --filter @marginsbible/app pwa-assets` to regenerate the PNG
install icons, Apple touch icon, and favicon using `@vite-pwa/assets-generator`.

## Backend architecture

- `packages/atproto/lexicons/` is the source of truth for Margins ATProto
  records and XRPC query methods. Run `pnpm lexicons` to regenerate the shared
  package's `src/lexicons/` and the app's `app/src/lexicons/`.
- `happyview/typescript/` contains custom HappyView query scripts for chapter records
  and batched profile lookup, plus annotation/follow indexing hooks.
  `scripts/provision-happyview.mjs` uploads these
  along with the lexicons through HappyView's admin API.
- HappyView owns OAuth token handling, DPoP authentication, record indexing,
  Jetstream sync, backfill, and XRPC reads/writes. The browser uses
  `@happyview/oauth-client-browser` and `@happyview/lex-agent`.
- The Bible reader keeps pending annotations and highlights in browser storage
  for offline use; HappyView is the authoritative remote record index.
- HappyView refreshes PDS access tokens automatically. If the refresh grant is
  rejected, Margins pauses syncing and offers **Sign in again** in a dialog and
  the user menu. Recovery uses a popup (allow popups for the app), keeping the
  reading tab and unfinished edits open. Pending annotations and highlight
  uploads/removals resume after signing in with the same account.
- `indexer/` owns the private, rebuildable SQLite projection used by the
  chapter annotation query. `Indexer.Dockerfile` builds its shared workspace
  dependencies and deploys its source plus an isolated production dependency
  tree, without the frontend or development tools.

## Checks

```sh
pnpm --filter '@marginsbible/app...' --recursive build
pnpm --filter '@marginsbible/indexer...' --recursive build
pnpm --filter @marginsbible/app test
pnpm --filter @marginsbible/bible exec vitest run
pnpm --filter @marginsbible/indexer exec vitest run
pnpm --filter @marginsbible/indexer exec vitest run --root .. scripts
pnpm check
pnpm lint
```

## Localization

Messages live in `app/messages/`. Paraglide generates runtime files under
`app/src/paraglide/` during development and builds.
