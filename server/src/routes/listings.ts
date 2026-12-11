import { Router } from 'express';
import { db } from '../db.ts';

const router = Router();

// The shape every listing must have.
interface Listing {
  id: number;
  title: string;
  category: string;
  pounds: number;
  zip: string;
}

// GET /api/listings - return every listing
router.get('/', async (req, res) => {
  const result = await db.query<Listing>(
    'SELECT id, title, category, pounds, zip FROM listings ORDER BY id'
  );
  res.json(result.rows);
});

// GET /api/listings/:id - return one listing
router.get('/:id', async (req, res) => {
  const result = await db.query<Listing>(
    'SELECT id, title, category, pounds, zip FROM listings WHERE id = $1', [Number(req.params.id)]
  );

  const listing = result.rows[0];

  if (!listing) {
    res.status(404).json({ error: 'Listing not found' });
    return;
  }

  res.json(listing);
});

export default router;
