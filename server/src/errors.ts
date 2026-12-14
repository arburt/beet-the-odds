import type { NextFunction, Request, Response } from 'express';

// A type guard: true if the error carries a numeric HTTP status, like the
// { status: 400 } that express.json() attaches when a body isn't valid JSON.
function hasStatus(error: unknown): error is { status: number } {
  return typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number';
}

// Middleware for any /api address no route matched.
// It's added after every router, so a request only gets here if nothing else answered it.
export function notFound(req: Request, res: Response) {
  res.status(404).json({ error: 'Not found' });
}

// Express treats a middleware with FOUR parameters as an error handler. It's skipped
// normally, and only runs when a route throws (or an async route's promise fails),
// or when middleware calls next(error).
//
// Our routes already send their own 400/401/403/404/409 answers. This catches
// everything else, so the client always gets JSON and never Express's HTML error page.
export function errorHandler(error: unknown, req: Request, res: Response, next: NextFunction) {
  // If part of an answer was already sent, we can't start a new one.
  // Hand it back to Express, which closes the connection.
  if (res.headersSent) {
    next(error);
    return;
  }

  // Some errors carry an HTTP status saying they're the CLIENT's fault. For example,
  // express.json() sets status 400 when the body isn't valid JSON.
  // This reads that status if there is one, or uses 500.
  const status = hasStatus(error) ? error.status : 500;

  //   Never send error.message or error.stack to the client.
  if (status >= 400 && status < 500) {
    res.status(status).json({ error: 'Invalid request' });
    return;
  }
  
  console.error('Unexpected error:', error);
  res.status(500).json({ error: 'Something went wrong on our end' });
}
