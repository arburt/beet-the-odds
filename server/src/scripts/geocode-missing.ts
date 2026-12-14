// One-off script: looks up the location of every listing that doesn't have one yet,
// such as listings saved before address lookup existed.
// Run it inside the server container:
//   docker compose exec server node src/scripts/geocode-missing.ts
import { db } from '../db.ts';
import { geocodeAddress } from '../geocode.ts';

// Wait between lookups, to go easy on a free service.
const PAUSE_MS = 1000;

const missing = await db.query<{ id: number; address: string; city: string; state: string; zip: string }>(
  'SELECT id, address, city, state, zip FROM listings WHERE latitude IS NULL ORDER BY id'
);
console.log(`${missing.rowCount} listings to look up`);

// Several listings often share an address (a farm posting more than once).
// Remember each answer, so every address is only looked up once.
const answers = new Map<string, Awaited<ReturnType<typeof geocodeAddress>>>();

for (const listing of missing.rows) {
  const key = `${listing.address}|${listing.city}|${listing.state}|${listing.zip}`.toLowerCase();
  if (!answers.has(key)) {
    answers.set(key, await geocodeAddress(listing));
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }

  const location = answers.get(key);
  if (location) {
    await db.query('UPDATE listings SET latitude = $1, longitude = $2 WHERE id = $3', [
      location.latitude,
      location.longitude,
      listing.id,
    ]);
    console.log(`#${listing.id} found: ${listing.address}, ${listing.city}`);
  } else {
    console.log(`#${listing.id} not found (keeps the ZIP code center): ${listing.address}, ${listing.city}`);
  }
}

await db.end();
