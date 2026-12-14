import { z } from 'zod';

// Used when creating an account and when changing a password.
const newPassword = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(64, 'Password must be at most 64 characters');

// An optional text field. An empty box is saved as null (no value).
function optionalText(maxLength: number) {
  return z
    .string()
    .trim()
    .max(maxLength, `Must be at most ${maxLength} characters`)
    .transform((value) => (value === '' ? null : value));
}

// Used when creating an account and when changing a username.
const username = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Username must be at least 3 characters')
  .max(30, 'Username must be at most 30 characters')
  .regex(/^[a-z0-9_]+$/, 'Use only letters, numbers, and underscores');

// Rules for creating an account. Zod checks the data and cleans it up.
export const registerSchema = z.object({
  username,
  password: newPassword,
  accountType: z.enum(['donor', 'recipient']),
});

// Logging in only needs both fields filled in. Repeating the account rules here
// would tell attackers what passwords are allowed.
export const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1, 'Enter your username'),
  password: z.string().min(1, 'Enter your password'),
});

// Address rules, shared by profiles and listings.
// The ... below copies these four fields into each schema.
const addressFields = {
  address: z.string().trim().min(1, 'Enter a street address').max(200),
  city: z.string().trim().min(1, 'Enter a city').max(100),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Use the two-letter state code, like MN'),
  zip: z.string().trim().regex(/^[0-9]{5}$/, 'Enter a 5-digit ZIP code'),
};

// Makes any text rule optional: trims the box, turns an empty box into null,
// and only runs the given rule when something was actually typed.
// .pipe() passes the result of the first schema on to the second one.
// z.ZodType<unknown, string> means "any rule whose input is a string".
function optional<T extends z.ZodType<unknown, string>>(rule: T) {
  return z
    .string()
    .trim()
    .transform((value) => (value === '' ? null : value))
    .pipe(rule.nullable());
}

// Rules for the profile form. Every field is optional.
export const profileSchema = z.object({
  entityName: optional(z.string().max(100, 'Must be at most 100 characters')),
  contactName: optional(z.string().max(100, 'Must be at most 100 characters')),
  email: optional(z.email('Enter a valid email address').toLowerCase()),
  phone: optional(z.string().regex(/^[0-9 ()+.-]{7,20}$/, 'Enter a valid phone number')),
  address: optional(addressFields.address),
  city: optional(addressFields.city),
  state: optional(addressFields.state),
  zip: optional(addressFields.zip),
  bio: optionalText(1000),
  website: optional(z.url({ protocol: /^https?$/, error: 'Enter a full link starting with http:// or https://' })),
});

// Rules for changing a username.
export const changeUsernameSchema = z.object({ username });

// Rules for changing a password. Google-only accounts have no current password.
export const changePasswordSchema = z.object({
  currentPassword: z.string().optional(),
  newPassword,
});

// The number in URLs like /api/listings/42. Turns the text "42" into the number 42,
// and rejects things like "abc" before they reach the database.
export const idParamSchema = z.coerce.number().int().positive();

// A date from <input type="date">, which always looks like 2026-12-31.
const dateText = z.iso.date('Enter a date');

export const CATEGORIES = ['produce', 'dairy', 'meat', 'bakery', 'pantry', 'prepared', 'other'] as const;
export const CONDITIONS = ['fresh', 'imperfect', 'near_date'] as const;

// Rules for creating or editing a listing.
export const listingSchema = z
  .object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(100),
    description: optionalText(2000),
    category: z.enum(CATEGORIES, 'Choose a category'),
    condition: z.enum(CONDITIONS, 'Choose a condition'),
    pounds: z.number('Enter a weight').int('Use whole pounds').positive('Must be more than 0').max(100000),
    pickupFrom: dateText,
    pickupUntil: dateText,
    // Optional: an empty box means "no best-before date".
    bestBefore: z.union([z.literal(''), dateText]).transform((value) => (value === '' ? null : value)),
    needsCold: z.boolean(),
    ...addressFields,
  })
  // A check that compares two fields. "path" says which field shows the error.
  // Dates in YYYY-MM-DD form sort correctly as plain text, so >= works.
  .refine((listing) => listing.pickupUntil >= listing.pickupFrom, {
    message: 'Must be on or after the first pickup day',
    path: ['pickupUntil'],
  });

// Search filters for the listings page, read from the URL, like
// /api/listings?category=produce&near=55057&maxMiles=25
// Everything in a URL arrives as text, hence z.coerce and z.stringbool.
// Every filter is optional: leaving one out means "don't filter by this".
export const listingFiltersSchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    category: z.enum(CATEGORIES, 'Choose a category').optional(),
    condition: z.enum(CONDITIONS, 'Choose a condition').optional(),
    // z.stringbool() turns "true" / "false" (and "1" / "0") into a real boolean.
    noCold: z.stringbool().optional(),
    near: z.string().trim().regex(/^[0-9]{5}$/, 'Enter a 5-digit ZIP code').optional(),
    maxMiles: z.coerce.number('Enter a number of miles').positive('Must be more than 0').max(500).optional(),
  })
  .refine((filters) => filters.maxMiles === undefined || filters.near !== undefined, {
    message: 'Enter a ZIP code to search by distance',
    path: ['near'],
  });

// TypeScript types created from the schemas, so the two can never disagree.
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;
export type ListingInput = z.infer<typeof listingSchema>;
