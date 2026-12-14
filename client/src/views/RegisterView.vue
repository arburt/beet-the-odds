<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { currentUser } from '../auth';

const router = useRouter();
const route = useRoute();

const username = ref('');
const password = ref('');
const accountType = ref<'donor' | 'recipient'>('donor');

const errorMessage = ref('');
// Errors for individual fields, sent by the server, e.g. { password: ['Too short'] }.
const fieldErrors = ref<Partial<Record<'username' | 'password' | 'accountType', string[]>>>({});
const isSubmitting = ref(false);

// Google needs to know the account type too, in case this is a new account.
const googleUrl = computed(() => `/api/auth/google?accountType=${accountType.value}`);

// The server sends people here if they try Google sign-in without an account.
if (route.query.error === 'google-new-account') {
  errorMessage.value = 'No account is linked to that Google account yet. Choose an account type, then continue with Google.';
}

async function handleSubmit() {
  errorMessage.value = '';
  fieldErrors.value = {};
  isSubmitting.value = true;

  try {
    const response = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: username.value,
        password: password.value,
        accountType: accountType.value,
      }),
    });
    const data = await response.json();

    if (!response.ok) {
      errorMessage.value = data.error;
      fieldErrors.value = data.fields ?? {};
      return;
    }

    // The server has logged us in, so remember who we are and move on.
    currentUser.value = data;
    router.push('/profile?welcome=1');
  } catch {
    errorMessage.value = 'Could not reach the server. Please try again.';
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <h1>Create an account</h1>

  <!-- .prevent stops the browser from reloading the page on submit. -->
  <form class="card form" @submit.prevent="handleSubmit">
    <label>
      Username
      <input name="username" v-model="username" autocomplete="username" required />
    </label>
    <p v-if="fieldErrors.username" class="field-error">{{ fieldErrors.username[0] }}</p>

    <label>
      Password
      <input name="password" v-model="password" type="password" autocomplete="new-password" minlength="8" required />
    </label>
    <p v-if="fieldErrors.password" class="field-error">{{ fieldErrors.password[0] }}</p>

    <fieldset>
      <legend>I am a...</legend>
      <label class="choice">
        <input name="accountType" v-model="accountType" type="radio" value="donor" />
        Farmer or distributor (I have food to give)
      </label>
      <label class="choice">
        <input name="accountType" v-model="accountType" type="radio" value="recipient" />
        Food bank or nonprofit (I collect food)
      </label>
    </fieldset>

    <p v-if="errorMessage" class="form-error">{{ errorMessage }}</p>

    <button class="button" type="submit" :disabled="isSubmitting">
      {{ isSubmitting ? 'Creating account...' : 'Create account' }}
    </button>

    <p class="divider">or</p>
    <!-- A normal link, not fetch: the whole page needs to go to Google. -->
    <a :href="googleUrl" class="button button-secondary">Continue with Google</a>

    <p>Already have an account? <RouterLink to="/login">Log in</RouterLink></p>
  </form>
</template>
