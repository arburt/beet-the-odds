import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import request from 'supertest';
import { app } from '../app.ts';
import { db } from '../db.ts';

// Three test accounts: the donor who posts, the recipient who claims, and a second recipient.
const stamp = Date.now();
const password = 'correct-horse';
const donor = request.agent(app);
const recipient = request.agent(app);
const otherRecipient = request.agent(app);
const usernames = [`test_cdonor_${stamp}`, `test_crecip_${stamp}`, `test_cother_${stamp}`];

const validListing = {
  title: 'Claim test carrots',
  description: '',
  category: 'produce',
  condition: 'imperfect',
  pounds: 40,
  pickupFrom: '2026-12-20',
  pickupUntil: '2026-12-22',
  bestBefore: '',
  needsCold: false,
  address: '1 Test Ln',
  city: 'Northfield',
  state: 'MN',
  zip: '55057',
};

// Posts a fresh listing as the donor and returns its ID.
async function postListing() {
  const response = await donor.post('/api/listings').send(validListing);
  return response.body.id as number;
}

beforeAll(async () => {
  await donor.post('/api/auth/register').send({ username: usernames[0], password, accountType: 'donor' });
  await recipient.post('/api/auth/register').send({ username: usernames[1], password, accountType: 'recipient' });
  await otherRecipient.post('/api/auth/register').send({ username: usernames[2], password, accountType: 'recipient' });
  // Give the donor contact details, so we can check who gets to see them.
  await donor.put('/api/profile').send({
    entityName: 'Test Farm', contactName: 'Pat', email: 'pat@farm.example', phone: '555-0100',
    address: '', city: '', state: '', zip: '', bio: '', website: '',
  });
});

afterAll(async () => {
  await db.query('DELETE FROM users WHERE username = ANY($1)', [usernames]);
  await db.end();
});

describe('claiming', () => {
  let listingId: number;
  beforeAll(async () => {
    listingId = await postListing();
  });

  test('needs a login', async () => {
    const response = await request(app).post(`/api/listings/${listingId}/claim`);
    expect(response.status).toBe(401);
  });

  test('is only for recipients', async () => {
    const response = await donor.post(`/api/listings/${listingId}/claim`);
    expect(response.status).toBe(403);
  });

  test('gives 404 for a listing that does not exist', async () => {
    const response = await recipient.post('/api/listings/999999999/claim');
    expect(response.status).toBe(404);
  });

  test('works, and the listing becomes claimed', async () => {
    const response = await recipient.post(`/api/listings/${listingId}/claim`);
    expect(response.status).toBe(204);

    const listing = await recipient.get(`/api/listings/${listingId}`);
    expect(listing.body.status).toBe('claimed');
  });

  test('cannot claim what someone already claimed', async () => {
    const response = await otherRecipient.post(`/api/listings/${listingId}/claim`);
    expect(response.status).toBe(409);
  });

  test('hides claimed listings from the main list', async () => {
    const response = await request(app).get('/api/listings');
    const ids = response.body.map((listing: { id: number }) => listing.id);
    expect(ids).not.toContain(listingId);
  });

  test("shows up in the recipient's claims", async () => {
    const response = await recipient.get('/api/listings/claimed');
    const ids = response.body.map((listing: { id: number }) => listing.id);
    expect(ids).toContain(listingId);
  });
});

describe('contact details', () => {
  let listingId: number;
  beforeAll(async () => {
    listingId = await postListing();
    await recipient.post(`/api/listings/${listingId}/claim`);
  });

  test("the recipient sees the donor's details", async () => {
    const response = await recipient.get(`/api/listings/${listingId}`);
    expect(response.body.contact.email).toBe('pat@farm.example');
  });

  test('the donor sees the recipient (with an empty profile, so nulls)', async () => {
    const response = await donor.get(`/api/listings/${listingId}`);
    expect(response.body.contact).not.toBeNull();
    expect(response.body.contact.email).toBeNull();
  });

  test('nobody else sees any', async () => {
    const visitor = await request(app).get(`/api/listings/${listingId}`);
    expect(visitor.body.contact).toBeNull();

    const other = await otherRecipient.get(`/api/listings/${listingId}`);
    expect(other.body.contact).toBeNull();
  });
});

describe('picking up', () => {
  let listingId: number;
  beforeAll(async () => {
    listingId = await postListing();
  });

  test('cannot mark unclaimed food as picked up', async () => {
    const response = await donor.post(`/api/listings/${listingId}/pickup`);
    expect(response.status).toBe(404);
  });

  test('only the donor can mark it', async () => {
    await recipient.post(`/api/listings/${listingId}/claim`);
    const response = await recipient.post(`/api/listings/${listingId}/pickup`);
    expect(response.status).toBe(404);
  });

  test('works for the donor', async () => {
    const response = await donor.post(`/api/listings/${listingId}/pickup`);
    expect(response.status).toBe(204);

    const listing = await donor.get(`/api/listings/${listingId}`);
    expect(listing.body.status).toBe('picked_up');
  });
});

// These test the cancel route you're writing.
describe('cancelling a claim', () => {
  test('the recipient can cancel their own claim', async () => {
    const listingId = await postListing();
    await recipient.post(`/api/listings/${listingId}/claim`);

    const response = await recipient.delete(`/api/listings/${listingId}/claim`);
    expect(response.status).toBe(204);

    const listing = await request(app).get(`/api/listings/${listingId}`);
    expect(listing.body.status).toBe('available');
  });

  test("the donor can release a claim (say, if the recipient doesn't show up)", async () => {
    const listingId = await postListing();
    await recipient.post(`/api/listings/${listingId}/claim`);

    const response = await donor.delete(`/api/listings/${listingId}/claim`);
    expect(response.status).toBe(204);
  });

  test("another recipient cannot cancel someone else's claim", async () => {
    const listingId = await postListing();
    await recipient.post(`/api/listings/${listingId}/claim`);

    const response = await otherRecipient.delete(`/api/listings/${listingId}/claim`);
    expect(response.status).toBe(404);
  });

  test('there is nothing to cancel on an unclaimed listing', async () => {
    const listingId = await postListing();

    const response = await donor.delete(`/api/listings/${listingId}/claim`);
    expect(response.status).toBe(404);
  });

  test('food that was already picked up cannot be un-claimed', async () => {
    const listingId = await postListing();
    await recipient.post(`/api/listings/${listingId}/claim`);
    await donor.post(`/api/listings/${listingId}/pickup`);

    const response = await recipient.delete(`/api/listings/${listingId}/claim`);
    expect(response.status).toBe(404);
  });
});
