import { Router } from 'express';
import { db } from '../db.ts';
import { getUserId, requireAuth, requireDonor } from '../auth.ts';
import { checkListingId, listingFiltersSchema, listingSchema, parseOr400, type ListingInput } from '../validation.ts';
import { deletePhotoFile } from '../photos.ts';
import { geocodeAddress, type Coordinates } from '../geocode.ts';
import { LISTING_COLUMNS, LISTING_FROM, LISTING_LATITUDE, LISTING_LONGITUDE, type ListingRow } from '../listingSql.ts';

// Creating, reading, editing and deleting listings.
// Claims are in claims.ts, and photo uploads in listingPhotos.ts.
const router = Router();

// Checks the :id in this router's paths and stores it in res.locals.listingId (see validation.ts).
router.param('id', checkListingId);

// The contact details one person sees about the other once food is claimed.
// Profile fields are optional, so any of these can be null.
interface Contact {
  name: string | null;
  contactName: string | null;
  email: string | null;
  phone: string | null;
}

// GET /api/listings - listings anyone can still claim, with optional filters from the URL.
// Newest first, or nearest first when searching near a ZIP code.
router.get('/', async (req, res) => {
  const filters = parseOr400(listingFiltersSchema, req.query, res);
  if (!filters) {
    return;
  }

  // We build the query from pieces, because which filters are used changes each time.
  // Only our own fixed SQL text goes into these strings. Anything the user typed goes
  // into params and reaches the query as $1, $2, ..., so it can never change the SQL itself.
  const conditions = ['l.claimed_at IS NULL', 'l.pickup_until >= CURRENT_DATE'];
  const params: unknown[] = [];

  // Adds a value to params and returns its placeholder. The first value becomes "$1", and so on.
  function addParam(value: unknown): string {
    params.push(value);
    return `$${params.length}`;
  }

  if (filters.category) {
    conditions.push(`l.category = ${addParam(filters.category)}`);
  }

  if (filters.condition) {
    conditions.push(`l.condition = ${addParam(filters.condition)}`);
  }

  if (filters.q) {
    const pattern = addParam(`%${filters.q}%`);
    conditions.push(`(l.title ILIKE ${pattern} OR l.description ILIKE ${pattern})`);
  }

  if (filters.noCold) {
    conditions.push('l.needs_cold = false');
  }

  // Distance search. Without one, this stays empty and the order is newest first.
  let distanceColumn = '';
  let orderBy = 'l.created_at DESC';

  if (filters.near) {
    const origin = await db.query<{ latitude: number; longitude: number }>(
      'SELECT latitude, longitude FROM zip_codes WHERE zip = $1',
      [filters.near]
    );
    if (origin.rowCount === 0) {
      res.status(400).json({ error: 'Please fix the highlighted fields', fields: { near: ["We don't recognize that ZIP code"] } });
      return;
    }

    // Measured from the center of the searched ZIP code to each listing's location.
    const { latitude, longitude } = origin.rows[0];
    const distance = `miles_between(${addParam(latitude)}, ${addParam(longitude)}, ${LISTING_LATITUDE}, ${LISTING_LONGITUDE})`;
    // Listings with no known location can't be measured, so leave them out.
    conditions.push(`${LISTING_LATITUDE} IS NOT NULL`);
    // round() gives a "numeric", which pg sends as text, so ::float makes it a number again.
    distanceColumn = `, round(${distance}::numeric, 1)::float AS "distanceMiles"`;
    orderBy = '"distanceMiles"';

    if (filters.maxMiles) {
      conditions.push(`${distance} <= ${addParam(filters.maxMiles)}`);
    }
  }

  const result = await db.query<ListingRow>(
    `SELECT ${LISTING_COLUMNS}${distanceColumn}
     ${LISTING_FROM}
     WHERE ${conditions.join(' AND ')}
     ORDER BY ${orderBy}`,
    params
  );
  res.json(result.rows);
});

// GET /api/listings/mine - the logged-in donor's own listings.
// This must come before /:id, or Express would treat "mine" as an ID.
router.get('/mine', requireAuth, async (req, res) => {
  const result = await db.query<ListingRow>(
    `SELECT ${LISTING_COLUMNS} ${LISTING_FROM} WHERE l.user_id = $1 ORDER BY l.created_at DESC`,
    [res.locals.userId]
  );
  res.json(result.rows);
});

// The contact details of one user (see Contact above), or null if there's no such user.
async function getContact(userId: number): Promise<Contact | null> {
  const result = await db.query<Contact>(
    `SELECT entity_name AS "name", contact_name AS "contactName", email, phone
     FROM users WHERE id = $1`,
    [userId]
  );
  return result.rows[0] ?? null;
}

// GET /api/listings/:id - one listing
router.get('/:id', async (req, res) => {
  const result = await db.query<ListingRow>(`SELECT ${LISTING_COLUMNS} ${LISTING_FROM} WHERE l.id = $1`, [
    res.locals.listingId,
  ]);
  const listing = result.rows[0];

  if (!listing) {
    res.status(404).json({ error: 'Listing not found' });
    return;
  }

  // A listing can have several photos, so they come from a second query.
  const photos = await db.query<{ id: number; filename: string }>(
    'SELECT id, filename FROM listing_photos WHERE listing_id = $1 ORDER BY id',
    [res.locals.listingId]
  );

  // Contact details go only to the two people involved in a claim:
  // the recipient who claimed it sees the donor, and the donor sees the recipient.
  // Everyone else gets null. getUserId doesn't require a login, so visitors can still see the page.
  const viewerId = getUserId(req);
  let contact = null;
  if (viewerId !== null && viewerId === listing.claimedBy) {
    contact = await getContact(listing.userId);
  } else if (viewerId !== null && viewerId === listing.userId && listing.claimedBy !== null) {
    contact = await getContact(listing.claimedBy);
  }

  res.json({ ...listing, photos: photos.rows, contact });
});

// A listing's 15 values, in the column order the INSERT and UPDATE below both use.
function listingValues(listing: ListingInput, location: Coordinates | null) {
  return [
    listing.title,
    listing.description,
    listing.category,
    listing.condition,
    listing.pounds,
    listing.pickupFrom,
    listing.pickupUntil,
    listing.bestBefore,
    listing.needsCold,
    listing.address,
    listing.city,
    listing.state,
    listing.zip,
    // ?. gives undefined if location is null, and ?? turns that into null for the database.
    location?.latitude ?? null,
    location?.longitude ?? null,
  ];
}

// POST /api/listings - create a listing (donors only)
// Middleware runs in order: first requireAuth, then requireDonor, then this function.
router.post('/', requireAuth, requireDonor, async (req, res) => {
  const listing = parseOr400(listingSchema, req.body, res);
  if (!listing) {
    return;
  }

  // Look up the address once, now. null means it wasn't found (the ZIP code's center is used).
  const location = await geocodeAddress(listing);

  const created = await db.query<{ id: number }>(
    `INSERT INTO listings (user_id, title, description, category, condition, pounds,
       pickup_from, pickup_until, best_before, needs_cold, address, city, state, zip,
       latitude, longitude)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
     RETURNING id`,
    // "..." spreads the 15 values out into this list, after the user ID.
    [res.locals.userId, ...listingValues(listing, location)]
  );
  res.status(201).json(created.rows[0]);
});

// PUT /api/listings/:id - edit a listing (its owner only)
router.put('/:id', requireAuth, async (req, res) => {
  const listing = parseOr400(listingSchema, req.body, res);
  if (!listing) {
    return;
  }

  // Look the address up again, in case it changed.
  const location = await geocodeAddress(listing);

  // "AND user_id = $17" means the row only changes if this user owns it.
  // If they don't own it (or it doesn't exist), no rows change and we send 404.
  const updated = await db.query<{ id: number }>(
    `UPDATE listings SET
       title = $1, description = $2, category = $3, condition = $4, pounds = $5,
       pickup_from = $6, pickup_until = $7, best_before = $8, needs_cold = $9,
       address = $10, city = $11, state = $12, zip = $13,
       latitude = $14, longitude = $15
     WHERE id = $16 AND user_id = $17
     RETURNING id`,
    [...listingValues(listing, location), res.locals.listingId, res.locals.userId]
  );

  if (updated.rowCount === 0) {
    res.status(404).json({ error: 'Listing not found' });
    return;
  }
  res.json(updated.rows[0]);
});

// DELETE /api/listings/:id - delete a listing (its owner only)
router.delete('/:id', requireAuth, async (req, res) => {
  // Find this listing's photo files first. Deleting the listing also deletes the photo rows
  // (ON DELETE CASCADE), and then we'd no longer know which files to remove.
  const photos = await db.query<{ filename: string }>(
    `SELECT p.filename FROM listing_photos p JOIN listings l ON l.id = p.listing_id
     WHERE l.id = $1 AND l.user_id = $2`,
    [res.locals.listingId, res.locals.userId]
  );

  const result = await db.query('DELETE FROM listings WHERE id = $1 AND user_id = $2', [
    res.locals.listingId,
    res.locals.userId,
  ]);

  if (result.rowCount === 0) {
    res.status(404).json({ error: 'Listing not found' });
    return;
  }

  for (const photo of photos.rows) {
    await deletePhotoFile(photo.filename);
  }
  res.status(204).end();
});

export default router;
