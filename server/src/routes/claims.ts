import { Router } from 'express';
import { db } from '../db.ts';
import { requireAuth, requireRecipient } from '../auth.ts';
import { checkListingId } from '../validation.ts';
import { LISTING_COLUMNS, LISTING_FROM, type ListingRow } from '../listingSql.ts';

// Claiming food, cancelling a claim, and marking food as picked up.
const router = Router();

// Checks the :id in this router's paths and stores it in res.locals.listingId (see validation.ts).
router.param('id', checkListingId);

// GET /api/listings/claimed - the listings the logged-in recipient has claimed, newest claim first.
// app.ts adds this router before listings.ts, so "claimed" is never mistaken for an ID there.
router.get('/claimed', requireAuth, async (req, res) => {
  const result = await db.query<ListingRow>(
    `SELECT ${LISTING_COLUMNS} ${LISTING_FROM} WHERE l.claimed_by = $1 ORDER BY l.claimed_at DESC`,
    [res.locals.userId]
  );
  res.json(result.rows);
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
