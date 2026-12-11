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
const searchText = ref('')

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
  <main>
    <h1>Beet the Odds</h1>

    <p v-if="isLoading">Loading...</p>
    <p v-else-if="errorMessage">{{ errorMessage }}</p>

    <template v-else>
      <p>{{ totalPounds }} pounds of food available</p>
      <input v-model="searchText" placeholder="Search listings" />

      <ul>
        <li v-for="listing in filteredListings" :key="listing.id">
          <strong>{{ listing.title }}</strong>
          ({{ listing.category }}) - {{ listing.pounds }} lbs, ZIP {{ listing.zip }}
        </li>
      </ul>
    </template>
  </main>
</template>

<style scoped>
main {
  max-width: 600px;
  margin: 0 auto;
  padding: 1rem;
  font-family: sans-serif;
}
</style>
