<script setup lang="ts">
import ThemeToggle from './components/ThemeToggle.vue';
</script>

<template>
  <header class="site-header">
    <div class="container header-inner">
      <RouterLink to="/" class="logo">Beet the Odds</RouterLink>

      <nav class="nav">
        <RouterLink to="/">Home</RouterLink>
        <RouterLink to="/listings">Listings</RouterLink>
      </nav>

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
