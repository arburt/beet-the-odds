import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db } from '../db.ts';
import { clearAuthCookie, requireAuth, setAuthCookie } from '../auth.ts';
import { loginSchema, registerSchema } from '../validation.ts';
import { userInfo } from 'node:os';

const router = Router();

// What we send back about a user. Never include the password hash.
interface PublicUser {
  id: number;
  username: string;
  accountType: 'donor' | 'recipient';
}

// POST /api/auth/register - create an account and log in
router.post('/register', async (req, res) => {
  // 1. Check the input. safeParse returns a result instead of throwing an error.
  const result = registerSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({
      error: 'Please fix the highlighted fields',
      fields: z.flattenError(result.error).fieldErrors,
    });
    return;
  }
  const { username, password, accountType } = result.data;

  // 2. Make sure the username isn't taken.
  const existing = await db.query('SELECT id FROM users WHERE username = $1', [username]);
  if (existing.rows.length > 0) {
    res.status(409).json({ error: 'That username is taken' });
    return;
  }

  // 3. Hash the password. The 12 controls how slow (and hard to crack) the hash is.
  const passwordHash = await bcrypt.hash(password, 12);

  // 4. Save the user. RETURNING sends back the new row's values.
  const inserted = await db.query<PublicUser>(
    `INSERT INTO users (username, password_hash, account_type)
     VALUES ($1, $2, $3)
     RETURNING id, username, account_type AS "accountType"`,
    [username, passwordHash, accountType]
  );
  const user = inserted.rows[0];

  // 5. Log them in and send back their details.
  setAuthCookie(res, user.id);
  res.status(201).json(user);
});

// POST /api/auth/login - log in to an existing account
router.post('/login', async (req, res) => {
  const result = loginSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({
      error: 'Invalid input',
    });
    return;
  }
  const { username, password } = result.data;

  const existing = await db.query<PublicUser & { password_hash: string | null }>(
    'SELECT id, username, account_type AS "accountType", password_hash FROM users WHERE username = $1',
    [username]
  );
  const user = existing.rows[0];
  // Google-only accounts have no password, so they can't log in this way.
  const passwordMatches =
    user && user.password_hash && (await bcrypt.compare(password, user.password_hash));

  if (!user || !passwordMatches) {
    res.status(401).json({
      error: 'Wrong username or password',
    });
    return;
  }

  setAuthCookie(res, user.id);
  res.status(200).json({
    id: user.id,
    username: user.username,
    accountType: user.accountType,
  });
});

// POST /api/auth/logout - log out
router.post('/logout', (req, res) => {
  clearAuthCookie(res);
  res.status(204).end();
});

// GET /api/auth/me - who is logged in? requireAuth runs first.
router.get('/me', requireAuth, async (req, res) => {
  const result = await db.query<PublicUser>(
    'SELECT id, username, account_type AS "accountType" FROM users WHERE id = $1',
    [res.locals.userId]
  );
  const user = result.rows[0];

  // The account may have been deleted after the token was created.
  if (!user) {
    clearAuthCookie(res);
    res.status(401).json({ error: 'You need to log in' });
    return;
  }

  res.json(user);
});

export default router;
