-- Demo data, so the app has something to show. Runs after init.sql on a new database
-- (Postgres runs the files in /docker-entrypoint-initdb.d in alphabetical order).
-- Keeping it separate from init.sql means a real deployment can leave it out.
--
-- Every demo account's password is: demo-password
-- All names, addresses, phone numbers and emails are made up.

-- Users: 3 donors and 3 recipients
INSERT INTO users
  (username, password_hash, account_type, entity_name, contact_name, email, phone,
   address, city, state, zip, bio, website)
VALUES
  ('demo_sunnyhollow', '$2b$12$wXjRiM7arkYZIrIHUhIkH.UysqedBgaY.IA8dkHcgWS.E1RdFr4BW', 'donor',
   'Sunny Hollow Farm', 'Maria Lindqvist', 'maria@sunnyhollow.example', '(507) 555-0101',
   '4410 Hollow Rd', 'Northfield', 'MN', '55057',
   'Family vegetable farm. We always have more odd-shaped produce than the market wants.', NULL),

  ('demo_riverbend', '$2b$12$wXjRiM7arkYZIrIHUhIkH.UysqedBgaY.IA8dkHcgWS.E1RdFr4BW', 'donor',
   'Riverbend Orchard', 'Tom Okafor', 'tom@riverbend.example', '(651) 555-0102',
   '88 Bluff View Dr', 'Red Wing', 'MN', '55066',
   'Apples, pears and cider. Bruised fruit is still great for sauce and baking.', 'https://riverbend.example'),

  ('demo_northstar', '$2b$12$wXjRiM7arkYZIrIHUhIkH.UysqedBgaY.IA8dkHcgWS.E1RdFr4BW', 'donor',
   'North Star Produce Distributors', 'Dana Whitfield', 'dana@northstar.example', '(651) 555-0103',
   '250 Warehouse Ln', 'Saint Paul', 'MN', '55101',
   NULL, NULL),

  ('demo_prairietable', '$2b$12$wXjRiM7arkYZIrIHUhIkH.UysqedBgaY.IA8dkHcgWS.E1RdFr4BW', 'recipient',
   'Prairie Table Food Shelf', 'Jamal Hassan', 'jamal@prairietable.example', '(507) 555-0104',
   '17 Central Ave', 'Faribault', 'MN', '55021',
   'Serving about 300 families a week. We have a walk-in cooler and a pickup truck.', NULL),

  ('demo_lakeside', '$2b$12$wXjRiM7arkYZIrIHUhIkH.UysqedBgaY.IA8dkHcgWS.E1RdFr4BW', 'recipient',
   'Lakeside Neighbors Pantry', 'Grace Kim', 'grace@lakeside.example', '(612) 555-0105',
   '3021 Lake St', 'Minneapolis', 'MN', '55406',
   NULL, 'https://lakeside.example'),

  ('demo_maplekitchen', '$2b$12$wXjRiM7arkYZIrIHUhIkH.UysqedBgaY.IA8dkHcgWS.E1RdFr4BW', 'recipient',
   'Maple Street Community Kitchen', 'Luis Moreno', 'luis@maplekitchen.example', '(507) 555-0106',
   '402 Maple St', 'Rochester', 'MN', '55902',
   'Free hot meals five days a week. Prepared food and produce are both welcome.', NULL);

-- Listings. Dates are counted from today (CURRENT_DATE + 3 means "3 days from now"),
-- so the demo pickups never end up in the past, whenever the database is created.
-- The user_id comes from looking up the username, because we don't know the ID numbers ahead of time.
INSERT INTO listings
  (user_id, title, description, category, condition, pounds,
   pickup_from, pickup_until, best_before, needs_cold, address, city, state, zip)
VALUES
  ((SELECT id FROM users WHERE username = 'demo_sunnyhollow'),
   'Oddly shaped carrots', 'Forked and twisted, but sweet. Packed in 20 lb bags.',
   'produce', 'imperfect', 120, CURRENT_DATE, CURRENT_DATE + 4, NULL, false,
   '4410 Hollow Rd', 'Northfield', 'MN', '55057'),

  ((SELECT id FROM users WHERE username = 'demo_sunnyhollow'),
   'Mixed winter squash', 'Butternut and acorn, some with scars on the skin.',
   'produce', 'imperfect', 300, CURRENT_DATE + 1, CURRENT_DATE + 7, NULL, false,
   '4410 Hollow Rd', 'Northfield', 'MN', '55057'),

  ((SELECT id FROM users WHERE username = 'demo_sunnyhollow'),
   'Fresh eggs', 'Small and extra-large sizes the store won''t take. 30 dozen.',
   'dairy', 'fresh', 45, CURRENT_DATE, CURRENT_DATE + 2, CURRENT_DATE + 21, true,
   '4410 Hollow Rd', 'Northfield', 'MN', '55057'),

  ((SELECT id FROM users WHERE username = 'demo_riverbend'),
   'Bruised Honeycrisp apples', 'Great for sauce, pies and cider. Bring your own crates if you can.',
   'produce', 'imperfect', 500, CURRENT_DATE + 2, CURRENT_DATE + 9, NULL, false,
   '88 Bluff View Dr', 'Red Wing', 'MN', '55066'),

  ((SELECT id FROM users WHERE username = 'demo_riverbend'),
   'Apple cider (gallon jugs)', 'Unlabeled overrun from our last pressing. 40 gallons.',
   'other', 'near_date', 360, CURRENT_DATE, CURRENT_DATE + 3, CURRENT_DATE + 6, true,
   '88 Bluff View Dr', 'Red Wing', 'MN', '55066'),

  ((SELECT id FROM users WHERE username = 'demo_northstar'),
   'Pallet of bagged salad', 'Short-dated spring mix and romaine. Must stay refrigerated.',
   'produce', 'near_date', 200, CURRENT_DATE, CURRENT_DATE + 1, CURRENT_DATE + 3, true,
   '250 Warehouse Ln', 'Saint Paul', 'MN', '55101'),

  ((SELECT id FROM users WHERE username = 'demo_northstar'),
   'Canned beans and tomatoes', 'Dented cans, all sealed and safe. About 600 cans.',
   'pantry', 'imperfect', 650, CURRENT_DATE + 1, CURRENT_DATE + 14, CURRENT_DATE + 365, false,
   '250 Warehouse Ln', 'Saint Paul', 'MN', '55101'),

  ((SELECT id FROM users WHERE username = 'demo_northstar'),
   'Day-old bread and rolls', 'From a bakery customer who over-ordered. Loading dock door 3.',
   'bakery', 'near_date', 80, CURRENT_DATE, CURRENT_DATE + 1, CURRENT_DATE + 2, false,
   '250 Warehouse Ln', 'Saint Paul', 'MN', '55101');

-- Demo claims by the recipient accounts will be added here in step 9,
-- once the claims table exists.
