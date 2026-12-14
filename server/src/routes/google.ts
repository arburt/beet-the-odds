import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db } from '../db.ts';
import { COOKIE_DEFAULTS, setAuthCookie } from '../auth.ts';
import { requireEnv } from '../env.ts';
import { usernameBaseFromEmail } from '../username.ts';
import { isAccountType } from '../validation.ts';

const router = Router();

const CLIENT_ID = requireEnv('GOOGLE_CLIENT_ID');
const CLIENT_SECRET = requireEnv('GOOGLE_CLIENT_SECRET');
const REDIRECT_URI = requireEnv('GOOGLE_REDIRECT_URI');

const GOOGLE_SIGN_IN_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USER_INFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

// Short-lived cookies that remember things during the trip to Google and back.
const TEMPORARY_COOKIE = {
  ...COOKIE_DEFAULTS,
  maxAge: 10 * 60 * 1000, // 10 minutes
};

// What we need from Google's answers. Zod checks them, since they're outside data too.
const googleTokenSchema = z.object({
  access_token: z.string(),
});

const googleUserSchema = z.object({
  sub: z.string(), // Google's permanent ID for this person
  email: z.email(),
  email_verified: z.boolean(),
});
type GoogleUser = z.infer<typeof googleUserSchema>;

// GET /api/auth/google - step 1: send the visitor to Google's sign-in page
router.get('/', (req, res) => {
  // A random value we'll expect to get back. It proves the visitor who returns
  // from Google is the same one who started here.
  const state = crypto.randomBytes(16).toString('hex');
  res.cookie('oauth_state', state, TEMPORARY_COOKIE);

  // The register page sends the chosen account type, in case this is a new user.
  const accountType = req.query.accountType;
  if (isAccountType(accountType)) {
    res.cookie('oauth_account_type', accountType, TEMPORARY_COOKIE);
  } else {
    res.clearCookie('oauth_account_type');
  }

  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: 'openid email',
    state,
    prompt: 'select_account',
  });
  res.redirect(`${GOOGLE_SIGN_IN_URL}?${params}`);
});

// GET /api/auth/google/callback - step 2: Google sends the visitor back here
router.get('/callback', async (req, res) => {
  const { code, state } = req.query;
  const savedState = req.cookies.oauth_state;
  const accountType = req.cookies.oauth_account_type;
  res.clearCookie('oauth_state');
  res.clearCookie('oauth_account_type');

  // No code means they cancelled. A state mismatch means the request didn't start here.
  if (typeof code !== 'string' || !savedState || state !== savedState) {
    res.redirect('/login?error=google');
    return;
  }

  let googleUser: GoogleUser | null;
  try {
    googleUser = await getGoogleUser(code);
  } catch {
    googleUser = null; // Google couldn't be reached
  }
  if (!googleUser || !googleUser.email_verified) {
    res.redirect('/login?error=google');
    return;
  }

  // Has this Google account signed in before? Then log in that user.
  const linked = await db.query<{ user_id: number }>(
    'SELECT user_id FROM oauth_accounts WHERE provider = $1 AND provider_user_id = $2',
    ['google', googleUser.sub]
  );
  if (linked.rows[0]) {
    setAuthCookie(res, linked.rows[0].user_id);
    res.redirect('/listings');
    return;
  }

  // A new person. We need to know their account type, which only the register page sends.
  // isAccountType also tells TypeScript that below this, accountType is 'donor' | 'recipient'.
  if (!isAccountType(accountType)) {
    res.redirect('/register?error=google-new-account');
    return;
  }

  // Create the user and link the Google account in one statement, so we never
  // end up with one saved without the other.
  const randomDigits = crypto.randomInt(1000, 10000);
  const username = `${usernameBaseFromEmail(googleUser.email)}_${randomDigits}`;
  const created = await db.query<{ user_id: number }>(
    `WITH new_user AS (
       INSERT INTO users (username, account_type) VALUES ($1, $2) RETURNING id
     )
     INSERT INTO oauth_accounts (provider, provider_user_id, user_id)
     SELECT 'google', $3, id FROM new_user
     RETURNING user_id`,
    [username, accountType, googleUser.sub]
  );

  setAuthCookie(res, created.rows[0].user_id);
  res.redirect('/profile?welcome=1');
});

// Trade the one-time code for an access token, then ask Google who the person is.
// This happens server to server, so the client secret never reaches the browser.
async function getGoogleUser(code: string): Promise<GoogleUser | null> {
  const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      code,
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      redirect_uri: REDIRECT_URI,
      grant_type: 'authorization_code',
    }),
  });
  if (!tokenResponse.ok) {
    return null;
  }
  const tokens = googleTokenSchema.safeParse(await tokenResponse.json());
  if (!tokens.success) {
    return null;
  }

  const userResponse = await fetch(GOOGLE_USER_INFO_URL, {
    headers: { Authorization: `Bearer ${tokens.data.access_token}` },
  });
  if (!userResponse.ok) {
    return null;
  }

  const result = googleUserSchema.safeParse(await userResponse.json());
  return result.success ? result.data : null;
}

export default router;
