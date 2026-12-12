// Turn an email address into the start of a username that passes our rules
// (lowercase letters, numbers, and underscores). The route adds random digits after it.
//
// Examples:
//   'Jane.Doe@gmail.com'    -> 'jane_doe'
//   'farm+eggs@example.com' -> 'farm_eggs'
export function usernameBaseFromEmail(email: string): string {
  return email.split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 20);
}
