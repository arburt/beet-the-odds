import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db } from '../db.ts';
import { requireAuth } from '../auth.ts';
import { changePasswordSchema, changeUsernameSchema, profileSchema } from '../validation.ts';

const router = Router();

// Every route in this file needs a logged-in user.
router.use(requireAuth);

// The profile columns, renamed from snake_case to camelCase for JavaScript.
const PROFILE_COLUMNS = `
  username,
  account_type AS "accountType",
  entity_name AS "entityName",
  contact_name AS "contactName",
  email, phone, address, city, state, zip, bio, website,
  password_hash IS NOT NULL AS "hasPassword"`;

// GET /api/profile - the logged-in user's profile
router.get('/', async (req, res) => {
  const result = await db.query(`SELECT ${PROFILE_COLUMNS} FROM users WHERE id = $1`, [
    res.locals.userId,
  ]);
  res.json(result.rows[0]);
});

// PUT /api/profile - save the profile form
router.put('/', async (req, res) => {
  const result = profileSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({
      error: 'Please fix the highlighted fields',
      fields: z.flattenError(result.error).fieldErrors,
    });
    return;
  }
  const profile = result.data;

  const updated = await db.query(
    `UPDATE users
     SET entity_name = $1, contact_name = $2, email = $3, phone = $4, address = $5,
         city = $6, state = $7, zip = $8, bio = $9, website = $10
     WHERE id = $11
     RETURNING ${PROFILE_COLUMNS}`,
    [
      profile.entityName,
      profile.contactName,
      profile.email,
      profile.phone,
      profile.address,
      profile.city,
      profile.state,
      profile.zip,
      profile.bio,
      profile.website,
      res.locals.userId,
    ]
  );
  res.json(updated.rows[0]);
});

// PUT /api/profile/username - change the username
router.put('/username', async (req, res) => {
  const result = changeUsernameSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({ error: 'Invalid input', fields: z.flattenError(result.error).fieldErrors });
    return;
  }

  try {
    const updated = await db.query<{ username: string }>(
      'UPDATE users SET username = $1 WHERE id = $2 RETURNING username',
      [result.data.username, res.locals.userId]
    );
    res.json(updated.rows[0]);
  } catch (error) {
    // The username column is UNIQUE, so the database refuses a name someone else has.
    // 23505 is PostgreSQL's code for "unique rule broken". Any other error is a real
    // problem, so we throw it again and Express sends a 500.
    if ((error as { code?: string }).code === '23505') {
      res.status(409).json({ error: 'That username is taken', fields: { username: ['That username is taken'] } });
      return;
    }
    throw error;
  }
});

// PUT /api/profile/password - change (or, for Google-only accounts, set) the password
router.put('/password', async (req, res) => {
  const result = changePasswordSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({
      error: 'Invalid input',
      fields: z.flattenError(result.error).fieldErrors,
    });
    return;
  }

  const userResult = await db.query<{ password_hash: string | null }>(
    'SELECT password_hash FROM users WHERE id = $1',
    [res.locals.userId]
  );
  const passwordHash = userResult.rows[0]?.password_hash;

  const { newPassword, currentPassword } = result.data;

  const passwordMatches = passwordHash && (await bcrypt.compare(currentPassword ?? '', passwordHash));

  if (passwordHash && !passwordMatches) {
    res.status(400).json({
      error: 'Current password is incorrect',
    });
    return;
  }

  // Saving a change to an existing row:
  const newHash = await bcrypt.hash(newPassword, 12);
  await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [newHash, res.locals.userId]);

  // Sending success with no content:
  res.status(204).end();
});

export default router;
