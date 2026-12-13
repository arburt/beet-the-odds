<script setup lang="ts">
import { useRouter } from 'vue-router';
import ThemeToggle from './components/ThemeToggle.vue';
import { currentUser, logout } from './auth';

const router = useRouter();

async function handleLogout() {
  await logout();
  router.push('/');
}
</script>

<template>
  <header class="site-header">
    <div class="container header-inner">
      <RouterLink to="/" class="logo">Beet the Odds</RouterLink>

      <nav class="nav">
        <RouterLink to="/">Home</RouterLink>
        <RouterLink to="/listings">Listings</RouterLink>
        <!-- Only donors post food, so only they see these links. -->
        <template v-if="currentUser?.accountType === 'donor'">
          <RouterLink to="/my-listings">My listings</RouterLink>
          <RouterLink to="/listings/new">Post food</RouterLink>
        </template>
        <!-- Only recipients claim food. -->
        <RouterLink v-if="currentUser?.accountType === 'recipient'" to="/my-claims">My claims</RouterLink>
      </nav>

      <div v-if="currentUser" class="account">
        <span>Hello, <RouterLink to="/profile">{{ currentUser.username }}</RouterLink></span>
        <button class="link-button" type="button" @click="handleLogout">Log out</button>
      </div>
      <div v-else class="account">
        <RouterLink to="/login">Log in</RouterLink>
        <RouterLink to="/register" class="button">Sign up</RouterLink>
      </div>

      <ThemeToggle />
    </div>
  </header>

  <!-- The current page appears here. -->
  <main class="container page">
    <RouterView />
  </main>

  <footer class="site-footer">
    <div class="container">Rescuing good food from going to waste.</div>
  </footer>
</template>

<style scoped>
.site-header {
  border-bottom: 1px solid var(--color-border);
  background: var(--color-surface);
}

.header-inner {
  display: flex;
  align-items: center;
  gap: 1.5rem;
  padding-top: 0.75rem;
  padding-bottom: 0.75rem;
}

.logo {
  font-family: var(--font-heading);
  font-size: 1.4rem;
  font-weight: bold;
  text-decoration: none;
}

.nav {
  display: flex;
  gap: 1rem;
  /* Pushes the theme button to the far right. */
  margin-right: auto;
}

.nav a {
  color: var(--color-text);
  text-decoration: none;
}

/* RouterLink adds this class to the link for the current page. */
.nav a.router-link-exact-active {
  color: var(--color-primary);
  font-weight: bold;
}

.account {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.link-button {
  padding: 0;
  border: none;
  background: none;
  color: var(--color-primary);
  text-decoration: underline;
  cursor: pointer;
}

.page {
  min-height: 70vh;
  padding-top: 1.5rem;
  padding-bottom: 2rem;
}

.site-footer {
  padding: 1.5rem 0;
  border-top: 1px solid var(--color-border);
  color: var(--color-muted);
  font-size: 0.9rem;
}
</style>
