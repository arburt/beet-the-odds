import express from 'express';
import listingsRouter from './routes/listings.ts';

const app = express();
const PORT = 3000;

// Read JSON request bodies and make them available as req.body.
app.use(express.json());

// A quick way to check that the server is running.
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Any URL starting with /api/listings is handled by listingsRouter.
app.use('/api/listings', listingsRouter);

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
