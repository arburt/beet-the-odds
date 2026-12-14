// Shared listing types and display helpers, used by several pages.

// The values the server accepts (keys), and the words we show people (values).
// The server's lists of these keys are CATEGORIES and CONDITIONS in server/src/validation.ts.
// "as const" keeps the exact keys, so the types below can be made from them.
// "satisfies" checks every value is a string, without losing those exact keys.
export const CATEGORY_LABELS = {
  produce: 'Produce',
  dairy: 'Dairy',
  meat: 'Meat & fish',
  bakery: 'Bakery',
  pantry: 'Pantry & dry goods',
  prepared: 'Prepared food',
  other: 'Other',
} as const satisfies Record<string, string>;

export const CONDITION_LABELS = {
  fresh: 'Fresh',
  imperfect: 'Imperfect (odd shape, bruised)',
  near_date: 'Near its best-before date',
} as const satisfies Record<string, string>;

// keyof typeof gives the object's keys as a type: 'produce' | 'dairy' | ...
// So a typo like 'diary' is now an error, and adding a category above updates these too.
export type Category = keyof typeof CATEGORY_LABELS;
export type Condition = keyof typeof CONDITION_LABELS;

export interface Photo {
  id: number;
  filename: string;
}

// The other person in a claim. Profile fields are optional, so any can be null.
// (Matches Contact in server/src/routes/listings.ts.)
export interface Contact {
  name: string | null;
  contactName: string | null;
  email: string | null;
  phone: string | null;
}

export type ListingStatus = 'available' | 'claimed' | 'picked_up';

// One listing, as the server sends it. Matches ListingRow in server/src/listingSql.ts,
// except that dates arrive as text, because JSON has no Date type.
export interface Listing {
  id: number;
  userId: number;
  donorName: string | null;
  title: string;
  description: string | null;
  category: Category;
  condition: Condition;
  pounds: number;
  pickupFrom: string;
  pickupUntil: string;
  bestBefore: string | null;
  needsCold: boolean;
  address: string;
  city: string;
  state: string;
  zip: string;
  status: ListingStatus;
  createdAt: string;
  // Who claimed it (a user ID), and when. null until it happens.
  claimedBy: number | null;
  claimedAt: string | null;
  pickedUpAt: string | null;
  // The first photo's file name, or null if there are none.
  coverPhoto: string | null;
  // Where the listing is, for the map: its looked-up address, or if that failed,
  // the center of its ZIP code. null if we know neither.
  latitude: number | null;
  longitude: number | null;
  // true if latitude/longitude come from the address itself, false if from the ZIP code.
  exactLocation: boolean;
  // Miles from the searched ZIP code. Only sent when searching near one.
  distanceMiles?: number;
  // These two are only sent when loading a single listing.
  photos?: Photo[];
  // The other person in the claim, if you're one of the two people involved.
  contact?: Contact | null;
}

export const STATUS_LABELS: Record<ListingStatus, string> = {
  available: 'Available',
  claimed: 'Claimed',
  picked_up: 'Picked up',
};

// A photo picked on the listing form but not uploaded yet. It's uploaded when the
// form is saved. previewUrl is a temporary address for showing the file before then.
export interface NewPhoto {
  file: File;
  previewUrl: string;
}

// The server's photo rules (see server/src/photos.ts), repeated here so the form can
// warn people before they save. The server still checks; these only save a wasted trip.
export const MAX_PHOTOS = 5;
export const MAX_PHOTO_MB = 5;
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
type PhotoType = (typeof PHOTO_TYPES)[number];

// A type guard: true for the file types above, and then TypeScript treats the value as one.
// "as readonly string[]" lets .includes take any string. (On the exact list of three,
// TypeScript only allows passing one of those three, which is what we're checking for.)
export function isPhotoType(value: string): value is PhotoType {
  return (PHOTO_TYPES as readonly string[]).includes(value);
}

// The address the server serves a photo file from.
export function photoUrl(filename: string): string {
  return `/api/photos/${filename}`;
}

// How dates are shown, like "Dec 20, 2026". Shared by the two functions below.
const DATE_FORMAT: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' };

// For moments in time, like claimedAt ("2026-12-12T20:15:00.000Z").
// Unlike plain dates, these are exact instants, so converting to local time is correct.
export function formatTimestamp(text: string): string {
  return new Date(text).toLocaleDateString('en-US', DATE_FORMAT);
}

// Turns "2026-12-20" into "Dec 20, 2026".
// new Date('2026-12-20') would read it as midnight UTC, which is the evening of
// Dec 19 in the US, so we build the date from its parts in local time instead.
export function formatDate(text: string): string {
  const [year, month, day] = text.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', DATE_FORMAT);
}
