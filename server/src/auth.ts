import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

// Stop the server at startup if the secret is missing, instead of failing later.
function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is missing. Add it to your .env file.');
  }
  return secret;
}

const JWT_SECRET = getJwtSecret();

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
