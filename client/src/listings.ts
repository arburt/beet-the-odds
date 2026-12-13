// Shared listing types and display helpers, used by several pages.

export interface Photo {
  id: number;
  filename: string;
}

export interface Listing {
  id: number;
  userId: number;
  donorName: string | null;
  title: string;
  description: string | null;
  category: string;
  condition: string;
  pounds: number;
  pickupFrom: string;
  pickupUntil: string;
  bestBefore: string | null;
  needsCold: boolean;
  address: string;
  city: string;
  state: string;
  zip: string;
  status: 'available' | 'claimed' | 'picked_up';
  createdAt: string;
  // The first photo's file name, or null if there are none.
  coverPhoto: string | null;
  // All photos. Only sent when loading a single listing.
  photos?: Photo[];
}

// The address the server serves a photo file from.
export function photoUrl(filename: string): string {
  return `/api/photos/${filename}`;
}

// The values the server accepts (keys), and the words we show people (values).
export const CATEGORY_LABELS: Record<string, string> = {
  produce: 'Produce',
  dairy: 'Dairy',
  meat: 'Meat & fish',
  bakery: 'Bakery',
  pantry: 'Pantry & dry goods',
  prepared: 'Prepared food',
  other: 'Other',
};

export const CONDITION_LABELS: Record<string, string> = {
  fresh: 'Fresh',
  imperfect: 'Imperfect (odd shape, bruised)',
  near_date: 'Near its best-before date',
};

// Turns "2026-12-20" into "Dec 20, 2026".
// new Date('2026-12-20') would read it as midnight UTC, which is the evening of
// Dec 19 in the US, so we build the date from its parts in local time instead.
export function formatDate(text: string): string {
  const [year, month, day] = text.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
