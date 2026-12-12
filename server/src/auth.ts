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

// Middleware: runs before a route and only lets logged-in users through.
// On success, the route can read the user's ID from res.locals.userId.
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies.token;

  if (!token) {
    res.status(401).json({ error: 'You need to log in' });
    return;
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET) as { userId: number };
    res.locals.userId = payload.userId;
    next();
  } catch {
    // The token was changed, made with a different secret, or has expired.
    res.status(401).json({ error: 'You need to log in' });
  }
}

// Middleware: only lets donors through. Use it after requireAuth, which sets the user ID.
// The account type is read from the database, not the request, so nobody can fake it.
export async function requireDonor(req: Request, res: Response, next: NextFunction) {
  const result = await db.query<{ account_type: string }>(
    'SELECT account_type FROM users WHERE id = $1',
    [res.locals.userId]
  );

  if (result.rows[0]?.account_type !== 'donor') {
    // 403 means "we know who you are, but you're not allowed to do this".
    res.status(403).json({ error: 'Only donors can post listings' });
    return;
  }
  next();
}
