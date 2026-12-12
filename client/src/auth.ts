import { ref } from 'vue';

export interface User {
  id: number;
  username: string;
  accountType: 'donor' | 'recipient';
}

// The logged-in user, or null if nobody is logged in.
// Any component can import this, and it updates everywhere at once.
export const currentUser = ref<User | null>(null);

// Ask the server who is logged in, using the login cookie.
export async function loadCurrentUser() {
  try {
    const response = await fetch('/api/auth/me');
    currentUser.value = response.ok ? await response.json() : null;
  } catch {
    // The server couldn't be reached. Treat the visitor as logged out.
    currentUser.value = null;
  }
}

export async function logout() {
  await fetch('/api/auth/logout', { method: 'POST' });
  currentUser.value = null;
}
