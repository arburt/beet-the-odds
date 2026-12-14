import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';

// The two kinds of account. (The client's AccountType in client/src/auth.ts matches.)
// "as const" keeps the exact strings instead of widening them to string[],
// so the type below can be built from this list: written once, used everywhere.
export const ACCOUNT_TYPES = ['donor', 'recipient'] as const;
// typeof ACCOUNT_TYPES[number] means "the type of any item in the list": 'donor' | 'recipient'.
export type AccountType = (typeof ACCOUNT_TYPES)[number];

// A "type guard": its return type, "value is AccountType", tells TypeScript that wherever
// this returns true, value really is an AccountType. Handy for values we didn't validate
// with Zod, like a cookie.
export function isAccountType(value: unknown): value is AccountType {
  return ACCOUNT_TYPES.includes(value as AccountType);
}

// The summary message every "fix these fields" 400 sends.
const FIX_FIELDS = 'Please fix the highlighted fields';

// Checks input (a request body, query, ...) against a schema.
// Passes: returns the checked, cleaned-up data, fully typed.
// Fails: sends a 400 listing each field's problems, and returns null.
// A route then only needs:
//   const listing = parseOr400(listingSchema, req.body, res);
//   if (!listing) return;
//
// <T extends z.ZodType> makes this "generic": T is whichever schema is passed in, and
// z.infer<T> is the type of data that schema produces. So passing listingSchema gives back
// a ListingInput, and passing profileSchema gives back a ProfileInput.
export function parseOr400<T extends z.ZodType>(schema: T, input: unknown, res: Response): z.infer<T> | null {
  const result = schema.safeParse(input);
  if (!result.success) {
    res.status(400).json({ error: FIX_FIELDS, fields: z.flattenError(result.error).fieldErrors });
    return null;
  }
  return result.data;
}

// The 400 for one field's problem found after the schema check passed, like an unknown
// ZIP code. Same shape as parseOr400's, so the form shows it under that field.
export function sendFieldError(res: Response, field: string, message: string) {
  res.status(400).json({ error: FIX_FIELDS, fields: { [field]: [message] } });
}

// Used when creating an account and when changing a password.
const newPassword = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(64, 'Password must be at most 64 characters');

// Text with spaces trimmed from both ends, at most maxLength characters long.
// Rules can be added after it, like trimmedText(100).min(3, '...').
// (Trimming comes first, so spaces at the ends don't count toward the limit.)
function trimmedText(maxLength: number) {
  return z.string().trim().max(maxLength, `Must be at most ${maxLength} characters`);
}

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
  accountType: z.enum(ACCOUNT_TYPES),
});

// Logging in only needs both fields filled in. Repeating the account rules here
// would tell attackers what passwords are allowed.
export const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1, 'Enter your username'),
  password: z.string().min(1, 'Enter your password'),
});

// Two-letter codes for the US states, DC and Puerto Rico: the choices in the client's
// state dropdown (client/src/states.ts, which also has their names).
const STATE_CODES = [
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA',
  'KS', 'KY', 'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM',
  'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'PR', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA',
  'WA', 'WV', 'WI', 'WY',
] as const;

// A 5-digit ZIP code. Used in addresses and in the distance search.
const zipCode = z.string().trim().regex(/^[0-9]{5}$/, 'Enter a 5-digit ZIP code');

// Address rules, shared by profiles and listings.
// The ... below copies these four fields into each schema.
const addressFields = {
  address: trimmedText(200).min(1, 'Enter a street address'),
  city: trimmedText(100).min(1, 'Enter a city'),
  // Uppercased first, so "mn" is accepted as MN. .pipe hands the result to the next rule.
  state: z.string().trim().toUpperCase().pipe(z.enum(STATE_CODES, 'Choose a state')),
  zip: zipCode,
};

// Rules for the profile form. Every field is optional.
export const profileSchema = z.object({
  entityName: optional(trimmedText(100)),
  contactName: optional(trimmedText(100)),
  email: optional(z.email('Enter a valid email address').toLowerCase()),
  phone: optional(z.string().regex(/^[0-9 ()+.-]{7,20}$/, 'Enter a valid phone number')),
  address: optional(addressFields.address),
  city: optional(addressFields.city),
  state: optional(addressFields.state),
  zip: optional(addressFields.zip),
  bio: optional(trimmedText(1000)),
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

// For router.param('id', checkListingId) in the listing routers. Express runs it before
// every route of that router whose path has :id in it (/:id, /:id/claim, ...), so the ID
// is checked in one place instead of in every route.
// value is the text from the URL, like "42" or "abc".
//   A valid ID: store the number in res.locals.listingId, then let the route run.
//   Anything else: no listing can have that ID, so answer 404 right here.
export function checkListingId(req: Request, res: Response, next: NextFunction, value: string) {
  const id = idParamSchema.safeParse(value);
  if (!id.success) {
    res.status(404).json({ error: 'Listing not found' });
    return; // no next(): the route never runs
  }
  res.locals.listingId = id.data;
  next();
}

// A date from <input type="date">, which always looks like 2026-12-31.
const dateText = z.iso.date('Enter a date');

// The client shows a label for each of these (CATEGORY_LABELS and CONDITION_LABELS in
// client/src/listings.ts), so a new one needs a label there too.
export const CATEGORIES = ['produce', 'dairy', 'meat', 'bakery', 'pantry', 'prepared', 'other'] as const;
export const CONDITIONS = ['fresh', 'imperfect', 'near_date'] as const;

// Rules for creating or editing a listing.
export const listingSchema = z
  .object({
    title: trimmedText(100).min(3, 'Title must be at least 3 characters'),
    description: optional(trimmedText(2000)),
    category: z.enum(CATEGORIES, 'Choose a category'),
    condition: z.enum(CONDITIONS, 'Choose a condition'),
    pounds: z.number('Enter a weight').int('Use whole pounds').positive('Must be more than 0').max(100000),
    pickupFrom: dateText,
    pickupUntil: dateText,
    // Optional: an empty box means "no best-before date".
    bestBefore: optional(dateText),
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
    q: trimmedText(100).optional(),
    category: z.enum(CATEGORIES, 'Choose a category').optional(),
    condition: z.enum(CONDITIONS, 'Choose a condition').optional(),
    // z.stringbool() turns "true" / "false" (and "1" / "0") into a real boolean.
    noCold: z.stringbool().optional(),
    near: zipCode.optional(),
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
