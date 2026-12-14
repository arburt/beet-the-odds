import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import request from 'supertest';
import { app } from '../app.ts';
import { db } from '../db.ts';
// This is the fake from test-setup.ts, not the real lookup.
import { geocodeAddress } from '../geocode.ts';
import { createTestUser, finishTests, testListing, type TestUser } from '../test-helpers.ts';

// One donor posts four listings that differ in exactly the ways we filter by.
// Other listings (like the demo ones) are in the database too, so the tests only
// check whether OUR listings are in the results, never the total count.
const stamp = Date.now();
let donor: TestUser['agent'];

// Filled in by beforeAll with each listing's ID.
const ids = { northfield: 0, rochester: 0, expired: 0, unknownZip: 0 };

beforeAll(async () => {
  donor = (await createTestUser('search', 'donor')).agent;

  const post = async (changes: Record<string, unknown>) => (await donor.post('/api/listings').send(testListing(changes))).body.id;

  // Produce in Northfield: fresh, no cold, has a made-up word in its description.
  ids.northfield = await post({
    title: `Search carrots ${stamp}`,
    description: `Crunchy zorbleberry ${stamp} carrots`,
    city: 'Northfield',
    zip: '55057',
  });
  // Dairy in Rochester (about 45 miles away): imperfect, needs cold.
  ids.rochester = await post({
    title: `Search milk ${stamp}`,
    category: 'dairy',
    condition: 'imperfect',
    needsCold: true,
    city: 'Rochester',
    zip: '55901',
  });
  // A pickup window that has already ended.
  ids.expired = await post({
    title: `Search old bread ${stamp}`,
    pickupFrom: '2020-01-01',
    pickupUntil: '2020-01-02',
    city: 'Northfield',
    zip: '55057',
  });
  // A listing with no known location. Saving one with an unknown ZIP is refused now,
  // but listings saved before that rule can still have one, so we make one directly.
  ids.unknownZip = await post({ title: `Search mystery ${stamp}`, city: 'Nowhere' });
  await db.query("UPDATE listings SET zip = '00000', latitude = NULL, longitude = NULL WHERE id = $1", [ids.unknownZip]);
});

afterAll(finishTests);

// Runs a search and returns just the IDs that came back.
async function searchIds(query: string): Promise<number[]> {
  const response = await request(app).get(`/api/listings?${query}`);
  expect(response.status).toBe(200);
  return response.body.map((listing: { id: number }) => listing.id);
}

describe('filters', () => {
  test('hides food whose pickup window has ended', async () => {
    const found = await searchIds('');
    expect(found).toContain(ids.northfield);
    expect(found).not.toContain(ids.expired);
  });

  test('by category', async () => {
    const found = await searchIds('category=dairy');
    expect(found).toContain(ids.rochester);
    expect(found).not.toContain(ids.northfield);
  });

  test('by condition', async () => {
    const found = await searchIds('condition=imperfect');
    expect(found).toContain(ids.rochester);
    expect(found).not.toContain(ids.northfield);
  });

  test('without cold transport', async () => {
    const found = await searchIds('noCold=true');
    expect(found).toContain(ids.northfield);
    expect(found).not.toContain(ids.rochester);
  });

  test('by words in the title, ignoring capital letters', async () => {
    const found = await searchIds(`q=SEARCH%20MILK%20${stamp}`);
    expect(found).toEqual([ids.rochester]);
  });

  test('by words in the description', async () => {
    const found = await searchIds(`q=zorbleberry%20${stamp}`);
    expect(found).toEqual([ids.northfield]);
  });

  test('rejects a category that does not exist', async () => {
    const response = await request(app).get('/api/listings?category=candy');
    expect(response.status).toBe(400);
    expect(response.body.fields).toHaveProperty('category');
  });
});

describe('distance', () => {
  test('keeps only listings within the distance', async () => {
    const found = await searchIds('near=55057&maxMiles=10');
    expect(found).toContain(ids.northfield);
    expect(found).not.toContain(ids.rochester);
  });

  test('sends each distance, nearest first', async () => {
    const response = await request(app).get('/api/listings?near=55901');
    const ours = response.body.filter((listing: { id: number }) =>
      [ids.northfield, ids.rochester].includes(listing.id)
    );
    // Searching from Rochester: the Rochester listing is 0 miles away, Northfield about 45.
    expect(ours.map((listing: { id: number }) => listing.id)).toEqual([ids.rochester, ids.northfield]);
    expect(ours[0].distanceMiles).toBe(0);
    expect(ours[1].distanceMiles).toBeGreaterThan(30);
    expect(ours[1].distanceMiles).toBeLessThan(60);
  });

  test('leaves out listings whose ZIP code has no known location', async () => {
    const found = await searchIds('near=55057');
    expect(found).not.toContain(ids.unknownZip);
  });

  test('uses the looked-up address location when there is one', async () => {
    // Make the fake geocoder "find" the next address, a mile or so from Northfield's center.
    vi.mocked(geocodeAddress).mockResolvedValueOnce({ latitude: 44.45, longitude: -93.16 });
    const created = await donor
      .post('/api/listings')
      .send(testListing({ title: `Search exact ${stamp}`, city: 'Northfield', zip: '55057' }));

    const listing = await request(app).get(`/api/listings/${created.body.id}`);
    expect(listing.body.latitude).toBe(44.45);
    expect(listing.body.longitude).toBe(-93.16);
    expect(listing.body.exactLocation).toBe(true);

    // Distance is measured to the real location too, so it's no longer exactly 0.
    const response = await request(app).get('/api/listings?near=55057');
    const found = response.body.find((item: { id: number }) => item.id === created.body.id);
    expect(found.distanceMiles).toBeGreaterThan(0);
    expect(found.distanceMiles).toBeLessThan(5);
  });

  test("sends each listing's map location, or null if its ZIP code is unknown", async () => {
    const known = await request(app).get(`/api/listings/${ids.northfield}`);
    expect(known.body.latitude).toBeCloseTo(44.47, 1);
    expect(known.body.longitude).toBeCloseTo(-93.18, 1);
    // The fake geocoder found nothing, so this is the ZIP code's center.
    expect(known.body.exactLocation).toBe(false);

    const unknown = await request(app).get(`/api/listings/${ids.unknownZip}`);
    expect(unknown.body.latitude).toBeNull();
  });

  test('rejects a ZIP code we do not know', async () => {
    const response = await request(app).get('/api/listings?near=00000');
    expect(response.status).toBe(400);
    expect(response.body.fields).toHaveProperty('near');
  });

  test('refuses to save a listing with a ZIP code we do not know', async () => {
    const response = await donor.post('/api/listings').send(testListing({ zip: '00000' }));
    expect(response.status).toBe(400);
    expect(response.body.fields.zip).toEqual(["We don't recognize that ZIP code"]);
  });

  test('needs a ZIP code to search by miles', async () => {
    const response = await request(app).get('/api/listings?maxMiles=25');
    expect(response.status).toBe(400);
    expect(response.body.fields).toHaveProperty('near');
  });
});
