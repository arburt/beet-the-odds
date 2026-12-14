import { describe, expect, test } from 'vitest';
import { profileSchema, registerSchema } from './validation.ts';

// A valid example to copy and change in each test.
const validUser = { username: 'green_acres', password: 'correct-horse', accountType: 'donor' };

describe('registerSchema', () => {
  test('accepts valid input', () => {
    const result = registerSchema.safeParse(validUser);
    expect(result.success).toBe(true);
  });

  test('trims spaces and lowercases the username', () => {
    const result = registerSchema.safeParse({ ...validUser, username: '  Green_Acres ' });
    expect(result.data?.username).toBe('green_acres');
  });

  test('rejects a username with spaces in the middle', () => {
    const result = registerSchema.safeParse({ ...validUser, username: 'green acres' });
    expect(result.success).toBe(false);
  });

  test('rejects a password shorter than 8 characters', () => {
    const result = registerSchema.safeParse({ ...validUser, password: 'short' });
    expect(result.success).toBe(false);
  });

  test('rejects an unknown account type', () => {
    const result = registerSchema.safeParse({ ...validUser, accountType: 'admin' });
    expect(result.success).toBe(false);
  });
});

describe('state codes', () => {
  // Only the state matters here; every other profile field is optional.
  function checkState(state: string) {
    return profileSchema.safeParse({
      entityName: '', contactName: '', email: '', phone: '', address: '',
      city: '', state, zip: '', bio: '', website: '',
    });
  }

  test('accepts a real state code in any case', () => {
    expect(checkState('mn').data?.state).toBe('MN');
  });

  test('rejects two letters that are not a state', () => {
    expect(checkState('XX').success).toBe(false);
  });

  test('allows leaving the state empty on a profile', () => {
    expect(checkState('').data?.state).toBe(null);
  });
});
