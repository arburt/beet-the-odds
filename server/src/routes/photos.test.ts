import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import request from 'supertest';
import { app } from '../app.ts';
import { db } from '../db.ts';
import { deletePhotoFile } from '../photos.ts';

const stamp = Date.now();
const password = 'correct-horse';
const owner = request.agent(app);
const otherDonor = request.agent(app);
const usernames = [`test_photo_owner_${stamp}`, `test_photo_other_${stamp}`];

// The smallest possible PNG image: 1 by 1 pixel.
const tinyPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);

const listing = {
  title: 'Photo test apples',
  description: '',
  category: 'produce',
  condition: 'fresh',
  pounds: 10,
  pickupFrom: '2026-12-20',
  pickupUntil: '2026-12-21',
  bestBefore: '',
  needsCold: false,
  address: '1 Main St',
  city: 'Northfield',
  state: 'MN',
  zip: '55057',
};

let listingId: number;
let photo: { id: number; filename: string };

beforeAll(async () => {
  await owner.post('/api/auth/register').send({ username: usernames[0], password, accountType: 'donor' });
  await otherDonor.post('/api/auth/register').send({ username: usernames[1], password, accountType: 'donor' });
  const created = await owner.post('/api/listings').send(listing);
  listingId = created.body.id;
});

afterAll(async () => {
  // Remove any photo files left behind (for example if a test failed), then the users.
  const leftovers = await db.query<{ filename: string }>(
    `SELECT p.filename FROM listing_photos p
     JOIN listings l ON l.id = p.listing_id JOIN users u ON u.id = l.user_id
     WHERE u.username = ANY($1)`,
    [usernames]
  );
  for (const leftover of leftovers.rows) {
    await deletePhotoFile(leftover.filename);
  }
  await db.query('DELETE FROM users WHERE username = ANY($1)', [usernames]);
  await db.end();
});

describe('uploading photos', () => {
  test("another donor can't add photos", async () => {
    const response = await otherDonor
      .post(`/api/listings/${listingId}/photos`)
      .attach('photo', tinyPng, { filename: 'apple.png', contentType: 'image/png' });
    expect(response.status).toBe(404);
  });

  test('rejects files that are not images', async () => {
    const response = await owner
      .post(`/api/listings/${listingId}/photos`)
      .attach('photo', Buffer.from('hello'), { filename: 'notes.txt', contentType: 'text/plain' });
    expect(response.status).toBe(400);
  });

  test('rejects files over 5 MB', async () => {
    const response = await owner
      .post(`/api/listings/${listingId}/photos`)
      .attach('photo', Buffer.alloc(6 * 1024 * 1024), { filename: 'huge.png', contentType: 'image/png' });
    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Photos must be 5 MB or smaller');
  });

  test('the owner can add a photo, and it can be viewed', async () => {
    const response = await owner
      .post(`/api/listings/${listingId}/photos`)
      .attach('photo', tinyPng, { filename: '../../sneaky name.png', contentType: 'image/png' });
    expect(response.status).toBe(201);
    photo = response.body;
    // We chose the file name, not the browser.
    expect(photo.filename).toMatch(/^[0-9a-f-]{36}\.png$/);

    const file = await request(app).get(`/api/photos/${photo.filename}`);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toBe('image/png');
    expect(file.headers['x-content-type-options']).toBe('nosniff');

    const saved = await request(app).get(`/api/listings/${listingId}`);
    expect(saved.body.photos).toEqual([photo]);
    expect(saved.body.coverPhoto).toBe(photo.filename);
  });
});

describe('removing photos', () => {
  test("another donor can't remove it", async () => {
    const response = await otherDonor.delete(`/api/listings/${listingId}/photos/${photo.id}`);
    expect(response.status).toBe(404);
  });

  test('the owner can remove it, and the file is deleted', async () => {
    const response = await owner.delete(`/api/listings/${listingId}/photos/${photo.id}`);
    expect(response.status).toBe(204);

    const file = await request(app).get(`/api/photos/${photo.filename}`);
    expect(file.status).toBe(404);

    const saved = await request(app).get(`/api/listings/${listingId}`);
    expect(saved.body.photos).toEqual([]);
  });

  test("deleting a listing deletes its photos' files", async () => {
    const uploaded = await owner
      .post(`/api/listings/${listingId}/photos`)
      .attach('photo', tinyPng, { filename: 'apple.png', contentType: 'image/png' });

    await owner.delete(`/api/listings/${listingId}`);

    const file = await request(app).get(`/api/photos/${uploaded.body.filename}`);
    expect(file.status).toBe(404);
  });
});
