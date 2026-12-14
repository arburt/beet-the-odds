<script setup lang="ts">
import { STATUS_LABELS, formatDate, type Listing } from '../listings';

// One row per listing, with its status. Used by "My listings" and "My claims".
// showPlace adds the town, which matters for claims (you're driving there) but not for
// your own listings (you know where your farm is).
withDefaults(defineProps<{ listings: Listing[]; showPlace?: boolean }>(), {
  showPlace: false,
});
</script>

<template>
  <ul class="listing-rows">
    <li v-for="listing in listings" :key="listing.id" class="card">
      <!-- The listing page has the full details, including contact details once claimed. -->
      <RouterLink :to="`/listings/${listing.id}`">{{ listing.title }}</RouterLink>
      <span>{{ listing.pounds }} lbs</span>
      <span v-if="showPlace">{{ listing.city }}, {{ listing.state }}</span>
      <span>Pick up by {{ formatDate(listing.pickupUntil) }}</span>
      <span class="status">{{ STATUS_LABELS[listing.status] }}</span>
    </li>
  </ul>
</template>

<style scoped>
.listing-rows {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0;
  list-style: none;
}

.listing-rows li {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.5rem;
  align-items: center;
}

.listing-rows a {
  flex: 1 1 200px;
  font-weight: bold;
}

.status {
  color: var(--color-accent);
  font-weight: bold;
}
</style>
