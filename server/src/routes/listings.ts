import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.ts';
import { requireAuth, requireDonor } from '../auth.ts';
import { idParamSchema, listingSchema } from '../validation.ts';

const router = Router();

// The columns every listing response includes, shared by the routes below.
// "l" and "u" are short names for the two tables, set in LISTING_FROM.
// ::text sends dates as plain "2026-12-31" text. Without it, the pg library turns
// them into JavaScript Date objects at midnight, which can shift by a day in some time zones.
const LISTING_COLUMNS = `
  l.id, l.user_id AS "userId", u.entity_name AS "donorName",
  l.title, l.description, l.category, l.condition, l.pounds,
  l.pickup_from::text AS "pickupFrom", l.pickup_until::text AS "pickupUntil",
  l.best_before::text AS "bestBefore", l.needs_cold AS "needsCold",
  l.address, l.city, l.state, l.zip, l.status, l.created_at AS "createdAt"`;

// JOIN adds the matching user row to each listing, so we can show the donor's name.
const LISTING_FROM = 'FROM listings l JOIN users u ON u.id = l.user_id';

// GET /api/listings - every listing, newest first
router.get('/', async (req, res) => {
  const result = await db.query(`SELECT ${LISTING_COLUMNS} ${LISTING_FROM} ORDER BY l.created_at DESC`);
  res.json(result.rows);
});

// GET /api/listings/mine - the logged-in donor's own listings.
// This must come before /:id, or Express would treat "mine" as an ID.
router.get('/mine', requireAuth, async (req, res) => {
  const result = await db.query(
    `SELECT ${LISTING_COLUMNS} ${LISTING_FROM} WHERE l.user_id = $1 ORDER BY l.created_at DESC`,
    [res.locals.userId]
  );
  res.json(result.rows);
});

// GET /api/listings/:id - one listing
router.get('/:id', async (req, res) => {
  const id = idParamSchema.safeParse(req.params.id);
  if (!id.success) {
    res.status(404).json({ error: 'Listing not found' });
    return;
  }

  const result = await db.query(`SELECT ${LISTING_COLUMNS} ${LISTING_FROM} WHERE l.id = $1`, [id.data]);
  const listing = result.rows[0];

  if (!listing) {
    res.status(404).json({ error: 'Listing not found' });
    return;
  }
  res.json(listing);
});

// POST /api/listings - create a listing (donors only)
// Middleware runs in order: first requireAuth, then requireDonor, then this function.
router.post('/', requireAuth, requireDonor, async (req, res) => {
  const result = listingSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({ error: 'Invalid input', fields: z.flattenError(result.error).fieldErrors });
    return;
  }
  const listing = result.data;

  const created = await db.query<{ id: number }>(
    `INSERT INTO listings (user_id, title, description, category, condition, pounds,
       pickup_from, pickup_until, best_before, needs_cold, address, city, state, zip)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
     RETURNING id`,
    [
      res.locals.userId,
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
    ]
  );
  res.status(201).json(created.rows[0]);
});

// PUT /api/listings/:id - edit a listing (its owner only)
router.put('/:id', requireAuth, async (req, res) => {
  const id = idParamSchema.safeParse(req.params.id);
  if (!id.success) {
    res.status(404).json({ error: 'Listing not found' });
    return;
  }

  const result = listingSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({ error: 'Invalid input', fields: z.flattenError(result.error).fieldErrors });
    return;
  }
  const listing = result.data;

  // "AND user_id = $15" means the row only changes if this user owns it.
  // If they don't own it (or it doesn't exist), no rows change and we send 404.
  const updated = await db.query<{ id: number }>(
    `UPDATE listings SET
       title = $1, description = $2, category = $3, condition = $4, pounds = $5,
       pickup_from = $6, pickup_until = $7, best_before = $8, needs_cold = $9,
       address = $10, city = $11, state = $12, zip = $13
     WHERE id = $14 AND user_id = $15
     RETURNING id`,
    [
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
      id.data,
      res.locals.userId,
    ]
  );

  if (updated.rowCount === 0) {
    res.status(404).json({ error: 'Listing not found' });
    return;
  }
  res.json(updated.rows[0]);
});

// DELETE /api/listings/:id - delete a listing (its owner only)
router.delete('/:id', requireAuth, async (req, res) => {
  const id = idParamSchema.safeParse(req.params.id);
  if (!id.success) {
    res.status(404).json({ error: 'Listing not found' });
    return;
  }

  const result = await db.query('DELETE FROM listings WHERE id = $1 AND user_id = $2', [
    id.data,
    res.locals.userId,
  ]);

  if (result.rowCount === 0) {
    res.status(404).json({ error: 'Listing not found' });
    return;
  }
  res.status(204).end();
});

export default router;
