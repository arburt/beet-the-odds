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
