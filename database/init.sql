CREATE TABLE users (
  id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT,            -- empty for Google-only accounts
  account_type  TEXT NOT NULL CHECK (account_type IN ('donor', 'recipient')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Profile details, filled in after signing up.
  entity_name   TEXT,            -- farm, food bank, etc.
  contact_name  TEXT,
  email         TEXT,
  phone         TEXT,
  address       TEXT,
  city          TEXT,
  state         TEXT,
  zip           TEXT,
  bio           TEXT,
  website       TEXT
);

-- Links an outside login (like Google) to one of our users.
-- Adding Facebook or X later only means new rows here.
CREATE TABLE oauth_accounts (
  provider         TEXT NOT NULL,
  provider_user_id TEXT NOT NULL,
  user_id          INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  PRIMARY KEY (provider, provider_user_id)
);

-- Food posted by donors. Recipients claim it later (step 9).
CREATE TABLE listings (
  id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Deleting a user also deletes their listings.
  user_id       INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  description   TEXT,
  category      TEXT NOT NULL
                CHECK (category IN ('produce', 'dairy', 'meat', 'bakery', 'pantry', 'prepared', 'other')),
  condition     TEXT NOT NULL CHECK (condition IN ('fresh', 'imperfect', 'near_date')),
  pounds        INTEGER NOT NULL CHECK (pounds > 0),
  -- DATE has no time or time zone, so "pick up by Friday" means Friday everywhere.
  pickup_from   DATE NOT NULL,
  pickup_until  DATE NOT NULL CHECK (pickup_until >= pickup_from),
  best_before   DATE,
  needs_cold    BOOLEAN NOT NULL DEFAULT false,
  address       TEXT NOT NULL,
  city          TEXT NOT NULL,
  state         TEXT NOT NULL,
  zip           TEXT NOT NULL,
  -- The pickup address's location, looked up once when the listing is saved.
  -- Empty if the lookup failed; the server then uses the ZIP code's center instead.
  latitude      DOUBLE PRECISION,
  longitude     DOUBLE PRECISION,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Claims. A listing is claimed whole, by one recipient at a time.
  -- There's no status column: the server works it out from these, so the two can never disagree.
  --   claimed_at empty              -> available
  --   claimed_at set, picked_up_at empty -> claimed
  --   picked_up_at set              -> picked up
  -- If the recipient's account is deleted, claimed_by empties but the dates stay as history.
  claimed_by    INTEGER REFERENCES users (id) ON DELETE SET NULL,
  claimed_at    TIMESTAMPTZ,
  picked_up_at  TIMESTAMPTZ,
  -- Food can't be picked up before someone claims it.
  CHECK (picked_up_at IS NULL OR claimed_at IS NOT NULL)
);

-- Photos of a listing. The image files are stored on disk; this table only holds their names.
CREATE TABLE listing_photos (
  id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Deleting a listing deletes these rows too. (The files are removed by our code.)
  listing_id  INTEGER NOT NULL REFERENCES listings (id) ON DELETE CASCADE,
  filename    TEXT NOT NULL UNIQUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- The center point of every US ZIP code area, for "within X miles" searches.
-- From the US Census Bureau's 2024 Gazetteer files (public domain).
CREATE TABLE zip_codes (
  zip        TEXT PRIMARY KEY,
  latitude   DOUBLE PRECISION NOT NULL,
  longitude  DOUBLE PRECISION NOT NULL
);

-- compose.yaml mounts database/zip_codes.csv at this path. HEADER skips the first line.
COPY zip_codes FROM '/data/zip_codes.csv' WITH (FORMAT csv, HEADER true);

-- Distance in miles between two points, using the haversine formula.
-- The Earth is curved, so we can't just use Pythagoras on latitude and longitude:
-- haversine measures along the surface of a sphere (radius 3958.8 miles).
-- IMMUTABLE tells PostgreSQL the same inputs always give the same answer.
CREATE FUNCTION miles_between(lat1 DOUBLE PRECISION, lon1 DOUBLE PRECISION,
                              lat2 DOUBLE PRECISION, lon2 DOUBLE PRECISION)
RETURNS DOUBLE PRECISION
LANGUAGE sql IMMUTABLE
RETURN 2 * 3958.8 * asin(sqrt(
  sin(radians(lat2 - lat1) / 2) ^ 2
  + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lon2 - lon1) / 2) ^ 2
));
