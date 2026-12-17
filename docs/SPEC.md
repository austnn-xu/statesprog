# Stationwise MVP specification

Stationwise coordinates volunteers around a single-floor map. Each event has its own map, UTC time blocks, assignments, and help requests. A local Node.js process serves the React build and stores events in SQLite.

## Map and schedule

- The map uses a 1000 × 600 coordinate space and supports up to 24 stations and landmarks. Publishing requires at least one station and directions for each station. The map draft stays private until published.
- The editor resizes reference photos and exports JPEGs. The server checks that each JPEG can be decoded, limits it to 500,000 bytes and 16 megapixels, and requires a photo description. A station with scheduled work keeps its ID and must stay in the map.
- Blocks use UTC and may touch at their endpoints or cross midnight. Each station may have one opportunity per block. A volunteer can have one assignment per block. Canceled and unavailable assignments free that slot. Blocks and opportunities are fixed after creation.
- Operations counts active assignments toward staffing. Blocked, canceled, completed, and unavailable shifts are excluded. Reassignment is manual, within the same block, and available while the assignment is still marked assigned.
- A move or a change to the assigned station's published guidance clears the acknowledgment and records a new assignment revision. The volunteer keeps their reported status and arrival time. Help requests stay attached to the station and opportunity where they were filed.
- Reports count scheduled minutes using full blocks for assignments other than canceled and unavailable. Arrival is self-reported. Service-hour verification is outside the app's scope.

## Data and retries

- Organizers sign in with the installation key. Volunteers use their own ID and key and receive the published map, their assignments and related schedule, and their requests.
- Clients poll every three seconds for event snapshots. For writes, SQLite checks the event version inside the same transaction that saves the change and request receipt. Two moves based on the same event version can produce only one successful write. A retry with the same actor, request ID, and payload returns the current state without repeating the change.
- If a response is lost, use **Retry change** before reloading. A reload clears unsaved forms and the pending request ID. Check the saved state before submitting again.

## Acceptance checks

| Check | What to verify | Test |
| --- | --- | --- |
| AC1 (F01/02/04/09) | Publish five stations, assign a volunteer, and reload their private destination. Reject invalid geometry, photos, references, and unauthorized access. Keep drafts private. | [API](../test/api.test.js), [browser](../test/browser.js) |
| AC2 (F03/10) | Count two confirmed assignments toward a target of four. Reject overlapping blocks and allow adjacent and overnight blocks. | [API](../test/api.test.js) |
| AC3 (F05/07/08) | Preview a move, allow only one competing write, reject a stale acknowledgment, and preserve history and reported arrival. | [API](../test/api.test.js), [browser](../test/browser.js) |
| AC4 (F06) | Retry the same issue submission, count one report, and acknowledge and resolve it. | [API](../test/api.test.js), [browser](../test/browser.js) |
| AC5 (F12) | Filter assignments and issues, and check scheduled minutes and reported arrivals. | [Browser](../test/browser.js) |
| AC6 (F11) | Use keyboard controls in a mobile-sized browser session and recover after going offline. | [Browser](../test/browser.js) |

The browser test drops the response to a saved draft after the server commits it. The API tests separately verify that retrying an issue records it once. Checks use a single host. Physical devices, assistive technology, public connectivity, and first-time user timing still need validation.

## Local data and recovery

The server binds to `127.0.0.1` by default. `PORT` changes the port and `STATIONWISE_HOST` overrides the bind address. Anyone with both volunteer credentials can act as that volunteer. Sign out on shared devices to clear the session in that tab. Keep credentials, records, and backups private.

Run `npm run backup` from the repository root to write a SQLite snapshot under `.data/`. To restore, stop the server and move the current `.data/` directory aside for safekeeping. In a fresh private `.data/` directory, copy the chosen snapshot to `events.sqlite`. Restore the corresponding `organizer.key` or let the server generate a new one on startup. Check the restored records before resuming.

## Credits and competition scope

This AI-assisted implementation was developed against the FBLA volunteer coordination brief. Competition eligibility, permitted AI use, and the submission deadline were outside this repository's checks. See the [NYS FBLA guidelines, pages 47-49](https://www.nysfbla.org/wp-content/uploads/2026/10/26-27-NYS-FBLA-Complete-Competitive-Events-Guidelines.pdf#page=47).

The venue illustration is in [`public/plan.svg`](../public/plan.svg). Bundled library and font licenses are in [`THIRD_PARTY.txt`](../THIRD_PARTY.txt). See the [lockfile](../package-lock.json) for dependency versions.
