import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { db } from './db.ts';
import { requireEnv } from './env.ts';

const JWT_SECRET = requireEnv('JWT_SECRET');

const ONE_WEEK_IN_MS = 7 * 24 * 60 * 60 * 1000;

// Create a signed token saying who is logged in, and store it in a cookie.
export function setAuthCookie(res: Response, userId: number) {
  const token = jwt.sign({ userId }, JWT_SECRET, { expiresIn: '7d' });

  res.cookie('token', token, {
    httpOnly: true, // JavaScript in the browser can't read it
    sameSite: 'lax', // other websites can't send it with their requests
    secure: process.env.NODE_ENV === 'production', // HTTPS only, once deployed
    maxAge: ONE_WEEK_IN_MS,
  });
}

export function clearAuthCookie(res: Response) {
  res.clearCookie('token');
}

// Who is logged in, or null if nobody is. Never refuses the request, so it suits
// pages anyone can see that show a little more to some people.
export function getUserId(req: Request): number | null {
  const token = req.cookies.token;
  if (!token) {
    return null;
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET) as { userId: number };
    return payload.userId;
  } catch {
    // The token was changed, made with a different secret, or has expired.
    return null;
  }
}

// Middleware: runs before a route and only lets logged-in users through.
// On success, the route can read the user's ID from res.locals.userId.
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const userId = getUserId(req);
  if (userId === null) {
    res.status(401).json({ error: 'You need to log in' });
    return;
  }

  res.locals.userId = userId;
  next();
}

// Builds a middleware that only lets one account type through.
// This function doesn't check anything itself: it returns the function that does.
// Use the result after requireAuth, which sets the user ID.
// The account type is read from the database, not the request, so nobody can fake it.
function requireAccountType(accountType: 'donor' | 'recipient', message: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const result = await db.query<{ account_type: string }>(
      'SELECT account_type FROM users WHERE id = $1',
      [res.locals.userId]
    );

    if (result.rows[0]?.account_type !== accountType) {
      // 403 means "we know who you are, but you're not allowed to do this".
      res.status(403).json({ error: message });
      return;
    }
    next();
  };
}

export const requireDonor = requireAccountType('donor', 'Only donors can post listings');
export const requireRecipient = requireAccountType('recipient', 'Only food banks and nonprofits can claim food');
