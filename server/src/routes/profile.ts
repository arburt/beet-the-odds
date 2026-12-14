import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db, isUniqueViolation } from '../db.ts';
import { hashPassword, requireAuth } from '../auth.ts';
import {
  changePasswordSchema,
  changeUsernameSchema,
  parseOr400,
  profileSchema,
  type AccountType,
  type ProfileInput,
} from '../validation.ts';
import { findZipOr400 } from '../zipCodes.ts';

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

// One row as PROFILE_COLUMNS returns it: the profile form's fields (each saved as text,
// or null when left empty), plus a few account details.
// ProfileInput is the type Zod gives the checked form, so the two always have the same fields.
type ProfileRow = ProfileInput & {
  username: string;
  accountType: AccountType;
  hasPassword: boolean;
};

// GET /api/profile - the logged-in user's profile
router.get('/', async (req, res) => {
  const result = await db.query<ProfileRow>(`SELECT ${PROFILE_COLUMNS} FROM users WHERE id = $1`, [
    res.locals.userId,
  ]);
  res.json(result.rows[0]);
});

// PUT /api/profile - save the profile form
router.put('/', async (req, res) => {
  const profile = parseOr400(profileSchema, req.body, res);
  if (!profile) {
    return;
  }
  // The ZIP is optional on a profile (null when left blank), so only check one that was typed.
  if (profile.zip !== null && !(await findZipOr400(profile.zip, 'zip', res))) {
    return;
  }

  const updated = await db.query<ProfileRow>(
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
  const input = parseOr400(changeUsernameSchema, req.body, res);
  if (!input) {
    return;
  }

  try {
    const updated = await db.query<{ username: string }>(
      'UPDATE users SET username = $1 WHERE id = $2 RETURNING username',
      [input.username, res.locals.userId]
    );
    res.json(updated.rows[0]);
  } catch (error) {
    // The username column is UNIQUE, so the database refuses a name someone else has.
    // Any other error is a real problem, so we throw it again and Express sends a 500.
    if (isUniqueViolation(error)) {
      res.status(409).json({ error: 'That username is taken', fields: { username: ['That username is taken'] } });
      return;
    }
    throw error;
  }
});

// PUT /api/profile/password - change (or, for Google-only accounts, set) the password
router.put('/password', async (req, res) => {
  const input = parseOr400(changePasswordSchema, req.body, res);
  if (!input) {
    return;
  }

  const userResult = await db.query<{ password_hash: string | null }>(
    'SELECT password_hash FROM users WHERE id = $1',
    [res.locals.userId]
  );
  const passwordHash = userResult.rows[0]?.password_hash;

  const { newPassword, currentPassword } = input;

  const passwordMatches = passwordHash && (await bcrypt.compare(currentPassword ?? '', passwordHash));

  if (passwordHash && !passwordMatches) {
    res.status(400).json({
      error: 'Current password is incorrect',
    });
    return;
  }

  // Saving a change to an existing row:
  const newHash = await hashPassword(newPassword);
  await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [newHash, res.locals.userId]);

  // Sending success with no content:
  res.status(204).end();
});

export default router;
