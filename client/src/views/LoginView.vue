<script setup lang="ts">
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { currentUser, type User } from '../auth';
import { apiRequest } from '../api';
import { useSubmit } from '../useSubmit';

const router = useRouter();
const route = useRoute();

const username = ref('');
const password = ref('');
// "isWorking: isSubmitting" takes isWorking out under a name that suits this page.
const { isWorking: isSubmitting, errorMessage, submit } = useSubmit();

// The server sends people here if Google sign-in fails or is cancelled.
if (route.query.error === 'google') {
  errorMessage.value = 'Google sign-in did not work. Please try again.';
}

async function handleSubmit() {
  await submit(async () => {
    const user = await apiRequest<User>('/api/auth/login', {
      method: 'POST',
      body: { username: username.value, password: password.value },
    });

    // The server has logged us in, so remember who we are and move on.
    currentUser.value = user;
    router.push('/listings');
  });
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
