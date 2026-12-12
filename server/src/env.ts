// Read a setting from the environment, or stop the server at startup if it's missing.
// Failing right away is easier to debug than failing later in the middle of a request.
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is missing. Add it to your .env file.`);
  }
  return value;
}
