// Helpers shared by the test files. (Only tests import this file.)
import { randomInt } from 'node:crypto';
import request from 'supertest';
import { app } from './app.ts';
import { db } from './db.ts';
import type { AccountType } from './validation.ts';

export const TEST_PASSWORD = 'correct-horse';

// The users this test file has created, so finishTests() can delete them.
// Vitest runs each test file separately, so every file has its own list.
const createdUserIds: number[] = [];

// A logged-in test account. The agent keeps the login cookie between requests, like a
// browser, so agent.get(...) and agent.post(...) are sent as this user.
export interface TestUser {
  id: number;
  username: string;
  agent: ReturnType<typeof request.agent>;
}

// Registers a new account with a unique name, logs in as it, and remembers it for cleanup.
// label goes into the username, which makes leftover test users easy to recognize.
export async function createTestUser(label: string, accountType: AccountType): Promise<TestUser> {
  // The time and a random number, both in base 36 (0-9 and a-z) to keep them short.
  // Test files run at the same time, so the time alone could repeat.
  const unique = Date.now().toString(36) + randomInt(36 ** 3).toString(36);
  const username = `test_${label}_${unique}`;
  if (username.length > 30) {
    // Usernames can be at most 30 characters (see validation.ts).
    throw new Error(`Test label "${label}" is too long for a username`);
  }

  const agent = request.agent(app);
  const response = await agent.post('/api/auth/register').send({ username, password: TEST_PASSWORD, accountType });
  if (response.status !== 201) {
    throw new Error(`Could not create test user ${username}: ${response.status} ${JSON.stringify(response.body)}`);
  }

  createdUserIds.push(response.body.id);
  return { id: response.body.id, username, agent };
}

// The IDs of the users this file created. For cleanup that has to happen before they're deleted.
export function testUserIds(): number[] {
  return [...createdUserIds];
}

// A valid listing to post in tests. Pass changes to override any field:
//   testListing({ title: 'Bruised apples', state: 'mn' })
// The pickup window is far in the future, so test listings never expire. (A listing whose
// window has ended disappears from searches, which would quietly change what tests check.)
export function testListing(changes: Record<string, unknown> = {}) {
  return {
    title: 'Test carrots',
    description: '',
    category: 'produce',
    condition: 'fresh',
    pounds: 10,
    pickupFrom: '2099-01-10',
    pickupUntil: '2099-01-12',
    bestBefore: '',
    needsCold: false,
    address: '1 Test Ln',
    city: 'Northfield',
    state: 'MN',
    zip: '55057',
    ...changes,
  };
}

// Run in afterAll: deletes this file's test users (and with them, their listings and photo
// rows, through ON DELETE CASCADE), then closes the database connections so Vitest can exit.
// Deleting by ID also catches users whose username a test changed.
export async function finishTests() {
  await db.query('DELETE FROM users WHERE id = ANY($1)', [createdUserIds]);
  await db.end();
}
