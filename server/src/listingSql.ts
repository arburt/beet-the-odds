// How listings are read from the database, shared by the listing routers
// (routes/listings.ts, routes/claims.ts and routes/listingPhotos.ts).
import type { ListingInput } from './validation.ts';

// One listing, as LISTING_COLUMNS below returns it. The client's Listing type in
// client/src/listings.ts has the same fields, so a change here needs one there too.
export interface ListingRow {
  id: number;
  userId: number;
  donorName: string | null;
  title: string;
  description: string | null;
  // ListingInput['category'] means "whatever type the category field has in ListingInput".
  category: ListingInput['category'];
  condition: ListingInput['condition'];
  pounds: number;
  pickupFrom: string;
  pickupUntil: string;
  bestBefore: string | null;
  needsCold: boolean;
  address: string;
  city: string;
  state: string;
  zip: string;
  // pg turns TIMESTAMPTZ columns into JavaScript Date objects.
  createdAt: Date;
  claimedBy: number | null;
  claimedAt: Date | null;
  pickedUpAt: Date | null;
  latitude: number | null;
  longitude: number | null;
  exactLocation: boolean;
  status: 'available' | 'claimed' | 'picked_up';
  coverPhoto: string | null;
  // Only when searching near a ZIP code. "?" means the property may be missing.
  distanceMiles?: number;
}

// The columns every listing response includes, shared by the routes below.
// "l" and "u" are short names for the two tables, set in LISTING_FROM.
// ::text sends dates as plain "2026-12-31" text. Without it, the pg library turns
// them into JavaScript Date objects at midnight, which can shift by a day in some time zones.
// Where a listing is: its own looked-up location if it has one, or else its ZIP code's
// center. COALESCE gives the first of its values that isn't null.
export const LISTING_LATITUDE = 'COALESCE(l.latitude, lz.latitude)';
export const LISTING_LONGITUDE = 'COALESCE(l.longitude, lz.longitude)';

export const LISTING_COLUMNS = `
  l.id, l.user_id AS "userId", u.entity_name AS "donorName",
  l.title, l.description, l.category, l.condition, l.pounds,
  l.pickup_from::text AS "pickupFrom", l.pickup_until::text AS "pickupUntil",
  l.best_before::text AS "bestBefore", l.needs_cold AS "needsCold",
  l.address, l.city, l.state, l.zip, l.created_at AS "createdAt",
  l.claimed_by AS "claimedBy", l.claimed_at AS "claimedAt", l.picked_up_at AS "pickedUpAt",
  ${LISTING_LATITUDE} AS latitude, ${LISTING_LONGITUDE} AS longitude,
  l.latitude IS NOT NULL AS "exactLocation",
  CASE
    WHEN l.picked_up_at IS NOT NULL THEN 'picked_up'
    WHEN l.claimed_at IS NOT NULL THEN 'claimed'
    ELSE 'available'
  END AS status,
  (SELECT filename FROM listing_photos p WHERE p.listing_id = l.id ORDER BY p.id LIMIT 1) AS "coverPhoto"`;

// "status" above is worked out from the claim dates (see init.sql).
// CASE is SQL's if / else if / else: the first WHEN that's true wins.
// "coverPhoto" is a query inside the query: the first photo of each listing, or null.

// JOIN adds the matching user row to each listing, so we can show the donor's name.
// LEFT JOIN adds the ZIP code's center point for the map. "LEFT" keeps listings whose
// ZIP code isn't in our table; their latitude and longitude are just null.
export const LISTING_FROM = `FROM listings l
  JOIN users u ON u.id = l.user_id
  LEFT JOIN zip_codes lz ON lz.zip = l.zip`;
