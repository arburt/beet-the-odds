import { afterAll, afterEach, describe, expect, test, vi } from 'vitest';
import request from 'supertest';
import { app } from '../app.ts';
import { db } from '../db.ts';

afterEach(() => {
  // Put back anything a test replaced with vi.spyOn.
  vi.restoreAllMocks();
});

afterAll(async () => {
  await db.end();
});

describe('error answers', () => {
  test('an unknown API address gets a JSON 404', async () => {
    const response = await request(app).get('/api/does-not-exist');
    expect(response.status).toBe(404);
    expect(response.type).toBe('application/json');
    expect(response.body.error).toBeTruthy();
  });

  test('a body that is not valid JSON gets a JSON 400, with no inner details', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{not json');
    expect(response.status).toBe(400);
    expect(response.type).toBe('application/json');
    expect(response.body.error).toBeTruthy();
    // The parser's own message and file paths must stay on the server.
    expect(JSON.stringify(response.body)).not.toMatch(/node_modules|SyntaxError|position/);
  });

  test('an unexpected failure gets a JSON 500, logged for us but not shown to the client', async () => {
    // Pretend the database is down: the next query fails with this error.
    vi.spyOn(db, 'query').mockRejectedValueOnce(new Error('connection refused to 10.0.0.5'));
    // Replace console.error so we can check it was called, without printing during tests.
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await request(app).get('/api/listings');

    expect(response.status).toBe(500);
    expect(response.type).toBe('application/json');
    expect(response.body.error).toBeTruthy();
    expect(JSON.stringify(response.body)).not.toContain('10.0.0.5');
    expect(logged).toHaveBeenCalled();
  });
});
