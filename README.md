# Stationwise

A local volunteer coordination app for events with multiple physical stations. One organizer manages the installation. Each volunteer sees their published venue, their own assignments and their own requests.

## Run locally

Use Node 24 LTS (tested on 24.22.3) and npm. From this directory run

```sh
npm ci
npm run build
npm start
```

Open http://127.0.0.1:3000 on the same computer. Use the private organizer key printed by the server. Keep the terminal private. Set PORT to change the loopback port. Rebuild after editing the frontend. Assets including fonts are local after installation and build.

1. Create an event and name the venue. Under **Venue**, add stations and landmarks. Drag a rectangle or its lower-right handle, or use the position fields. Add directions, access notes and optionally a photo with a description. Save the draft before navigating away. Preview and publish it.
2. Under **Schedule**, create a UTC time block and a role with a staffing target at each station. Enroll volunteers and assign them. Preview each schedule. The schedule goes live on save. Map changes stay private until published.
3. Open a separate private browser window on this computer. Choose **Volunteer**. Use the ID and private key from the organizer's **Access details**. Give them through separate channels. Acknowledge a shift, report a problem or record progress. To test reassignment, keep one volunteer in the assigned state before arrival.
4. In **Operations**, select the destination from the map or table. Choose an eligible volunteer, review both projected counts and confirm. Check the changed destination in the volunteer window. Acknowledge and resolve requests from the event-wide queue.
5. Filter **Reports** by block, station, role, person and status. Expand History for assignment changes. Issues stay with the original station. Scheduled minutes count full blocks excluding canceled and unavailable shifts. Arrival is self-reported. The app does not verify attendance or service hours.

## Rules and architecture

- React renders the organizer screens in Editor.jsx, Plan.jsx, Operate.jsx and Reports.jsx. Volunteer.jsx uses the same MapView.jsx SVG with a text alternative. Coordinates use a 1000 × 600 viewBox. Each event has an independent single-floor plan with up to 24 locations. A scheduled station retains its ID and cannot be removed. Photo uploads are re-encoded to JPEG by the editor and validated with Sharp on the server (500,000 bytes per JPEG).
- server.js serves the Vite build and handles authenticated GET and POST at /api. SQLite holds one JSON record per event plus request receipts. This keeps related changes atomic and makes the whole venue available without external services. Polling every three seconds transfers snapshots including photos. This design targets small local events.
- domain.js validates references, authorization, statuses and publication. Disjoint UTC blocks use [start, end) and can cross midnight. Each station has at most one role per block. Blocks and roles are fixed after creation. Only cancellation or unavailability frees the person's slot. Reassignment is manual, within the same block, before arrival.
- shared.js defines allowed progress transitions and coverage. Active counts exclude blocked, unavailable, canceled and completed assignments. Acknowledging confirms the current assignment revision. Moving or changing destination guidance clears confirmation. Editing a station preserves reports of arrival and blockage.
- main.jsx sends a UUID for each operation. The create request ID also identifies the event. A transaction checks the actor and request digest before checking the event version. Retries return current state without repeating writes. A stale edit requires review. If a response is lost, use **Retry change** before reloading. A reload discards unsaved forms and pending retry IDs. Check persisted state before submitting again.

## Privacy and recovery

Use synthetic information for demonstrations. Anyone with both volunteer credentials can act as that volunteer. Keys persist until the installation is replaced. Sign out on shared devices to clear the tab's session storage. The organizer has full access. Keep the server on loopback. Public use would need HTTPS, account management, key expiry and revocation, and a data retention policy.

Run `npm run backup` while the app is running to write a consistent SQLite snapshot under .data. Protect the entire directory including backups. The database contains volunteer keys, names, photos and notes. Store .data/organizer.key separately and securely. To restore, stop the server, preserve the existing .data directory, and copy the selected snapshot as events.sqlite into a fresh private .data directory. Restore the organizer key or let startup generate a new one. Verify records before resuming. Never commit this directory.

## Reproduce the checks

```sh
npm test
npm run e2e
```

The browser suite uses /usr/bin/chromium by default. Set CHROMIUM_PATH to another installed Chromium executable. test/api.test.js uses temporary databases. test/browser.js starts a separate memory database, creates synthetic records, exercises the real API and drops a committed response to test retry. Both tests leave the local installation alone. See SPEC.md for criteria. These checks cover two browser sessions on one host. Real devices, public connectivity, assistive technology and first-time user timing need separate validation.

## Sources and scope

This AI-assisted reference implementation follows the supplied FBLA volunteer coordination brief. See the [NYS FBLA guidelines, pages 47–49](https://www.nysfbla.org/wp-content/uploads/2026/10/26-27-NYS-FBLA-Complete-Competitive-Events-Guidelines.pdf#page=47). The rules require original work and restrict presentation assistance. Confirm AI permission and the submission date with the organizers before considering competition use. No public submission or deployment is included.

The venue illustration in public/plan.svg is original. THIRD_PARTY.txt includes licenses for bundled React, React DOM, Scheduler, Lucide icons and Inter. Sharp (Apache-2.0) decodes uploads. Vite builds the client, Playwright drives browser checks and Prettier formats source. See package-lock.json for exact dependency versions and installed packages for their license files. No external templates, map tiles, telemetry or third-party photos are required.
