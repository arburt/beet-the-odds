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

CREATE TABLE listings (
  id         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title      TEXT NOT NULL,
  category   TEXT NOT NULL,
  pounds     INTEGER NOT NULL CHECK (pounds > 0),
  zip        TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Sample data
INSERT INTO listings (title, category, pounds, zip) VALUES
  ('Oddly shaped carrots', 'vegetable', 120, '55101'),
  ('Surplus apples', 'fruit', 300, '55902'),
  ('Extra milk', 'dairy', 80, '54016');
