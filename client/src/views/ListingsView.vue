<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { CATEGORY_LABELS, formatDate, photoUrl, type Listing } from '../listings';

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

    <p v-if="listings.length === 0">No food has been posted yet.</p>

    <ul class="listing-grid">
      <li v-for="listing in filteredListings" :key="listing.id" class="card">
        <!-- alt="" because the title below already describes it for screen readers -->
        <img v-if="listing.coverPhoto" :src="photoUrl(listing.coverPhoto)" alt="" class="cover" loading="lazy" />
        <h2>
          <!-- :to with backticks builds the link from the listing's ID, like /listings/7 -->
          <RouterLink :to="`/listings/${listing.id}`">{{ listing.title }}</RouterLink>
        </h2>
        <p class="category">{{ CATEGORY_LABELS[listing.category] }}</p>
        <p>{{ listing.pounds }} lbs · {{ listing.city }}, {{ listing.state }}</p>
        <p class="pickup">
          Pick up {{ formatDate(listing.pickupFrom) }} – {{ formatDate(listing.pickupUntil) }}
        </p>
        <p v-if="listing.donorName" class="donor">From {{ listing.donorName }}</p>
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

/* Every card's photo is the same shape. object-fit: cover crops instead of stretching. */
.cover {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  margin-bottom: 0.5rem;
  border-radius: var(--radius);
  object-fit: cover;
}

.listing-grid h2 {
  margin: 0 0 0.25rem;
  font-size: 1.2rem;
}

.listing-grid p {
  margin: 0.25rem 0;
}

.category {
  color: var(--color-accent);
  font-weight: bold;
}

.pickup,
.donor {
  color: var(--color-muted);
  font-size: 0.9rem;
}
</style>
