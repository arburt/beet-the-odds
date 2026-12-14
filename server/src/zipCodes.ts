// Checks ZIP codes against our zip_codes table (loaded from database/zip_codes.csv).
//
// Zod already checks that a ZIP code LOOKS right (5 digits). This checks that it's a
// real one we know, like "55057", and not "00000". Every ZIP we accept has a location,
// so every listing can get at least a ZIP-area pin on the map.
//
// (Kept apart from geocode.ts, because the tests replace that whole file with a fake.)
import type { Response } from 'express';
import { db } from './db.ts';
import type { Coordinates } from './geocode.ts';
import { sendFieldError } from './validation.ts';

// Works like parseOr400 in validation.ts:
// Known ZIP: returns the center of its area.
// Unknown:   sends a 400 that shows the message under the given form field, and returns null.
export async function findZipOr400(zip: string, field: string, res: Response): Promise<Coordinates | null> {
  const result = await db.query<Coordinates>('SELECT latitude, longitude FROM zip_codes WHERE zip = $1', [zip]);
  const location = result.rows[0];

  if (!location) {
    sendFieldError(res, field, "We don't recognize that ZIP code");
    return null;
  }
  return location;
}
