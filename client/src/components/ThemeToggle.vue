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
  <!-- The button has no visible words, so aria-label gives screen readers its name
       and title shows the same words as a tooltip on hover. -->
  <button
    class="theme-toggle"
    type="button"
    :aria-label="theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'"
    :title="theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'"
    @click="toggleTheme"
  >
    <!-- In dark mode, show a sun: click it to bring the light back. -->
    <svg
      v-if="theme === 'dark'"
      class="sun"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>

    <!-- In light mode, show a moon: click it to make it night. -->
    <svg v-else class="moon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  </button>
</template>

<style scoped>
.theme-toggle {
  display: grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  padding: 0;
  border: 1px solid var(--color-border);
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
}

.theme-toggle:hover {
  background: var(--color-surface);
}

svg {
  width: 1.25rem;
  height: 1.25rem;
  /* currentColor means "use this element's text color", so each icon
     takes its color from the theme variables below. */
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* Sun in the soft rose of dark mode. */
.sun {
  color: var(--color-primary);
}

/* Moon filled in the beet/rose of light mode. */
.moon {
  color: var(--color-primary);
  fill: currentColor;
}
</style>
