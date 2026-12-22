# Full application hosting

The hosted application uses the existing organizer and volunteer access keys.
Vercel serves the React build and Node API, with event records stored in Supabase
Postgres. The local SQLite database remains available through `npm start`.

## Configure the database

Apply `server/postgres.sql` once to a dedicated Supabase project. The script
creates a private schema, row-level policies and a restricted role named
`stationwise_app`. Enable LOGIN and set a random password for that role using
the database administration interface. The public Data API has no grants.

Use Supabase's transaction pooler connection string with the restricted role
as the user. The Node client verifies the server with Supabase's public CA
certificate, stored in `server/supabase-ca.crt`. Store the connection string
only in the server environment.

## Configure Vercel

Import the GitHub repository. Set these production environment variables:

- `DATABASE_URL` — private transaction-pooler connection URI.
- `STATIONWISE_ORGANIZER_KEY` — random high-entropy administrator access key.
- `STATIONWISE_TEST_ORGANIZER_KEY` — optional separate random Organizer access
  key for testing. It grants full access to the hosted event data.
- `VITE_HOSTED` — `true`, enabling segmented uploads for large maps on Vercel.

Protect the credentials and keep them out of Git. Vercel runs `npm run build`
and routes requests to the Node function in `api/index.js`.

## Verify

Check that an organizer can sign in, create and publish a map, schedule a shift,
enroll and assign a volunteer, and resolve a help request. Open the volunteer in
a separate browser context and verify the assignment, map, and request updates.
Check that another volunteer cannot access those private records. Confirm that
the event and its request receipts survive a subsequent deployment.
