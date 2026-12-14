import express from 'express';
import cookieParser from 'cookie-parser';
import authRouter from './routes/auth.ts';
import googleRouter from './routes/google.ts';
import listingsRouter from './routes/listings.ts';
import claimsRouter from './routes/claims.ts';
import listingPhotosRouter from './routes/listingPhotos.ts';
import profileRouter from './routes/profile.ts';
import { DEMO_PHOTO_DIR, UPLOAD_DIR } from './photos.ts';
import { errorHandler, notFound } from './errors.ts';

// The app lives in its own file so tests can use it without starting the server.
export const app = express();

// In production, requests arrive through one proxy (Caddy). This tells Express to trust
// the headers Caddy adds, so req.ip is the visitor's address and req.protocol is "https".
app.set('trust proxy', 1);

// Read JSON request bodies and make them available as req.body.
app.use(express.json());

// Read cookies and make them available as req.cookies.
app.use(cookieParser());

// A quick way to check that the server is running.
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Serve uploaded photos as plain files, e.g. /api/photos/1b2c....jpg
// "nosniff" tells browsers to trust the file extension (.jpg) and never guess the type,
// so a file that secretly contains HTML or JavaScript can't run as a web page.
// If a file isn't in the uploads folder, the demo photos folder is checked next.
const photoOptions = { setHeaders: (res: express.Response) => res.set('X-Content-Type-Options', 'nosniff') };
app.use('/api/photos', express.static(UPLOAD_DIR, photoOptions), express.static(DEMO_PHOTO_DIR, photoOptions));

app.use('/api/auth/google', googleRouter);
app.use('/api/auth', authRouter);
// Three routers share /api/listings. Express tries them in this order, and moves on to the
// next when one has no matching route. Claims come first: GET /claimed would otherwise
// match listings.ts's GET /:id, which would answer 404 for the "ID" claimed.
app.use('/api/listings', claimsRouter);
app.use('/api/listings', listingPhotosRouter);
app.use('/api/listings', listingsRouter);
app.use('/api/profile', profileRouter);

// These two must come LAST: Express runs middleware in the order it's added.
// Anything under /api that no route above answered:
app.use('/api', notFound);
// Any error thrown above:
app.use(errorHandler);
