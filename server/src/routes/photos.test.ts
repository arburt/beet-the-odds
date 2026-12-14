import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import request from 'supertest';
import { app } from '../app.ts';
import { db } from '../db.ts';
import { deletePhotoFile } from '../photos.ts';
import { createTestUser, finishTests, testListing, testUserIds, type TestUser } from '../test-helpers.ts';

let owner: TestUser['agent'];
let otherDonor: TestUser['agent'];

// The smallest possible PNG image: 1 by 1 pixel.
const tinyPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);

let listingId: number;
let photo: { id: number; filename: string };

beforeAll(async () => {
  owner = (await createTestUser('photoowner', 'donor')).agent;
  otherDonor = (await createTestUser('photoother', 'donor')).agent;
  const created = await owner.post('/api/listings').send(testListing({ title: 'Photo test apples' }));
  listingId = created.body.id;
});

afterAll(async () => {
  // Remove any photo files left behind (for example if a test failed). Deleting the users
  // removes the photo ROWS, but not the files on disk, so this has to come first.
  const leftovers = await db.query<{ filename: string }>(
    `SELECT p.filename FROM listing_photos p JOIN listings l ON l.id = p.listing_id
     WHERE l.user_id = ANY($1)`,
    [testUserIds()]
  );
  for (const leftover of leftovers.rows) {
    await deletePhotoFile(leftover.filename);
  }
  await finishTests();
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
