# Beet the Odds

A food-rescue web app. Farms and food distributors post surplus or "imperfect" food that would
otherwise go to waste: odd-shaped carrots, bruised apples, day-old bread, yogurt near its date.
Food banks and nonprofits find it, claim it, and pick it up.

Built as a full-stack portfolio project: Vue and TypeScript in the browser, Node and Express with
PostgreSQL on the server, each running in its own Docker container.

## Features

- **Two kinds of accounts.** *Donors* post food, and *recipients* (food banks and nonprofits)
  claim it. Sign up with a username and password, or with Google.
- **Listings with photos.** Category, condition, weight, pickup window, best-before date, whether it
  needs cold transport, and up to five photos.
- **Claims.** A listing goes from *available* to *claimed* to *picked up*. Once it's claimed, the
  donor and the recipient each see the other's contact details, and nobody else does. Either side
  can cancel before pickup.
- **Search.** Filter by text, category, condition, and cold transport, or search within a distance
  of a ZIP code with results sorted nearest first. Filters apply as you type and are kept in the
  URL, so searches can be bookmarked and shared.
- **Maps.** A map of the search results, with one numbered pin per location, and a small map on
  each listing.
- **Light and dark themes** in earth tones, following the system setting by default.

## Tech stack

| Part | Built with |
|---|---|
| Client | Vue 3, TypeScript, Vue Router, Vite, Leaflet, plain CSS |
| Server | Node.js, Express 5, TypeScript, Zod, multer, JSON Web Tokens |
| Database | PostgreSQL 18, raw SQL through `pg` (no ORM) |
| Tests | Vitest and Supertest |
| Running it | Docker Compose: separate client, server, and database containers |

## Notable decisions

- **Claims are race-safe.** Claiming is a single `UPDATE ... WHERE claimed_at IS NULL`, so when two
  recipients click *Claim* at the same moment, the database lets exactly one win and the other
  gets a clear "already claimed" answer.
- **A listing's status is worked out, not stored.** It comes from the claim and pickup dates, so a
  status column can never disagree with them.
- **Ownership is checked in the query itself** (`WHERE id = $1 AND user_id = $2`). Someone else's
  listing answers *404 Not found* instead of *403 Forbidden*, so strangers can't confirm it exists.
- **Locations need no API keys.** Each address is looked up once, when the listing is saved, with
  the free US Census Geocoder, and the result is stored. If the lookup fails, the listing falls
  back to its ZIP code's center from a 33,000-row Census table, and posting food never fails
  because an outside service is down. Distances use the haversine formula in a SQL function.
- **The map is gentle on OpenStreetMap's free tile servers.** It is attributed, it is built once
  per page (filters only swap the pins), and it relies on the browser's cache with no prefetching.
  A real launch should move to a commercial tile provider, as OSM's usage policy asks.
- **All input is checked on the server with Zod**, including the geocoder's answers, and SQL always
  uses parameters, never pasted-in text. The search filters build their `WHERE` clause from
  fixed pieces of SQL, with every user-supplied value passed as a parameter.
- **Errors never leak details.** One error handler answers in JSON, logs the full error on the
  server, and sends the client only a general message.
- **Uploads are handled defensively:** random file names, an image-type allowlist, a size limit,
  and `X-Content-Type-Options: nosniff`.
- **The demo stays fresh.** The server moves the demo listings' dates forward each day, so the
  demo never fills up with expired food.

## Running it locally

You need [Docker](https://www.docker.com/) with Docker Compose.

1. Copy the example settings and fill them in:

   ```sh
   cp .env.example .env
   ```

   | Setting | What it's for |
   |---|---|
   | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | The database login. Choose your own password. |
   | `JWT_SECRET` | Signs login tokens. Use a long random string. |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in. Optional: the placeholder values let the app start, and only the Google button won't work. |

   For Google sign-in, create an OAuth client in the Google Cloud console and add
   `http://localhost:5173/api/auth/google/callback` as an authorized redirect URI.

2. Start everything:

   ```sh
   docker compose up --build
   ```

3. Open <http://localhost:5173>.

The first start creates the database and fills it with demo data. That data lives in a Docker
volume, so it survives restarts. To start over from scratch, run `docker compose down -v`, which
**deletes all data**.

### Demo accounts

Every demo account's password is `demo-password`.

| Username | Kind | Organization |
|---|---|---|
| `demo_sunnyhollow` | Donor | Sunny Hollow Farm, Northfield |
| `demo_riverbend` | Donor | Riverbend Orchard, Red Wing |
| `demo_northstar` | Donor | North Star Produce Distributors, Saint Paul |
| `demo_goldencrust` | Donor | Golden Crust Bakery, Mankato |
| `demo_willowcreek` | Donor | Willow Creek Dairy & Meats, Owatonna |
| `demo_prairietable` | Recipient | Prairie Table Food Shelf, Faribault |
| `demo_lakeside` | Recipient | Lakeside Neighbors Pantry, Minneapolis |
| `demo_maplekitchen` | Recipient | Maple Street Community Kitchen, Rochester |

Some listings are already claimed, and two have been picked up, so every screen has something to
show. Log in as `demo_lakeside` and open **My claims** to see a recipient's view.

## Tests

```sh
# Type-checks the client and the server. A type error stops the build.
docker compose build

# Runs every server test in a fresh container, against the database.
docker compose run --rm server-tests
```

The server tests cover accounts and Google sign-in, profiles, listings, photo uploads, claims,
search and distance, error handling, and the demo refresh. The address lookup is replaced with a
fake during tests, so they never call the real Census service.

## Project layout

```
client/            Vue app
  src/views/       one file per page
  src/components/  the map and the theme toggle
server/            Express API
  src/routes/      routes, each with its tests beside it
  demo-photos/     photos for the demo listings, with CREDITS.md
database/
  init.sql         tables, constraints, and the distance function
  seed.sql         demo accounts, listings, and claims
  zip_codes.csv    ZIP code centers from the Census Bureau
compose.yaml       the three containers, plus the test runner
```

## Data and credits

- ZIP code locations: [US Census Bureau 2024 Gazetteer files](https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html) (public domain).
- Address lookup: [US Census Geocoder](https://geocoding.geo.census.gov/).
- Map tiles: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
- Demo photos: various photographers under Creative Commons licenses, listed in
  [server/demo-photos/CREDITS.md](server/demo-photos/CREDITS.md).
