<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { formatDate, type Listing } from '../listings';

const listings = ref<Listing[]>([]);
const isLoading = ref(true);
const errorMessage = ref('');

const STATUS_LABELS: Record<Listing['status'], string> = {
  available: 'Available',
  claimed: 'Claimed',
  picked_up: 'Picked up',
};

async function loadMyListings() {
  try {
    const response = await fetch('/api/listings/mine');
    if (!response.ok) {
      throw new Error('Could not load listings');
    }
    listings.value = await response.json();
  } catch {
    errorMessage.value = 'Could not load your listings.';
  } finally {
    isLoading.value = false;
  }
}

onMounted(loadMyListings);
</script>

<template>
  <div class="heading">
    <h1>My listings</h1>
    <RouterLink to="/listings/new" class="button">Post food</RouterLink>
  </div>

  <p v-if="isLoading">Loading...</p>
  <p v-else-if="errorMessage" class="form-error">{{ errorMessage }}</p>
  <p v-else-if="listings.length === 0">You haven't posted any food yet.</p>

  <ul v-else class="my-listings">
    <li v-for="listing in listings" :key="listing.id" class="card">
      <RouterLink :to="`/listings/${listing.id}`">{{ listing.title }}</RouterLink>
      <span>{{ listing.pounds }} lbs</span>
      <span>Pick up by {{ formatDate(listing.pickupUntil) }}</span>
      <span class="status">{{ STATUS_LABELS[listing.status] }}</span>
    </li>
  </ul>
</template>

<style scoped>
.heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.my-listings {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0;
  list-style: none;
}

.my-listings li {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.5rem;
  align-items: center;
}

.my-listings a {
  flex: 1 1 200px;
  font-weight: bold;
}

.status {
  color: var(--color-accent);
  font-weight: bold;
}
</style>
