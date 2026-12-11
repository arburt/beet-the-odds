<script setup lang="ts">
import { ref } from 'vue';

// A theme can only ever be one of these two strings.
type Theme = 'light' | 'dark';

// Use the saved choice if there is one; otherwise match the computer's setting.
function getStartingTheme(): Theme {
  const saved = localStorage.getItem('theme');
  if (saved === 'light' || saved === 'dark') {
    return saved;
  }

  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  return prefersDark ? 'dark' : 'light';
}

// Our CSS picks its colors based on this attribute on the <html> element.
function applyTheme(newTheme: Theme) {
  document.documentElement.dataset.theme = newTheme;
}

const theme = ref<Theme>(getStartingTheme());
applyTheme(theme.value);

// Runs when the button is clicked.
function toggleTheme() {
  theme.value = theme.value === 'dark' ? 'light' : 'dark';
  applyTheme(theme.value);
  localStorage.setItem('theme', theme.value);
}
</script>

<template>
  <button class="theme-toggle" type="button" @click="toggleTheme">
    {{ theme === 'dark' ? 'Light mode' : 'Dark mode' }}
  </button>
</template>

<style scoped>
.theme-toggle {
  padding: 0.4rem 0.8rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
  background: transparent;
  color: var(--color-text);
  cursor: pointer;
}
</style>
