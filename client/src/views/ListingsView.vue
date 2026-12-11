<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';

interface Listing {
  id: number;
  title: string;
  category: string;
  pounds: number;
  zip: string;
}

const listings = ref<Listing[]>([]);
const isLoading = ref(true);
const errorMessage = ref('');
const searchText = ref('');

const totalPounds = computed(() => {
  let total = 0;
  for (const listing of listings.value) {
    total += listing.pounds;
  }
  return total;
});

const filteredListings = computed(() => {
  return listings.value.filter((listing) =>
    listing.title.toLowerCase().includes(searchText.value.toLowerCase())
  );
});

async function loadListings() {
  try {
    const response = await fetch('/api/listings');
    if (!response.ok) {
      throw new Error('The server returned an error.');
    }
    listings.value = await response.json();
  } catch {
    errorMessage.value = 'Could not load listings.';
  } finally {
    isLoading.value = false;
  }
}

// Run loadListings once the page is ready.
onMounted(loadListings);
</script>

<template>
  <h1>Available food</h1>

  <p v-if="isLoading">Loading...</p>
  <p v-else-if="errorMessage">{{ errorMessage }}</p>

  <template v-else>
    <p class="summary">{{ totalPounds }} pounds of food available</p>
    <input v-model="searchText" placeholder="Search listings" />

    <ul class="listing-grid">
      <li v-for="listing in filteredListings" :key="listing.id" class="card">
        <h2>{{ listing.title }}</h2>
        <p class="category">{{ listing.category }}</p>
        <p>{{ listing.pounds }} lbs · ZIP {{ listing.zip }}</p>
      </li>
    </ul>
  </template>
</template>

<style scoped>
.summary {
  color: var(--color-muted);
}

.listing-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 1rem;
  margin-top: 1rem;
  padding: 0;
  list-style: none;
}

.listing-grid h2 {
  margin: 0 0 0.25rem;
  font-size: 1.2rem;
}

.category {
  margin: 0;
  color: var(--color-accent);
  font-weight: bold;
  text-transform: capitalize;
}
</style>
