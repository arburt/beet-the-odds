<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { apiRequest } from '../api';
import type { Listing } from '../listings';
import ListingRows from '../components/ListingRows.vue';

const listings = ref<Listing[]>([]);
const isLoading = ref(true);
const errorMessage = ref('');

async function loadMyListings() {
  try {
    listings.value = await apiRequest<Listing[]>('/api/listings/mine');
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
  <ListingRows v-else :listings="listings" />
</template>

<style scoped>
.heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
</style>
