import { Router } from 'express';

const router = Router();

// The shape every listing must have.
interface Listing {
  id: number;
  title: string;
  category: string;
  pounds: number;
  zip: string;
}

// Temporary sample data. PostgreSQL replaces this in step 2.
const listings: Listing[] = [
  { id: 1, title: 'Oddly shaped carrots', category: 'vegetable', pounds: 120, zip: '55101' },
  { id: 2, title: 'Surplus apples', category: 'fruit', pounds: 300, zip: '55902' },
  { id: 3, title: 'Extra milk', category: 'dairy', pounds: 80, zip: '54016' },
];

// GET /api/listings - return every listing
router.get('/', (req, res) => {
  res.json(listings);
});

// GET /api/listings/:id - return one listing
router.get('/:id', (req, res) => {
  console.log(req.method, req.url);
  const listing = listings.find((listing) => listing.id === Number(req.params.id));

  if (!listing) {
    res.status(404).json({ error: 'Listing not found' });
    return;
  }

  res.json(listing);
});

export default router;
