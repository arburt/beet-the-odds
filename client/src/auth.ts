import { ref } from 'vue';
import { apiRequest } from './api';

// Matches ACCOUNT_TYPES in server/src/validation.ts.
export type AccountType = 'donor' | 'recipient';

export interface User {
  id: number;
  username: string;
  accountType: AccountType;
}

// The logged-in user, or null if nobody is logged in.
// Any component can import this, and it updates everywhere at once.
export const currentUser = ref<User | null>(null);

// Ask the server who is logged in, using the login cookie.
export async function loadCurrentUser() {
  try {
    currentUser.value = await apiRequest<User>('/api/auth/me');
  } catch {
    // Not logged in (401), or the server couldn't be reached. Either way: logged out.
    currentUser.value = null;
  }
}

export async function logout() {
  await apiRequest('/api/auth/logout', { method: 'POST' });
  currentUser.value = null;
}
