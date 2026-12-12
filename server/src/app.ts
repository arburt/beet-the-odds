import express from 'express';
import cookieParser from 'cookie-parser';
import authRouter from './routes/auth.ts';
import googleRouter from './routes/google.ts';
import listingsRouter from './routes/listings.ts';
import profileRouter from './routes/profile.ts';

// The app lives in its own file so tests can use it without starting the server.
export const app = express();

// Read JSON request bodies and make them available as req.body.
app.use(express.json());

// Read cookies and make them available as req.cookies.
app.use(cookieParser());

// A quick way to check that the server is running.
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth/google', googleRouter);
app.use('/api/auth', authRouter);
app.use('/api/listings', listingsRouter);
app.use('/api/profile', profileRouter);
