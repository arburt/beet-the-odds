import { afterAll, describe, expect, test } from 'vitest';
import request from 'supertest';
import { app } from '../app.ts';
import { db } from '../db.ts';

afterAll(async () => {
  await db.end();
});

describe('Google sign-in', () => {
  test('sends the visitor to Google with a state value', async () => {
    const response = await request(app).get('/api/auth/google?accountType=donor');

    expect(response.status).toBe(302);
    expect(response.headers.location).toMatch(/^https:\/\/accounts\.google\.com\//);
    expect(response.headers.location).toContain('state=');
    expect(String(response.headers['set-cookie'])).toContain('oauth_state=');
  });

  test('refuses a return visit whose state does not match', async () => {
    const response = await request(app)
      .get('/api/auth/google/callback?code=fake&state=wrong')
      .set('Cookie', 'oauth_state=expected');

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/login?error=google');
  });
});
