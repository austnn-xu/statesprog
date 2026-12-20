-- StationWise data stays in a private schema accessed only by the server.
CREATE SCHEMA IF NOT EXISTS stationwise;
REVOKE ALL ON SCHEMA stationwise FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS stationwise.events (
  id text PRIMARY KEY,
  sequence bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  data jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS stationwise.receipts (
  actor text NOT NULL,
  request_id text NOT NULL,
  digest text NOT NULL,
  PRIMARY KEY (actor, request_id)
);
CREATE TABLE IF NOT EXISTS stationwise.upload_parts (
  request_id text NOT NULL,
  part integer NOT NULL,
  total integer NOT NULL,
  data bytea NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '1 hour',
  PRIMARY KEY (request_id, part)
);
REVOKE ALL ON ALL TABLES IN SCHEMA stationwise FROM PUBLIC, anon, authenticated;

-- The app connection is a dedicated login role, provisioned separately.
ALTER TABLE stationwise.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE stationwise.receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE stationwise.upload_parts ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'stationwise_app') THEN
    CREATE ROLE stationwise_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
  END IF;
END $$;
GRANT USAGE ON SCHEMA stationwise TO stationwise_app;
GRANT SELECT, INSERT, UPDATE ON stationwise.events, stationwise.receipts TO stationwise_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON stationwise.upload_parts TO stationwise_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA stationwise TO stationwise_app;

-- The server enforces event-level organizer and volunteer authorization.
CREATE POLICY stationwise_app_access ON stationwise.events
  TO stationwise_app USING (true) WITH CHECK (true);
CREATE POLICY stationwise_app_access ON stationwise.receipts
  TO stationwise_app USING (true) WITH CHECK (true);
CREATE POLICY stationwise_app_access ON stationwise.upload_parts
  TO stationwise_app USING (true) WITH CHECK (true);
