import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import request from 'supertest';
import { app } from '../app.ts';
import { db } from '../db.ts';

// Three test accounts: the donor who owns the listing, a different donor, and a recipient.
const stamp = Date.now();
const password = 'correct-horse';
const owner = request.agent(app);
const otherDonor = request.agent(app);
const recipient = request.agent(app);
const usernames = [`test_owner_${stamp}`, `test_other_${stamp}`, `test_recip_${stamp}`];

const validListing = {
  title: 'Bruised apples',
  description: '',
  category: 'produce',
  condition: 'imperfect',
  pounds: 250,
  pickupFrom: '2026-12-20',
  pickupUntil: '2026-12-22',
  bestBefore: '',
  needsCold: false,
  address: '123 Orchard Rd',
  city: 'Northfield',
  state: 'mn',
  zip: '55057',
};

// The ID of the listing created in the tests below.
let listingId: number;

beforeAll(async () => {
  await owner.post('/api/auth/register').send({ username: usernames[0], password, accountType: 'donor' });
  await otherDonor.post('/api/auth/register').send({ username: usernames[1], password, accountType: 'donor' });
  await recipient.post('/api/auth/register').send({ username: usernames[2], password, accountType: 'recipient' });
});

afterAll(async () => {
  // Deleting the users also deletes their listings (ON DELETE CASCADE).
  await db.query('DELETE FROM users WHERE username = ANY($1)', [usernames]);
  await db.end();
});

describe('creating listings', () => {
  test('needs a login', async () => {
    const response = await request(app).post('/api/listings').send(validListing);
    expect(response.status).toBe(401);
  });

  test('is only for donors', async () => {
    const response = await recipient.post('/api/listings').send(validListing);
    expect(response.status).toBe(403);
  });

  test('rejects a pickup window that ends before it starts', async () => {
    const response = await owner
      .post('/api/listings')
      .send({ ...validListing, pickupFrom: '2026-12-22', pickupUntil: '2026-12-20' });
    expect(response.status).toBe(400);
    expect(response.body.fields).toHaveProperty('pickupUntil');
  });

  test('works for a donor, and cleans up the data', async () => {
    const response = await owner.post('/api/listings').send(validListing);
    expect(response.status).toBe(201);
    listingId = response.body.id;

    const saved = await request(app).get(`/api/listings/${listingId}`);
    expect(saved.status).toBe(200);
    expect(saved.body.title).toBe('Bruised apples');
    expect(saved.body.pickupFrom).toBe('2026-12-20'); // plain text, not a shifted Date
    expect(saved.body.bestBefore).toBeNull();
    expect(saved.body.state).toBe('MN');
    expect(saved.body.status).toBe('available');
  });
});

describe('reading listings', () => {
  test('a bad ID is "not found", not a server error', async () => {
    const response = await request(app).get('/api/listings/abc');
    expect(response.status).toBe(404);
  });

  test('"mine" shows the donor their own listings', async () => {
    const mine = await owner.get('/api/listings/mine');
    expect(mine.body.map((listing: { id: number }) => listing.id)).toContain(listingId);

    const notMine = await otherDonor.get('/api/listings/mine');
    expect(notMine.body).toEqual([]);
  });
});

describe('editing listings', () => {
  test("another donor can't edit it", async () => {
    const response = await otherDonor
      .put(`/api/listings/${listingId}`)
      .send({ ...validListing, title: 'Stolen apples' });
    expect(response.status).toBe(404);
  });

  test('the owner can edit it', async () => {
    const response = await owner
      .put(`/api/listings/${listingId}`)
      .send({ ...validListing, title: 'Bruised apples, 2 crates' });
    expect(response.status).toBe(200);

    const saved = await request(app).get(`/api/listings/${listingId}`);
    expect(saved.body.title).toBe('Bruised apples, 2 crates');
  });
});

describe('deleting listings', () => {
  test("another donor can't delete it", async () => {
    const response = await otherDonor.delete(`/api/listings/${listingId}`);
    expect(response.status).toBe(404);
  });

  test('the owner can delete it', async () => {
    const response = await owner.delete(`/api/listings/${listingId}`);
    expect(response.status).toBe(204);

    const gone = await request(app).get(`/api/listings/${listingId}`);
    expect(gone.status).toBe(404);
  });
});
