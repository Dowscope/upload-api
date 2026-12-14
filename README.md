# upload-api

## Configuration

The API loads configuration from a `.env` file in the project directory using
`dotenv`. Copy `.env.example` to `.env` and change the values for your
environment. `DB_PASSWORD` is required. Keep `.env` private; `.env.example` is
safe to commit and documents every configurable setting.

```sh
cp .env.example .env
npm install
npm start
```

Comma-separated CORS settings accept multiple values. Relative file paths are
resolved from the project directory. Environment variables supplied by the
process manager override values loaded from `.env`.
The music catalog database is selected with `DB_MUSIC_DATABASE`.
`MUSIC_LIBRARY_ROOT` is the absolute music-library root used to build the
filename sent to the fileserver by the legacy `/api/getMusicFile` route. The
new streaming route sends a relative catalog filename to the fileserver and
does not require the music directory to be mounted on the API server.

`GET /api/list_music_page` queries the catalog in pages instead of returning
all tracks. It accepts `page` (default `1`), `pageSize` (default `100`, maximum
`200`), a cross-field `search` term, optional individual filters `title`,
`artist`, `genre`, `year`, `bpm`, and `key`, plus `sortBy` and `sortOrder`.
The search term matches filenames and track metadata. The response contains `items`, `page`, `pageSize`,
`total`, and `totalPages`. Each item includes `ModifiedAt`, the last time the
track was added to the database or modified. The existing `/api/list_music`
route remains available for clients that still expect the complete array.
`GET /api/status` returns the catalog size as `{ "totalSongs": number }`.
`/status` is also available when calling the API server directly.
`GET /api/random_music` returns metadata for one random catalog track,
including its `Filename`. Pass that relative filename to
`GET /api/streamMusicFile?filename=<encoded Filename>` to stream raw MP3 audio.
For example, `mymp3pool/song.mp3` becomes
`/api/streamMusicFile?filename=mymp3pool%2Fsong.mp3`. The route supports HTTP
byte ranges (including `HEAD`) for browser buffering and seeking and returns
`audio/mpeg`. It is public, like the existing playback route. Responses use
`200` for a full file, `206` for a range, `404` for a missing file, `400` for
an invalid path, `415` for non-MP3 files, and `416` for an invalid range.
`Accept-Ranges`, `Content-Range`, and `Content-Length` are exposed through
CORS. The API proxies this request to the fileserver's
`GET /api/stream?filename=<relative Filename>` endpoint, which must return raw
MP3 bytes and honor the `Range` header. `/api/getMusicFile` remains available
for existing download clients and continues to use the fileserver's base64
`/api/file` endpoint.
`GET /api/top_played` and `GET /api/top_downloaded` each return up to ten
tracks with nonzero counts, ordered by the corresponding count. Their response
items contain track metadata only; the count is used for ranking but omitted.

`POST /api/updateMusicMetadata` accepts the track `filename`, metadata fields,
and the logged-in user's `session_id` and `email`. It verifies the session and
requires `user_type_id = 1` for admin access (`2` is a regular user). It then
forwards the tag changes to the music server's `POST /api/update`, and updates
the corresponding catalog row after the music server succeeds. Editable fields
include `title`, `artist`, `album`, `year`, `trackNumber`, `genre`, `bpm`, and
`key`. The music server's file endpoint is `GET /api/file`.

`POST /api/getUsers` requires `session_id` and `email` in the JSON body and
returns basic user fields (`userid`, `email`, `first_name`, `last_name`, and
`user_type_id`) plus `last_login_at`. It uses the same admin check and does not
return passwords.

`POST /api/deleteMusicFile` requires an admin session and a relative `filename`.
It sends `Authorization: Bearer <MUSIC_API_TOKEN>` to the music server's
`POST /api/delete` to remove the file, then deletes the matching catalog row.
Set the same token in `.env` on both services.

The webpage can increment music usage counters with `POST /api/recordMusicPlay`
or `POST /api/recordMusicDownload`, each with `{ "filename": "relative/path.mp3" }`.
Music list results include `PlayCount` and `DownloadCount`.

`POST /api/update_satisfactory` validates a logged-in user's `session_id` and
`email`, then forwards an authenticated update request to the DOW Gaming server.
Any valid logged-in user may call it; admin status is not required. Configure
`DOW_GAMING_SERVER` and `DOW_GAMING_API_TOKEN` in `.env`. The server receives
`POST /api/update-satisfactory` with an `Authorization: Bearer` token.

## Website deployment webhook

`POST /updatesite` deploys the configured Vue repository when GitHub sends a
push event for the configured branch. Set these values in the API's `.env`:

- `SITE_REPOSITORY_URL`: clone URL for the website repository.
- `SITE_REPOSITORY_BRANCH`: branch to deploy (defaults to `main`).
- `SITE_WEBHOOK_SECRET`: a long random secret shared with the GitHub webhook.
- `SITE_WEB_ROOT`: destination directory (defaults to
  `/var/www/dowscopemedia.ca/public_html`).
- `SITE_BUILD_OUTPUT`: build output directory relative to the repository
  (defaults to `dist`).

The webhook responds with HTTP 202 while deployment runs in the background,
so GitHub does not time out while dependencies install and the site builds.
Check the API service logs for completion or failure. The repository must have
a `package-lock.json` and a `build` npm script. The server needs Git, Node.js/npm,
and `rsync`. The API service account needs
permission to write the web root; for a systemd service, set `User=` and
`Group=` in `myapi.service` to an account that can write there, then reload and
restart the unit. A failed clone, install, or build leaves the current site
files untouched. Successful deployments mirror the build output, removing
stale files from the destination.

In GitHub, add a repository webhook with the API's public URL ending in
`/updatesite`, content type `application/json`, the same secret, and the
`Just the push event` option. Configure TLS on the public endpoint. GitHub's
initial delivery can be used to verify the deployment; pushes to other branches
are acknowledged and ignored.

## Code layout

- `index.js` starts the server.
- `app.js` configures Express middleware and wires dependencies together.
- `config.js`, `db.js`, and `middleware/` handle configuration, database pools,
  and upload handling.
- `services/` contains reusable authentication and file catalog logic.
- `routes/` separates uploads and music, RTS, holidays, users, files, and forum
  endpoints.
