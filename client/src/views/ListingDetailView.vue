<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { currentUser } from '../auth';
import { ApiError, apiRequest } from '../api';
import {
  CATEGORY_LABELS,
  CONDITION_LABELS,
  formatDate,
  photoUrl,
  type Listing,
} from '../listings';
import ClaimSection from '../components/ClaimSection.vue';
import ListingsMap from '../components/ListingsMap.vue';
import PhotoLightbox from '../components/PhotoLightbox.vue';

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
    listing.value = await apiRequest<Listing>(`/api/listings/${route.params.id}`);
  } catch (error) {
    // instanceof checks which kind of error this is. After it, TypeScript knows
    // error is an ApiError, so reading error.status is allowed.
    errorMessage.value =
      error instanceof ApiError && error.status === 404
        ? 'This listing does not exist, or it was deleted.'
        : 'Could not load this listing.';
  } finally {
    isLoading.value = false;
  }
}

async function deleteListing() {
  // confirm() shows the browser's built-in OK/Cancel box.
  if (!listing.value || !confirm(`Delete "${listing.value.title}"? This can't be undone.`)) {
    return;
  }

  try {
    await apiRequest(`/api/listings/${listing.value.id}`, { method: 'DELETE' });
    router.push('/my-listings');
  } catch {
    errorMessage.value = 'Could not delete this listing.';
  }
}

// The full-screen photo viewer. A template ref to a component gives access to
// what it exposes with defineExpose, here its open() function.
const lightbox = ref<InstanceType<typeof PhotoLightbox> | null>(null);

// The listing form sends people here with ?photoError=1 when the listing saved but
// some photos didn't upload. Photos are added and removed on the form now.
const hadPhotoError = route.query.photoError === '1';

onMounted(loadListing);
</script>

<template>
  <p v-if="isLoading">Loading...</p>
  <p v-else-if="errorMessage" class="form-error">{{ errorMessage }}</p>

  <article v-else-if="listing" class="card listing">
    <p class="category">{{ CATEGORY_LABELS[listing.category] }}</p>
    <h1>{{ listing.title }}</h1>
    <p v-if="listing.donorName" class="donor">Posted by {{ listing.donorName }}</p>

    <div v-if="listing.photos?.length" class="photos">
      <figure v-for="(photo, photoIndex) in listing.photos" :key="photo.id" class="photo">
        <!-- Clicking a photo opens it full size in the viewer, which can page through the rest.
             A <button>, because it does something on this page rather than going to a new one. -->
        <button type="button" class="open-photo" :aria-label="`View photo ${photoIndex + 1} larger`" @click="lightbox?.open(photoIndex)">
          <img :src="photoUrl(photo.filename)" :alt="`Photo of ${listing.title}`" />
        </button>
      </figure>
    </div>

    <p v-if="isOwner && hadPhotoError" class="form-error">
      The listing was saved, but some photo changes didn't go through.
      <RouterLink :to="`/listings/${listing.id}/edit`">Edit the listing</RouterLink> to try again.
    </p>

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

    <!-- Only if we know where its ZIP code is. -->
    <template v-if="listing.latitude !== null">
      <ListingsMap :listings="[listing]" :show-popups="false" :show-counts="false" class="small-map" />
      <p v-if="!listing.exactLocation" class="hint">We couldn't find this exact address, so the pin marks its ZIP code area.</p>
    </template>

    <p v-if="listing.description" class="description">{{ listing.description }}</p>

    <ClaimSection :listing="listing" @changed="loadListing" />

    <div v-if="isOwner" class="owner-actions">
      <RouterLink :to="`/listings/${listing.id}/edit`" class="button">Edit</RouterLink>
      <button type="button" class="button button-secondary" @click="deleteListing">Delete</button>
    </div>
  </article>

  <p><RouterLink to="/listings">← Back to all listings</RouterLink></p>

  <PhotoLightbox v-if="listing?.photos?.length" ref="lightbox" :photos="listing.photos" :title="listing.title" />
</template>

<style scoped>
.listing {
  margin-bottom: 1rem;
}

.listing h1 {
  margin: 0;
}

.category {
  margin: 0;
}

.donor {
  margin-top: 0.25rem;
  color: var(--color-muted);
}

/* Keeps the line breaks people type in the description. */
.description {
  white-space: pre-line;
}

.photos {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 0.5rem;
  margin: 1rem 0;
}

.photo {
  margin: 0;
}

/* The photo button shows only the photo: no button border or background. */
.open-photo {
  display: block;
  width: 100%;
  padding: 0;
  border: none;
  background: none;
  cursor: zoom-in;
}

.photo img {
  display: block;
  width: 100%;
  aspect-ratio: 1;
  border-radius: var(--radius);
  object-fit: cover;
}

/* class="small-map" lands on the map component's outer <div>. ".listing" in front makes this
   rule more specific than the map's own height, so this one wins. */
.listing .small-map {
  height: 440px;
  margin-top: 1rem;
}

.owner-actions {
  display: flex;
  gap: 0.75rem;
}
</style>
