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

// Rules for creating an account. Zod checks the data and cleans it up.
export const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Username must be at least 3 characters')
    .max(30, 'Username must be at most 30 characters')
    .regex(/^[a-z0-9_]+$/, 'Use only letters, numbers, and underscores'),
  password: newPassword,
  accountType: z.enum(['donor', 'recipient']),
});

// Logging in only needs both fields filled in. Repeating the account rules here
// would tell attackers what passwords are allowed.
export const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1, 'Enter your username'),
  password: z.string().min(1, 'Enter your password'),
});

// Rules for the profile form.
export const profileSchema = z.object({
  entityName: z.string().trim().min(1, 'Enter your organization or farm name').max(100),
  contactName: z.string().trim().min(1, 'Enter a contact name').max(100),
  email: z.email('Enter a valid email address').trim().toLowerCase(),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9 ()+.-]{7,20}$/, 'Enter a valid phone number'),
  address: z.string().trim().min(1, 'Enter a street address').max(200),
  city: z.string().trim().min(1, 'Enter a city').max(100),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Use the two-letter state code, like MN'),
  zip: z.string().trim().regex(/^[0-9]{5}$/, 'Enter a 5-digit ZIP code'),
  bio: optionalText(1000),
  // Only http and https links, so nobody can save a link that runs code (javascript:...).
  website: z
    .union([z.literal(''), z.url({ protocol: /^https?$/, error: 'Enter a full link starting with http:// or https://' })])
    .transform((value) => (value === '' ? null : value)),
});

// Rules for changing a password. Google-only accounts have no current password.
export const changePasswordSchema = z.object({
  currentPassword: z.string().optional(),
  newPassword,
});

// TypeScript types created from the schemas, so the two can never disagree.
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;
