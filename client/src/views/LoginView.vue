<script setup lang="ts">
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { currentUser } from '../auth';

const router = useRouter();
const route = useRoute();

const username = ref('');
const password = ref('');
const errorMessage = ref('');
const isSubmitting = ref(false);

// The server sends people here if Google sign-in fails or is cancelled.
if (route.query.error === 'google') {
  errorMessage.value = 'Google sign-in did not work. Please try again.';
}

async function handleSubmit() {
  errorMessage.value = '';
  isSubmitting.value = true;

  try {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: username.value,
        password: password.value,
      }),
    });
    const data = await response.json();

    if (!response.ok) {
      errorMessage.value = data.error;
      return;
    }

    // The server has logged us in, so remember who we are and move on.
    currentUser.value = data;
    router.push('/listings');
  } catch {
    errorMessage.value = 'Could not reach the server. Please try again.';
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <h1>Log in</h1>

  <form class="card form" @submit.prevent="handleSubmit">
    <label>
      Username
      <input name="username" v-model="username" autocomplete="username" required />
    </label>

    <label>
      Password
      <input name="password" v-model="password" type="password" autocomplete="current-password" required />
    </label>

    <p v-if="errorMessage" class="form-error">{{ errorMessage }}</p>

    <button class="button" type="submit" :disabled="isSubmitting">
      {{ isSubmitting ? 'Logging in...' : 'Log in' }}
    </button>

    <p class="divider">or</p>
    <a href="/api/auth/google" class="button button-secondary">Continue with Google</a>

    <p>New here? <RouterLink to="/register">Create an account</RouterLink></p>
  </form>
</template>
