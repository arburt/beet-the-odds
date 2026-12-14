import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { db } from './db.ts';
import { refreshDemoDates } from './demo.ts';

// A throwaway demo account (its name starts with "demo_", so the refresh includes it)
// and a non-demo account, each with a listing "posted" exactly 3 days ago.
const stamp = Date.now();
const demoUsername = `demo_refreshtest_${stamp}`;
const otherUsername = `test_refreshtest_${stamp}`;
let demoListingId: number;
let otherListingId: number;

// Inserts a listing "posted" 3 days ago, with every kind of date filled in.
async function insertOldListing(username: string): Promise<number> {
  const user = await db.query<{ id: number }>(
    `INSERT INTO users (username, account_type) VALUES ($1, 'donor') RETURNING id`,
    [username]
  );
  const listing = await db.query<{ id: number }>(
    `INSERT INTO listings (user_id, title, category, condition, pounds,
       pickup_from, pickup_until, best_before, address, city, state, zip,
       created_at, claimed_at, picked_up_at)
     VALUES ($1, 'Refresh test', 'produce', 'fresh', 5,
       '2026-01-10', '2026-01-12', '2026-01-15', '1 Test Ln', 'Northfield', 'MN', '55057',
       now() - interval '3 days', '2026-01-05 10:00+00', '2026-01-06 09:00+00')
     RETURNING id`,
    [user.rows[0].id]
  );
  return listing.rows[0].id;
}

async function readDates(listingId: number) {
  const result = await db.query(
    `SELECT pickup_from::text AS "pickupFrom", pickup_until::text AS "pickupUntil",
       best_before::text AS "bestBefore",
       created_at::date = CURRENT_DATE AS "postedToday",
       claimed_at = timestamptz '2026-01-08 10:00+00' AS "claimedMoved",
       picked_up_at = timestamptz '2026-01-09 09:00+00' AS "pickedUpMoved"
     FROM listings WHERE id = $1`,
    [listingId]
  );
  return result.rows[0];
}

beforeAll(async () => {
  demoListingId = await insertOldListing(demoUsername);
  otherListingId = await insertOldListing(otherUsername);
});

afterAll(async () => {
  await db.query('DELETE FROM users WHERE username = ANY($1)', [[demoUsername, otherUsername]]);
  await db.end();
});

describe('refreshDemoDates', () => {
  test('moves every date of a demo listing forward by the days since it was posted', async () => {
    await refreshDemoDates();

    expect(await readDates(demoListingId)).toEqual({
      pickupFrom: '2026-01-13',
      pickupUntil: '2026-01-15',
      bestBefore: '2026-01-18',
      postedToday: true,
      claimedMoved: true,
      pickedUpMoved: true,
    });
  });

  test("leaves other users' listings alone", async () => {
    const dates = await readDates(otherListingId);
    expect(dates.pickupFrom).toBe('2026-01-10');
    expect(dates.postedToday).toBe(false);
  });

  test('does nothing when run again the same day', async () => {
    expect(await refreshDemoDates()).toBe(0);
  });
});
