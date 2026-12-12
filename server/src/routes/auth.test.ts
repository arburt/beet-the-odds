import { afterAll, describe, expect, test } from 'vitest';
import request from 'supertest';
import { app } from '../app.ts';
import { db } from '../db.ts';

// These tests use the real database, so each run uses a new username
// and deletes it at the end.
const username = `test_${Date.now()}`;
const password = 'correct-horse';

afterAll(async () => {
  await db.query('DELETE FROM users WHERE username = $1 OR username = $2', [username, `${username}_2`]);
  await db.end();
});

describe('registering', () => {
  test('creates an account and logs in', async () => {
    // An agent keeps cookies between requests, like a browser.
    const agent = request.agent(app);

    const response = await agent
      .post('/api/auth/register')
      .send({ username, password, accountType: 'donor' });
    expect(response.status).toBe(201);
    expect(response.body.username).toBe(username);
    expect(response.body).not.toHaveProperty('password_hash');

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.username).toBe(username);
  });

  test('rejects a username that is taken', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ username, password, accountType: 'donor' });
    expect(response.status).toBe(409);
  });

  test('rejects invalid input', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ username: 'x', password: 'short', accountType: 'donor' });
    expect(response.status).toBe(400);
    expect(response.body.fields).toHaveProperty('username');
    expect(response.body.fields).toHaveProperty('password');
  });
});

describe('logging in', () => {
  test('works with the right password', async () => {
    const agent = request.agent(app);

    const response = await agent.post('/api/auth/login').send({ username, password });
    expect(response.status).toBe(200);
    expect(response.body.username).toBe(username);
    expect(response.body).not.toHaveProperty('password_hash');

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
  });

  test('fails with the wrong password', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ username, password: 'wrong-password' });
    expect(response.status).toBe(401);
    expect(response.body.error).toBe('Wrong username or password');
  });

  test('gives the same error for an unknown username', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ username: 'nobody_has_this_name', password });
    expect(response.status).toBe(401);
    expect(response.body.error).toBe('Wrong username or password');
  });
});

describe('logged-in status', () => {
  test('is refused without a login cookie', async () => {
    const response = await request(app).get('/api/auth/me');
    expect(response.status).toBe(401);
  });

  test('ends after logging out', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({ username: `${username}_2`, password, accountType: 'recipient' });
    await agent.post('/api/auth/logout');

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(401);
  });
});
