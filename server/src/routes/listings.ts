import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db.ts';
import { getUserId, requireAuth, requireDonor, requireRecipient } from '../auth.ts';
import { idParamSchema, listingFiltersSchema, listingSchema, parseOr400, type ListingInput } from '../validation.ts';
import { MAX_PHOTOS_PER_LISTING, deletePhotoFile, receivePhoto } from '../photos.ts';
import { geocodeAddress, type Coordinates } from '../geocode.ts';

const router = Router();

// Runs before every route in this file whose path has :id in it (/:id, /:id/claim, ...),
// so the ID is checked in one place instead of in every route.
// value is the text from the URL, like "42" or "abc".
//   A valid ID: store the number in res.locals.listingId, then let the route run.
//   Anything else: no listing can have that ID, so answer 404 right here.
router.param('id', (req, res, next, value: string) => {
  const id = idParamSchema.safeParse(value);
  if (!id.success) {
    res.status(404).json({ error: 'Listing not found' });
    return; // no next(): the route never runs
  }
  res.locals.listingId = id.data;
  next();
});

// One listing, as LISTING_COLUMNS below returns it. (The client has a matching Listing type.)
interface ListingRow {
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

// The contact details one person sees about the other once food is claimed.
// Profile fields are optional, so any of these can be null.
interface Contact {
  name: string | null;
  contactName: string | null;
  email: string | null;
  phone: string | null;
}

// The columns every listing response includes, shared by the routes below.
// "l" and "u" are short names for the two tables, set in LISTING_FROM.
// ::text sends dates as plain "2026-12-31" text. Without it, the pg library turns
// them into JavaScript Date objects at midnight, which can shift by a day in some time zones.
// Where a listing is: its own looked-up location if it has one, or else its ZIP code's
// center. COALESCE gives the first of its values that isn't null.
const LISTING_LATITUDE = 'COALESCE(l.latitude, lz.latitude)';
const LISTING_LONGITUDE = 'COALESCE(l.longitude, lz.longitude)';

const LISTING_COLUMNS = `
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
const LISTING_FROM = `FROM listings l
  JOIN users u ON u.id = l.user_id
  LEFT JOIN zip_codes lz ON lz.zip = l.zip`;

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

// GET /api/listings/claimed - the listings the logged-in recipient has claimed, newest claim first.
// Like /mine, this must come before /:id.
router.get('/claimed', requireAuth, async (req, res) => {
  const result = await db.query<ListingRow>(
    `SELECT ${LISTING_COLUMNS} ${LISTING_FROM} WHERE l.claimed_by = $1 ORDER BY l.claimed_at DESC`,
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

// Middleware for the photo routes: only lets the listing's owner through.
// router.param('id') has already checked the ID and stored it in res.locals.listingId.
async function requireListingOwner(req: Request, res: Response, next: NextFunction) {
  const result = await db.query('SELECT id FROM listings WHERE id = $1 AND user_id = $2', [
    res.locals.listingId,
    res.locals.userId,
  ]);
  if (result.rowCount === 0) {
    res.status(404).json({ error: 'Listing not found' });
    return;
  }

  next();
}

// Middleware: stops the upload if the listing already has the most photos allowed.
async function requirePhotoSpace(req: Request, res: Response, next: NextFunction) {
  const result = await db.query<{ count: number }>(
    'SELECT count(*)::int AS count FROM listing_photos WHERE listing_id = $1',
    [res.locals.listingId]
  );
  if (result.rows[0].count >= MAX_PHOTOS_PER_LISTING) {
    res.status(400).json({ error: `A listing can have at most ${MAX_PHOTOS_PER_LISTING} photos` });
    return;
  }
  next();
}

// POST /api/listings/:id/photos - add one photo (the listing's owner only).
// Each step can stop the request. The checks come before receivePhoto,
// so a stranger's file is never even saved to disk.
router.post(
  '/:id/photos',
  requireAuth,
  requireListingOwner,
  requirePhotoSpace,
  receivePhoto,
  async (req, res) => {
    // receivePhoto has saved the file, and req.file describes it.
    // The ! tells TypeScript "this can't be undefined": receivePhoto already checked.
    const filename = req.file!.filename;

    try {
      const saved = await db.query<{ id: number; filename: string }>(
        'INSERT INTO listing_photos (listing_id, filename) VALUES ($1, $2) RETURNING id, filename',
        [res.locals.listingId, filename]
      );
      res.status(201).json(saved.rows[0]);
    } catch (error) {
      // Saving the row failed, so don't leave the file behind. Then let Express send a 500.
      await deletePhotoFile(filename);
      throw error;
    }
  }
);

// DELETE /api/listings/:id/photos/:photoId - remove one photo (the listing's owner only)
router.delete('/:id/photos/:photoId', requireAuth, requireListingOwner, async (req, res) => {
  const photoId = idParamSchema.safeParse(req.params.photoId);
  
  if (!photoId.success) {
    res.status(404).json({ error: 'Photo not found' });
    return;
  }

  const result = await db.query<{ filename: string }>('DELETE FROM listing_photos WHERE id = $1 AND listing_id = $2 RETURNING filename', [
    photoId.data,
    res.locals.listingId,
  ]);

  if (result.rowCount === 0) {
    res.status(404).json({ error: 'Photo not found' });
    return;
  }

  await deletePhotoFile(result.rows[0].filename);

  res.status(204).end();
});

// POST /api/listings/:id/claim - claim a listing (recipients only)
router.post('/:id/claim', requireAuth, requireRecipient, async (req, res) => {
  // The check and the change happen in ONE statement: "claim it, but only if nobody has".
  // If two people click Claim at the same moment, the database runs one UPDATE first;
  // the second then finds claimed_at already set, changes nothing, and gets the 409 below.
  const claimed = await db.query(
    `UPDATE listings SET claimed_by = $1, claimed_at = now()
     WHERE id = $2 AND claimed_at IS NULL
     RETURNING id`,
    [res.locals.userId, res.locals.listingId]
  );

  if (claimed.rowCount === 0) {
    // Nothing changed. Either the listing doesn't exist, or someone claimed it first.
    const exists = await db.query('SELECT id FROM listings WHERE id = $1', [res.locals.listingId]);
    if (exists.rowCount === 0) {
      res.status(404).json({ error: 'Listing not found' });
    } else {
      // 409 Conflict: the request was fine, but the listing's state doesn't allow it.
      res.status(409).json({ error: 'Someone has already claimed this listing' });
    }
    return;
  }
  res.status(204).end();
});

// DELETE /api/listings/:id/claim - cancel a claim, so the listing is available again.
router.delete('/:id/claim', requireAuth, async (req, res) => {
  const updated = await db.query(
    `UPDATE listings SET claimed_by = NULL, claimed_at = NULL
    WHERE id = $1 AND (claimed_by = $2 OR user_id = $2) AND claimed_at IS NOT NULL AND picked_up_at IS NULL`,
    [res.locals.listingId, res.locals.userId]
  );

  if (updated.rowCount === 0) {
    res.status(404).json({ error: 'No claim to cancel' });
    return;
  }
  res.status(204).end();
});

// POST /api/listings/:id/pickup - mark claimed food as picked up (the donor only)
router.post('/:id/pickup', requireAuth, async (req, res) => {
  // Only the owner, only once it's claimed, and only once.
  const updated = await db.query(
    `UPDATE listings SET picked_up_at = now()
     WHERE id = $1 AND user_id = $2 AND claimed_at IS NOT NULL AND picked_up_at IS NULL
     RETURNING id`,
    [res.locals.listingId, res.locals.userId]
  );

  if (updated.rowCount === 0) {
    res.status(404).json({ error: 'No claimed listing to mark as picked up' });
    return;
  }
  res.status(204).end();
});

export default router;
