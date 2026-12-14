<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { apiRequest } from '../api';
import type { Listing } from '../listings';
import ListingRows from '../components/ListingRows.vue';

const listings = ref<Listing[]>([]);
const isLoading = ref(true);
const errorMessage = ref('');

async function loadMyClaims() {
  try {
    listings.value = await apiRequest<Listing[]>('/api/listings/claimed');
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
  <ListingRows v-else :listings="listings" show-place />
</template>
