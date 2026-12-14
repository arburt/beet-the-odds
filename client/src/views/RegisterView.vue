<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { currentUser, type AccountType, type User } from '../auth';
import { apiRequest, errorText, fieldErrorsFrom } from '../api';
import type { FieldErrors } from '../forms';
import FieldError from '../components/FieldError.vue';

const router = useRouter();
const route = useRoute();

const username = ref('');
const password = ref('');
const accountType = ref<AccountType>('donor');

const errorMessage = ref('');
// Errors for individual fields, sent by the server, e.g. { password: ['Too short'] }.
const fieldErrors = ref<FieldErrors<'username' | 'password' | 'accountType'>>({});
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
    const user = await apiRequest<User>('/api/auth/register', {
      method: 'POST',
      body: { username: username.value, password: password.value, accountType: accountType.value },
    });

    // The server has logged us in, so remember who we are and move on.
    currentUser.value = user;
    router.push('/profile?welcome=1');
  } catch (error) {
    errorMessage.value = errorText(error);
    fieldErrors.value = fieldErrorsFrom(error);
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
    <FieldError :messages="fieldErrors.username" />

    <label>
      Password
      <input name="password" v-model="password" type="password" autocomplete="new-password" minlength="8" required />
    </label>
    <FieldError :messages="fieldErrors.password" />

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
