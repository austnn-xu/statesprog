# Stationwise

Stationwise is a local app for coordinating volunteers at events with multiple stations. Organizers publish a venue map, schedule shifts, check staffing, move volunteers between stations, and respond to help requests. Volunteers use a private sign-in to see their assignments and directions, report progress, and ask for help.

## Run locally

Use Node.js 24 LTS (24.13 or later) and npm.

```sh
npm ci
npm run build
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000) and sign in as **Organizer** with the private key shown in the terminal. Keep the terminal and the `.data/` directory private. Use sample names and photos for demos.

Create an event, save and publish a map in **Venue**, then add a UTC time block, opportunities, and assignments in **Schedule**. To try the volunteer view in a separate private window, use the ID and key under **Schedule → Access details**. Use **Operations** to review coverage and requests, and **Reports** to review assignments and issue outcomes.

## Hosted deployment

See [hosting instructions](docs/HOSTING.md) for Vercel and Supabase.

## Test

```sh
npm test
npm run e2e
```

The API suite uses temporary SQLite databases. The browser suite builds the app, starts it with an in-memory database, and uses `/usr/bin/chromium` by default. Set `CHROMIUM_PATH` to point to another Chromium executable. Physical devices, assistive technology, and public hosting were outside these checks.

## Repository layout

- [`src/`](src/) contains the React entry point, screens in `components/`, shared rules and formatting in `lib/`, and CSS in `styles/`.
- [`server/`](server/) contains the HTTP server, SQLite storage, and event rules.
- [`public/`](public/) contains the sign-in illustration. [`test/`](test/) contains the API and browser checks.
- [`docs/SPEC.md`](docs/SPEC.md) covers app rules, test scope, data recovery, and competition context. [`THIRD_PARTY.txt`](THIRD_PARTY.txt) contains bundled dependency notices.
