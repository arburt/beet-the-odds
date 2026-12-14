import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db.ts';
import { requireAuth } from '../auth.ts';
import { checkListingId, idParamSchema } from '../validation.ts';
import { MAX_PHOTOS_PER_LISTING, deletePhotoFile, receivePhoto } from '../photos.ts';

// Adding and removing a listing's photos.
const router = Router();

// Checks the :id in this router's paths and stores it in res.locals.listingId (see validation.ts).
router.param('id', checkListingId);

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

export default router;
