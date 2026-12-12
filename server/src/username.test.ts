import { describe, expect, test } from 'vitest';
import { usernameBaseFromEmail } from './username.ts';

describe('usernameBaseFromEmail', () => {
  test('uses the part before the @, in lowercase', () => {
    expect(usernameBaseFromEmail('Farmer@example.com')).toBe('farmer');
  });

  test('replaces characters that usernames do not allow', () => {
    expect(usernameBaseFromEmail('jane.doe@gmail.com')).toBe('jane_doe');
    expect(usernameBaseFromEmail('farm+eggs@example.com')).toBe('farm_eggs');
  });

  test('keeps numbers and underscores', () => {
    expect(usernameBaseFromEmail('green_acres_2@example.com')).toBe('green_acres_2');
  });

  test('keeps at most 20 characters', () => {
    expect(usernameBaseFromEmail('a_very_long_name_for_an_email@example.com')).toBe('a_very_long_name_for');
  });
});
