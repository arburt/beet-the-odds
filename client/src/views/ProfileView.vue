<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { currentUser } from '../auth';

// The fields on the profile form. The names match what the server sends and expects.
interface ProfileForm {
  entityName: string;
  contactName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  bio: string;
  website: string;
}
type FieldErrors = Partial<Record<keyof ProfileForm, string[]>>;

const route = useRoute();
const isNewAccount = route.query.welcome === '1';

// One ref holding the whole form, instead of ten separate refs.
const form = ref<ProfileForm>({
  entityName: '',
  contactName: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  state: '',
  zip: '',
  bio: '',
  website: '',
});
const accountType = ref('');
const hasPassword = ref(false);

const isLoading = ref(true);
const isSaving = ref(false);
const errorMessage = ref('');
const successMessage = ref('');
const fieldErrors = ref<FieldErrors>({});

async function loadProfile() {
  try {
    const response = await fetch('/api/profile');
    if (!response.ok) {
      throw new Error('Could not load profile');
    }
    const data = await response.json();

    // The database sends null for empty fields, but inputs need strings.
    for (const key of Object.keys(form.value) as (keyof ProfileForm)[]) {
      form.value[key] = data[key] ?? '';
    }
    accountType.value = data.accountType;
    hasPassword.value = data.hasPassword;
  } catch {
    errorMessage.value = 'Could not load your profile.';
  } finally {
    isLoading.value = false;
  }
}

async function saveProfile() {
  errorMessage.value = '';
  successMessage.value = '';
  fieldErrors.value = {};
  isSaving.value = true;

  try {
    const response = await fetch('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form.value),
    });
    const data = await response.json();

    if (!response.ok) {
      errorMessage.value = data.error;
      fieldErrors.value = data.fields ?? {};
      return;
    }
    successMessage.value = 'Profile saved.';
  } catch {
    errorMessage.value = 'Could not reach the server. Please try again.';
  } finally {
    isSaving.value = false;
  }
}

// Username form. Starts with the current name filled in.
const newUsername = ref(currentUser.value?.username ?? '');
const usernameError = ref('');
const usernameMessage = ref('');

async function changeUsername() {
  usernameError.value = '';
  usernameMessage.value = '';

  try {
    const response = await fetch('/api/profile/username', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: newUsername.value }),
    });
    const data = await response.json();

    if (!response.ok) {
      usernameError.value = data.fields?.username?.[0] ?? data.error;
      return;
    }

    // Saved. Update the header and the box with the name the server stored (it may be lowercased).
    if (currentUser.value) {
      currentUser.value.username = data.username;
    }
    newUsername.value = data.username;
    usernameMessage.value = 'Username changed.';
  } catch {
    usernameError.value = 'Could not reach the server. Please try again.';
  }
}

// Password form
const currentPassword = ref('');
const newPassword = ref('');
const passwordError = ref('');
const passwordMessage = ref('');

async function changePassword() {
  passwordError.value = '';
  passwordMessage.value = '';

  try {
    const response = await fetch('/api/profile/password', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        currentPassword: currentPassword.value,
        newPassword: newPassword.value,
      }),
    });

    if (!response.ok) {
      const data = await response.json();
      passwordError.value = data.fields?.newPassword?.[0] ?? data.error;
      return;
    }

    passwordMessage.value = hasPassword.value ? 'Password changed.' : 'Password set.';
    hasPassword.value = true;
    currentPassword.value = '';
    newPassword.value = '';
  } catch {
    passwordError.value = 'Could not reach the server. Please try again.';
  }
}

onMounted(loadProfile);
</script>

<template>
  <h1>Your profile</h1>

  <p v-if="isNewAccount" class="welcome">
    Welcome! Fill in your details so others know who you are and how to reach you.
  </p>

  <p v-if="isLoading">Loading...</p>

  <template v-else>
    <!-- Two columns on wide screens: your details on the left, account settings
         on the right. On narrow screens the right column drops below (see the CSS). -->
    <div class="profile-layout">
      <form class="card form profile-form" @submit.prevent="saveProfile">
        <h2>{{ accountType === 'donor' ? 'Farm or business details' : 'Organization details' }}</h2>
        <p class="hint">Every field is optional. Fill in what you'd like others to see.</p>

        <label>
          {{ accountType === 'donor' ? 'Farm or business name' : 'Organization name' }}
          <input name="entityName" v-model="form.entityName" maxlength="100" />
        </label>
        <p v-if="fieldErrors.entityName" class="field-error">{{ fieldErrors.entityName[0] }}</p>

        <label>
          Contact name
          <input name="contactName" v-model="form.contactName" autocomplete="name" maxlength="100" />
        </label>
        <p v-if="fieldErrors.contactName" class="field-error">{{ fieldErrors.contactName[0] }}</p>

        <div class="form-row">
          <label>
            Email
            <input name="email" v-model="form.email" type="email" autocomplete="email" />
          </label>
          <label>
            Phone
            <input name="phone" v-model="form.phone" type="tel" autocomplete="tel" />
          </label>
        </div>
        <p v-if="fieldErrors.email" class="field-error">{{ fieldErrors.email[0] }}</p>
        <p v-if="fieldErrors.phone" class="field-error">{{ fieldErrors.phone[0] }}</p>

        <label>
          Street address
          <input name="address" v-model="form.address" autocomplete="street-address" maxlength="200" />
        </label>
        <p v-if="fieldErrors.address" class="field-error">{{ fieldErrors.address[0] }}</p>

        <div class="form-row">
          <label>
            City
            <input name="city" v-model="form.city" autocomplete="address-level2" maxlength="100" />
          </label>
          <label class="short">
            State
            <input name="state" v-model="form.state" autocomplete="address-level1" maxlength="2" placeholder="MN" />
          </label>
          <label class="short">
            ZIP
            <input name="zip" v-model="form.zip" autocomplete="postal-code" inputmode="numeric" maxlength="5" />
          </label>
        </div>
        <p v-if="fieldErrors.city" class="field-error">{{ fieldErrors.city[0] }}</p>
        <p v-if="fieldErrors.state" class="field-error">{{ fieldErrors.state[0] }}</p>
        <p v-if="fieldErrors.zip" class="field-error">{{ fieldErrors.zip[0] }}</p>

        <label>
          Website
          <input name="website" v-model="form.website" type="url" placeholder="https://" />
        </label>
        <p v-if="fieldErrors.website" class="field-error">{{ fieldErrors.website[0] }}</p>

        <label>
          About
          <textarea name="bio" v-model="form.bio" rows="4" maxlength="1000"></textarea>
        </label>
        <p v-if="fieldErrors.bio" class="field-error">{{ fieldErrors.bio[0] }}</p>

        <p v-if="errorMessage" class="form-error">{{ errorMessage }}</p>
        <p v-if="successMessage" class="form-success">{{ successMessage }}</p>

        <button class="button" type="submit" :disabled="isSaving">
          {{ isSaving ? 'Saving...' : 'Save profile' }}
        </button>
      </form>

      <div class="account-forms">
        <form class="card form username-form" @submit.prevent="changeUsername">
          <h2>Username</h2>
          <label>
            Username
            <input name="newUsername" v-model="newUsername" autocomplete="username" required minlength="3" maxlength="30" />
          </label>
          <p class="hint">Letters, numbers, and underscores. You'll log in with this name.</p>

          <p v-if="usernameError" class="form-error">{{ usernameError }}</p>
          <p v-if="usernameMessage" class="form-success">{{ usernameMessage }}</p>

          <button class="button" type="submit">Change username</button>
        </form>

        <form class="card form" @submit.prevent="changePassword">
          <h2>{{ hasPassword ? 'Change password' : 'Set a password' }}</h2>
          <p v-if="!hasPassword" class="hint">
            You sign in with Google. Setting a password lets you log in with your username too.
          </p>

          <label v-if="hasPassword">
            Current password
            <input name="currentPassword" v-model="currentPassword" type="password" autocomplete="current-password" required />
          </label>

          <label>
            New password
            <input name="newPassword" v-model="newPassword" type="password" autocomplete="new-password" minlength="8" required />
          </label>

          <p v-if="passwordError" class="form-error">{{ passwordError }}</p>
          <p v-if="passwordMessage" class="form-success">{{ passwordMessage }}</p>

          <button class="button" type="submit">{{ hasPassword ? 'Change password' : 'Set password' }}</button>
        </form>
      </div>
    </div>
  </template>
</template>

<style scoped>
.welcome {
  padding: 0.75rem 1rem;
  border-left: 4px solid var(--color-accent);
  background: var(--color-surface);
}

/* minmax(0, ...) lets a column shrink below its content's natural width,
   so long text wraps instead of pushing the layout wider. The details form
   gets 3 parts of the width and the account forms 2. */
.profile-layout {
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  gap: 1.5rem;
  align-items: start; /* each column only as tall as its own content */
}

/* The shared .form style caps forms at 420px. Here the grid decides the widths. */
.profile-layout .form {
  max-width: none;
}

.account-forms {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

/* On narrow screens, one column: the account forms move below the details. */
@media (max-width: 760px) {
  .profile-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

.form h2 {
  margin: 0;
  font-size: 1.3rem;
}

.hint {
  margin: 0;
  color: var(--color-muted);
}
</style>
