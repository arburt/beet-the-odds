<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { currentUser } from '../auth';
import { CATEGORY_LABELS, CONDITION_LABELS, formatDate, type Listing } from '../listings';

const route = useRoute();
const router = useRouter();

const listing = ref<Listing | null>(null);
const isLoading = ref(true);
const errorMessage = ref('');

// Only the person who posted it sees the Edit and Delete buttons.
// (The server checks ownership again. This only decides what to show.)
const isOwner = computed(() => currentUser.value?.id === listing.value?.userId);

async function loadListing() {
  try {
    // route.params.id is the ":id" part of the URL /listings/:id
    const response = await fetch(`/api/listings/${route.params.id}`);
    if (response.status === 404) {
      errorMessage.value = 'This listing does not exist, or it was deleted.';
      return;
    }
    if (!response.ok) {
      throw new Error('Could not load listing');
    }
    listing.value = await response.json();
  } catch {
    errorMessage.value = 'Could not load this listing.';
  } finally {
    isLoading.value = false;
  }
}

async function deleteListing() {
  // confirm() shows the browser's built-in OK/Cancel box.
  if (!listing.value || !confirm(`Delete "${listing.value.title}"? This can't be undone.`)) {
    return;
  }

  const response = await fetch(`/api/listings/${listing.value.id}`, { method: 'DELETE' });
  if (!response.ok) {
    errorMessage.value = 'Could not delete this listing.';
    return;
  }
  router.push('/my-listings');
}

onMounted(loadListing);
</script>

<template>
  <p v-if="isLoading">Loading...</p>
  <p v-else-if="errorMessage" class="form-error">{{ errorMessage }}</p>

  <article v-else-if="listing" class="card listing">
    <p class="category">{{ CATEGORY_LABELS[listing.category] }}</p>
    <h1>{{ listing.title }}</h1>
    <p v-if="listing.donorName" class="donor">Posted by {{ listing.donorName }}</p>

    <dl class="details">
      <dt>Weight</dt>
      <dd>{{ listing.pounds }} lbs</dd>

      <dt>Condition</dt>
      <dd>{{ CONDITION_LABELS[listing.condition] }}</dd>

      <dt>Pickup window</dt>
      <dd>{{ formatDate(listing.pickupFrom) }} – {{ formatDate(listing.pickupUntil) }}</dd>

      <template v-if="listing.bestBefore">
        <dt>Best before</dt>
        <dd>{{ formatDate(listing.bestBefore) }}</dd>
      </template>

      <dt>Needs cold transport</dt>
      <dd>{{ listing.needsCold ? 'Yes, bring a cooler or refrigerated vehicle' : 'No' }}</dd>

      <dt>Pickup address</dt>
      <dd>{{ listing.address }}<br />{{ listing.city }}, {{ listing.state }} {{ listing.zip }}</dd>
    </dl>

    <p v-if="listing.description" class="description">{{ listing.description }}</p>

    <div v-if="isOwner" class="owner-actions">
      <RouterLink :to="`/listings/${listing.id}/edit`" class="button">Edit</RouterLink>
      <button type="button" class="button button-secondary" @click="deleteListing">Delete</button>
    </div>
  </article>

  <p><RouterLink to="/listings">← Back to all listings</RouterLink></p>
</template>

<style scoped>
.listing {
  max-width: 650px;
  margin-bottom: 1rem;
}

.listing h1 {
  margin: 0;
}

.category {
  margin: 0;
  color: var(--color-accent);
  font-weight: bold;
}

.donor {
  margin-top: 0.25rem;
  color: var(--color-muted);
}

/* A two-column "label: value" list. */
.details {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 0.5rem 1.25rem;
}

.details dt {
  font-weight: bold;
}

.details dd {
  margin: 0;
}

/* Keeps the line breaks people type in the description. */
.description {
  white-space: pre-line;
}

.owner-actions {
  display: flex;
  gap: 0.75rem;
}
</style>
