import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import request from 'supertest';
import { app } from '../app.ts';
import { TEST_PASSWORD as password, createTestUser, finishTests, type TestUser } from '../test-helpers.ts';

let username: string;
let agent: TestUser['agent'];
// What the tests below rename the account to. (finishTests deletes by ID, so the
// renamed account is still cleaned up.)
const newUsername = `test_renamed_${Date.now()}`;

const validProfile = {
  entityName: 'Green Acres Farm',
  contactName: 'Sam Rivera',
  email: 'Sam@GreenAcres.example',
  phone: '(612) 555-0142',
  address: '123 Orchard Rd',
  city: 'Northfield',
  state: 'mn',
  zip: '55057',
  bio: '',
  website: 'https://greenacres.example',
};

beforeAll(async () => {
  ({ username, agent } = await createTestUser('profile', 'donor'));
});

afterAll(finishTests);

describe('profile', () => {
  test('needs a login', async () => {
    const response = await request(app).get('/api/profile');
    expect(response.status).toBe(401);
  });

  test('saves and cleans up valid details', async () => {
    const response = await agent.put('/api/profile').send(validProfile);
    expect(response.status).toBe(200);
    expect(response.body.email).toBe('sam@greenacres.example');
    expect(response.body.state).toBe('MN');
    expect(response.body.bio).toBeNull();

    const saved = await agent.get('/api/profile');
    expect(saved.body.entityName).toBe('Green Acres Farm');
  });

  test('saves an empty profile, turning blank boxes into null', async () => {
    // Every field blank (or just spaces), as if the user cleared the whole form.
    const blankProfile = Object.fromEntries(Object.keys(validProfile).map((key) => [key, '  ']));
    const response = await agent.put('/api/profile').send(blankProfile);
    expect(response.status).toBe(200);
    expect(response.body.entityName).toBeNull();
    expect(response.body.email).toBeNull();
    expect(response.body.zip).toBeNull();
  });

  test('rejects a bad ZIP code', async () => {
    const response = await agent.put('/api/profile').send({ ...validProfile, zip: '5505' });
    expect(response.status).toBe(400);
    expect(response.body.fields).toHaveProperty('zip');
  });

  test('rejects a ZIP code we do not know', async () => {
    const response = await agent.put('/api/profile').send({ ...validProfile, zip: '00000' });
    expect(response.status).toBe(400);
    expect(response.body.fields.zip).toEqual(["We don't recognize that ZIP code"]);
  });

  test('rejects a website link that could run code', async () => {
    const response = await agent
      .put('/api/profile')
      .send({ ...validProfile, website: 'javascript:alert(1)' });
    expect(response.status).toBe(400);
    expect(response.body.fields).toHaveProperty('website');
  });
});

describe('changing the password', () => {
  test('rejects the wrong current password', async () => {
    const response = await agent
      .put('/api/profile/password')
      .send({ currentPassword: 'not-my-password', newPassword: 'fresh-new-password' });
    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Current password is incorrect');
  });

  test('rejects a new password that is too short', async () => {
    const response = await agent
      .put('/api/profile/password')
      .send({ currentPassword: password, newPassword: 'short' });
    expect(response.status).toBe(400);
    expect(response.body.fields).toHaveProperty('newPassword');
  });

  test('works with the right current password', async () => {
    const response = await agent
      .put('/api/profile/password')
      .send({ currentPassword: password, newPassword: 'fresh-new-password' });
    expect(response.status).toBe(204);

    const oldLogin = await request(app).post('/api/auth/login').send({ username, password });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app)
      .post('/api/auth/login')
      .send({ username, password: 'fresh-new-password' });
    expect(newLogin.status).toBe(200);
  });
});

describe('changing the username', () => {
  test('rejects a name with bad characters', async () => {
    const response = await agent.put('/api/profile/username').send({ username: 'no spaces!' });
    expect(response.status).toBe(400);
    expect(response.body.fields).toHaveProperty('username');
  });

  test("rejects a name that's taken", async () => {
    // demo_sunnyhollow comes from database/seed.sql
    const response = await agent.put('/api/profile/username').send({ username: 'demo_sunnyhollow' });
    expect(response.status).toBe(409);
  });

  test('works, and the new name logs in', async () => {
    const response = await agent.put('/api/profile/username').send({ username: newUsername.toUpperCase() });
    expect(response.status).toBe(200);
    expect(response.body.username).toBe(newUsername); // saved in lowercase

    // Still logged in: the login cookie holds the user's ID, not their name.
    const me = await agent.get('/api/auth/me');
    expect(me.body.username).toBe(newUsername);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ username: newUsername, password: 'fresh-new-password' });
    expect(login.status).toBe(200);
  });
});
