import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.ts';
import { clearAuthCookie, hashPassword, requireAuth, setAuthCookie } from '../auth.ts';
import { loginSchema, parseOr400, registerSchema, type AccountType } from '../validation.ts';

const router = Router();

// What we send back about a user. Never include the password hash.
interface PublicUser {
  id: number;
  username: string;
  accountType: AccountType;
}

// POST /api/auth/register - create an account and log in
router.post('/register', async (req, res) => {
  // 1. Check the input. parseOr400 has already answered if it's not valid.
  const input = parseOr400(registerSchema, req.body, res);
  if (!input) {
    return;
  }
  const { username, password, accountType } = input;

  // 2. Make sure the username isn't taken.
  const existing = await db.query('SELECT id FROM users WHERE username = $1', [username]);
  if (existing.rows.length > 0) {
    res.status(409).json({ error: 'That username is taken' });
    return;
  }

  // 3. Hash the password.
  const passwordHash = await hashPassword(password);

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
  const input = parseOr400(loginSchema, req.body, res);
  if (!input) {
    return;
  }
  const { username, password } = input;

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

  // Send everything except the hash. "...rest" collects the properties not named before it.
  const { password_hash: _hash, ...publicUser } = user;
  setAuthCookie(res, user.id);
  res.status(200).json(publicUser);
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
