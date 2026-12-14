import { app } from './app.ts';
import { startDemoRefresh } from './demo.ts';

const PORT = 3000;

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});

// Keep the demo listings' dates current. This lives here, not in app.ts,
// so tests (which import app.ts) don't start a daily timer.
startDemoRefresh();
