-- Demo data, so the app has something to show. Runs after init.sql on a new database
-- (Postgres runs the files in /docker-entrypoint-initdb.d in alphabetical order).
-- Keeping it separate from init.sql means a real deployment can leave it out.
--
-- Every demo account's password is: demo-password
-- All names, addresses, phone numbers and emails are made up.
-- The photos are in server/demo-photos (credits in server/demo-photos/CREDITS.md).

-- Users: 5 donors and 3 recipients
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

  ('demo_goldencrust', '$2b$12$wXjRiM7arkYZIrIHUhIkH.UysqedBgaY.IA8dkHcgWS.E1RdFr4BW', 'donor',
   'Golden Crust Bakery', 'Priya Natarajan', 'priya@goldencrust.example', '(507) 555-0107',
   '115 Front St', 'Mankato', 'MN', '56001',
   'Neighborhood bakery and cafe. Whatever doesn''t sell by closing goes to people who need it.', NULL),

  ('demo_willowcreek', '$2b$12$wXjRiM7arkYZIrIHUhIkH.UysqedBgaY.IA8dkHcgWS.E1RdFr4BW', 'donor',
   'Willow Creek Dairy & Meats', 'Erik Johansson', 'erik@willowcreek.example', '(507) 555-0108',
   '6020 County Rd 45', 'Owatonna', 'MN', '55060',
   'Dairy farm with a small on-site butcher shop.', 'https://willowcreek.example'),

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
--
-- Each row in "demo" has the donor's username instead of an ID, because we don't know
-- the ID numbers ahead of time. The JOIN looks up each username's ID, and the pickup
-- address is copied from that donor's profile.
INSERT INTO listings
  (user_id, title, description, category, condition, pounds,
   pickup_from, pickup_until, best_before, needs_cold, address, city, state, zip)
SELECT u.id, demo.title, demo.description, demo.category, demo.condition, demo.pounds,
       CURRENT_DATE + demo.starts_in, CURRENT_DATE + demo.ends_in,
       CURRENT_DATE + demo.best_before_in, demo.needs_cold,
       u.address, u.city, u.state, u.zip
FROM (VALUES
  -- (donor, title, description, category, condition, pounds,
  --  pickup starts in N days, ends in N days, best before in N days (or NULL), needs cold)

  -- Sunny Hollow Farm
  ('demo_sunnyhollow', 'Oddly shaped carrots',
   'Forked and twisted, but sweet. Packed in 20 lb bags.',
   'produce', 'imperfect', 120, 0, 4, NULL, false),
  ('demo_sunnyhollow', 'Mixed winter squash',
   'Acorn, delicata, kabocha and pumpkins. Some have scars on the skin.',
   'produce', 'imperfect', 300, 1, 7, NULL, false),
  ('demo_sunnyhollow', 'Fresh eggs, mixed sizes',
   'Small and extra-large eggs the store won''t take. 30 dozen.',
   'dairy', 'fresh', 45, 0, 2, 21, true),
  ('demo_sunnyhollow', 'Cracked tomatoes',
   'Split from heavy rain. Fine for sauce, salsa or soup if used this week.',
   'produce', 'imperfect', 90, 0, 2, 4, false),
  ('demo_sunnyhollow', 'Curly kale bunches',
   'Picked this morning. About 150 bunches.',
   'produce', 'fresh', 75, 0, 3, 6, true),
  ('demo_sunnyhollow', 'Small red potatoes',
   'Too small for the market. Great roasted whole.',
   'produce', 'imperfect', 400, 2, 10, NULL, false),
  ('demo_sunnyhollow', 'Oversized zucchini',
   'They grew faster than we could pick them. Good for bread, soup and grilling.',
   'produce', 'imperfect', 150, 0, 5, NULL, false),

  -- Riverbend Orchard
  ('demo_riverbend', 'Bruised apples',
   'Windfalls and seconds with spots and bruises. Great for sauce, pies and cider. Bring crates if you can.',
   'produce', 'imperfect', 500, 2, 9, NULL, false),
  ('demo_riverbend', 'Apple cider (gallon jugs)',
   'Unlabeled overrun from our last pressing. 40 gallons.',
   'other', 'near_date', 360, 0, 3, 6, true),
  ('demo_riverbend', 'Pears with scuffed skin',
   'Rubbed by branches in the wind. Ripe and sweet inside.',
   'produce', 'imperfect', 180, 1, 6, NULL, false),
  ('demo_riverbend', 'Ripe Italian plums',
   'Ready to eat now. Need to go within a few days.',
   'produce', 'near_date', 60, 0, 2, 4, false),
  ('demo_riverbend', 'Honey jars with misprinted labels',
   'Our wildflower honey, but the labels came out crooked. 48 jars.',
   'pantry', 'imperfect', 72, 0, 21, 365, false),

  -- North Star Produce Distributors
  ('demo_northstar', 'Pallet of bagged salad',
   'Short-dated spring mix, romaine and shredded iceberg. Must stay refrigerated.',
   'produce', 'near_date', 200, 0, 1, 3, true),
  ('demo_northstar', 'Canned vegetables and beans',
   'Overstock, plus some cans with dents. All sealed and safe. About 600 cans.',
   'pantry', 'imperfect', 650, 1, 14, 365, false),
  ('demo_northstar', 'Day-old bread',
   'From a bakery customer who over-ordered. Loading dock door 3.',
   'bakery', 'near_date', 80, 0, 1, 2, false),
  ('demo_northstar', 'Very ripe bananas',
   'Spotty and soft. Perfect for banana bread and smoothies.',
   'produce', 'near_date', 220, 0, 2, 3, false),
  ('demo_northstar', 'Yellow onions',
   'A full pallet a store canceled. 50 lb sacks.',
   'produce', 'fresh', 1000, 1, 10, NULL, false),
  ('demo_northstar', 'Oranges (overstock)',
   'Navel oranges from a canceled order. In 40 lb cases.',
   'produce', 'fresh', 480, 0, 7, NULL, false),
  ('demo_northstar', 'Red bell peppers',
   'Some are soft in spots. Sort before use.',
   'produce', 'near_date', 120, 0, 3, 5, true),
  ('demo_northstar', 'Cereal with crushed boxes',
   'Boxes were damaged in shipping. The bags inside are sealed.',
   'pantry', 'imperfect', 140, 1, 14, 180, false),

  -- Golden Crust Bakery
  ('demo_goldencrust', 'Sesame and plain bagels',
   'Baked yesterday. About 20 dozen. Freeze well.',
   'bakery', 'near_date', 50, 0, 1, 3, false),
  ('demo_goldencrust', 'Muffins and pastries',
   'Blueberry, bran and banana muffins from today''s case.',
   'bakery', 'near_date', 25, 0, 1, 2, false),
  ('demo_goldencrust', 'Wraps and sandwiches',
   'Made fresh this morning. Must stay cold and be served within a day.',
   'prepared', 'near_date', 30, 0, 0, 1, true),

  -- Willow Creek Dairy & Meats
  ('demo_willowcreek', 'Yogurt cups near their date',
   'Plain and vanilla, 6 oz cups. Keep refrigerated.',
   'dairy', 'near_date', 90, 0, 3, 7, true),
  ('demo_willowcreek', 'Frozen ground beef',
   'Packages with misprinted labels. Frozen solid, so bring coolers.',
   'meat', 'imperfect', 150, 1, 14, 90, true)
) AS demo (username, title, description, category, condition, pounds,
           starts_in, ends_in, best_before_in, needs_cold)
JOIN users u ON u.username = demo.username;

-- One photo per demo listing, matched by title. The files are in server/demo-photos.
INSERT INTO listing_photos (listing_id, filename)
SELECT l.id, demo.filename
FROM (VALUES
  ('Oddly shaped carrots', 'demo-carrots.jpg'),
  ('Mixed winter squash', 'demo-squash.jpg'),
  ('Fresh eggs, mixed sizes', 'demo-eggs.jpg'),
  ('Cracked tomatoes', 'demo-tomatoes.jpg'),
  ('Curly kale bunches', 'demo-greens.jpg'),
  ('Small red potatoes', 'demo-potatoes.jpg'),
  ('Oversized zucchini', 'demo-zucchini.jpg'),
  ('Bruised apples', 'demo-apples.jpg'),
  ('Apple cider (gallon jugs)', 'demo-cider.jpg'),
  ('Pears with scuffed skin', 'demo-pears.jpg'),
  ('Ripe Italian plums', 'demo-plums.jpg'),
  ('Honey jars with misprinted labels', 'demo-honey.jpg'),
  ('Pallet of bagged salad', 'demo-salad.jpg'),
  ('Canned vegetables and beans', 'demo-cans.jpg'),
  ('Day-old bread', 'demo-bread.jpg'),
  ('Very ripe bananas', 'demo-bananas.jpg'),
  ('Yellow onions', 'demo-onions.jpg'),
  ('Oranges (overstock)', 'demo-oranges.jpg'),
  ('Red bell peppers', 'demo-peppers.jpg'),
  ('Cereal with crushed boxes', 'demo-cereal.jpg'),
  ('Sesame and plain bagels', 'demo-bagels.jpg'),
  ('Muffins and pastries', 'demo-muffins.jpg'),
  ('Wraps and sandwiches', 'demo-sandwiches.jpg'),
  ('Yogurt cups near their date', 'demo-yogurt.jpg'),
  ('Frozen ground beef', 'demo-beef.jpg')
) AS demo (title, filename)
JOIN listings l ON l.title = demo.title
-- Only match demo donors' listings, in case a real user posts one with the same title.
JOIN users u ON u.id = l.user_id AND u.username LIKE 'demo\_%';

-- Demo listing locations, looked up once with the US Census Geocoder and saved here,
-- so setting up a fresh database never calls the service. The other demo donors use
-- made-up street names the geocoder can't find, so their listings fall back to their
-- ZIP code's center (which shows that fallback working).
UPDATE listings l
SET latitude = demo.latitude, longitude = demo.longitude
FROM (VALUES
  ('demo_goldencrust', 44.167334483274, -94.002558177739),
  ('demo_willowcreek', 44.007288569047, -93.226095294025)
) AS demo (username, latitude, longitude)
JOIN users u ON u.username = demo.username
WHERE l.user_id = u.id;

-- Demo claims: some listings claimed by the demo recipients, and two already picked up.
-- claimed_days_ago / picked_up_days_ago set the dates; NULL means "not picked up yet".
UPDATE listings l
SET claimed_by = r.id,
    claimed_at = now() - demo.claimed_days_ago * interval '1 day',
    picked_up_at = now() - demo.picked_up_days_ago * interval '1 day'
FROM (VALUES
  ('Small red potatoes',          'demo_prairietable', 2, 1),
  ('Day-old bread',               'demo_prairietable', 1, NULL),
  ('Canned vegetables and beans', 'demo_lakeside',     3, 2),
  ('Very ripe bananas',           'demo_lakeside',     1, NULL),
  ('Bruised apples',              'demo_maplekitchen', 1, NULL),
  ('Yogurt cups near their date', 'demo_maplekitchen', 0, NULL)
) AS demo (title, recipient, claimed_days_ago, picked_up_days_ago)
JOIN users r ON r.username = demo.recipient
WHERE l.title = demo.title
  -- Only demo donors' listings, as above.
  AND l.user_id IN (SELECT id FROM users WHERE username LIKE 'demo\_%');
