<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { STATUS_LABELS, formatDate, type Listing } from '../listings';

const listings = ref<Listing[]>([]);
const isLoading = ref(true);
const errorMessage = ref('');

async function loadMyClaims() {
  try {
    const response = await fetch('/api/listings/claimed');
    if (!response.ok) {
      throw new Error('Could not load claims');
    }
    listings.value = await response.json();
  } catch {
    errorMessage.value = 'Could not load your claims.';
  } finally {
    isLoading.value = false;
  }
}

onMounted(loadMyClaims);
</script>

<template>
  <h1>My claims</h1>

  <p v-if="isLoading">Loading...</p>
  <p v-else-if="errorMessage" class="form-error">{{ errorMessage }}</p>
  <p v-else-if="listings.length === 0">
    You haven't claimed any food yet. <RouterLink to="/listings">Browse listings</RouterLink>
  </p>

  <ul v-else class="my-claims">
    <li v-for="listing in listings" :key="listing.id" class="card">
      <!-- The listing page shows the donor's contact details and the pickup address. -->
      <RouterLink :to="`/listings/${listing.id}`">{{ listing.title }}</RouterLink>
      <span>{{ listing.pounds }} lbs</span>
      <span>{{ listing.city }}, {{ listing.state }}</span>
      <span>Pick up by {{ formatDate(listing.pickupUntil) }}</span>
      <span class="status">{{ STATUS_LABELS[listing.status] }}</span>
    </li>
  </ul>
</template>

<style scoped>
.my-claims {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0;
  list-style: none;
}

.my-claims li {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.5rem;
  align-items: center;
}

.my-claims a {
  flex: 1 1 200px;
  font-weight: bold;
}

.status {
  color: var(--color-accent);
  font-weight: bold;
}
</style>
