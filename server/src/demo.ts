import { db } from './db.ts';

// Keeps the demo listings looking current.
//
// The seed creates demo listings with dates relative to the day it ran
// ("pick up from today until 5 days from now"). As days pass, those windows end
// and the demo empties out. This moves each demo listing's dates forward by the
// number of days since it was "posted" (created_at), so it looks freshly posted
// again, with every date in the same place relative to the others.
//
// Only the demo accounts' listings are touched (usernames starting with "demo_").
// Running it twice on the same day does nothing the second time: the gap is then 0 days.
export async function refreshDemoDates(): Promise<number> {
  // DATE - DATE gives a whole number of days. This is how far each listing has fallen behind.
  // In an UPDATE, every expression reads the row's values from BEFORE the update,
  // so this still means the old gap even on the lines after created_at is changed.
  const daysBehind = '(CURRENT_DATE - l.created_at::date)';

  const result = await db.query(
    `UPDATE listings l
     SET pickup_from = l.pickup_from + ${daysBehind},
         pickup_until = l.pickup_until + ${daysBehind},
         best_before = l.best_before + ${daysBehind},
         created_at = l.created_at + (${daysBehind} * interval '1 day'),
         claimed_at = l.claimed_at + (${daysBehind} * interval '1 day'),
         picked_up_at = l.picked_up_at + (${daysBehind} * interval '1 day')
     FROM users u
     WHERE u.id = l.user_id
       AND u.username LIKE 'demo\\_%'
       AND l.created_at::date < CURRENT_DATE`
  );
  return result.rowCount ?? 0;
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// Refreshes now, then once a day. A failure is logged and doesn't stop the server:
// stale demo dates are a cosmetic problem, not a reason to go offline.
export function startDemoRefresh() {
  async function refresh() {
    try {
      const moved = await refreshDemoDates();
      if (moved > 0) {
        console.log(`Moved ${moved} demo listings' dates forward`);
      }
    } catch (error) {
      console.error('Could not refresh demo dates:', error);
    }
  }

  refresh();
  setInterval(refresh, ONE_DAY_MS);
}
