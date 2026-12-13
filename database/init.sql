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
  status        TEXT NOT NULL DEFAULT 'available'
                CHECK (status IN ('available', 'claimed', 'picked_up')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Photos of a listing. The image files are stored on disk; this table only holds their names.
CREATE TABLE listing_photos (
  id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Deleting a listing deletes these rows too. (The files are removed by our code.)
  listing_id  INTEGER NOT NULL REFERENCES listings (id) ON DELETE CASCADE,
  filename    TEXT NOT NULL UNIQUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
