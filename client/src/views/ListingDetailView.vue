<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { currentUser } from '../auth';
import { CATEGORY_LABELS, CONDITION_LABELS, formatDate, photoUrl, type Listing } from '../listings';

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

// Photos (owner only)
const MAX_PHOTOS = 5;
const isUploading = ref(false);
const photoError = ref('');

// Runs when the owner picks a file. The upload starts right away, with no extra button.
async function uploadPhoto(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file || !listing.value) {
    return;
  }

  photoError.value = '';
  isUploading.value = true;

  // Files can't be sent as JSON. FormData sends them the way an HTML form would,
  // and the browser sets the Content-Type header itself, so we don't.
  const formData = new FormData();
  formData.append('photo', file); // "photo" must match upload.single('photo') on the server

  try {
    const response = await fetch(`/api/listings/${listing.value.id}/photos`, {
      method: 'POST',
      body: formData,
    });
    const data = await response.json();

    if (!response.ok) {
      photoError.value = data.error;
      return;
    }
    listing.value.photos?.push(data);
  } catch {
    photoError.value = 'Could not upload the photo. Please try again.';
  } finally {
    isUploading.value = false;
    input.value = ''; // clear the picker, so choosing the same file again still works
  }
}

async function removePhoto(photoId: number) {
  if (!listing.value || !confirm('Remove this photo?')) {
    return;
  }
  photoError.value = '';

  const response = await fetch(`/api/listings/${listing.value.id}/photos/${photoId}`, { method: 'DELETE' });
  if (!response.ok) {
    photoError.value = 'Could not remove the photo.';
    return;
  }
  // Keep every photo except the removed one.
  listing.value.photos = listing.value.photos?.filter((photo) => photo.id !== photoId);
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

    <div v-if="listing.photos?.length" class="photos">
      <figure v-for="photo in listing.photos" :key="photo.id" class="photo">
        <!-- Clicking a photo opens the full-size image in a new tab. -->
        <a :href="photoUrl(photo.filename)" target="_blank">
          <img :src="photoUrl(photo.filename)" :alt="`Photo of ${listing.title}`" />
        </a>
        <button
          v-if="isOwner"
          type="button"
          class="remove-photo"
          aria-label="Remove photo"
          @click="removePhoto(photo.id)"
        >
          ✕
        </button>
      </figure>
    </div>

    <div v-if="isOwner && (listing.photos?.length ?? 0) < MAX_PHOTOS" class="add-photo">
      <label class="button button-secondary">
        {{ isUploading ? 'Uploading...' : 'Add a photo' }}
        <!-- The real file picker is invisible but still reachable with the Tab key.
             Clicking the label (or pressing Enter/Space on it) opens it. -->
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          class="file-input"
          :disabled="isUploading"
          @change="uploadPhoto"
        />
      </label>
      <span class="hint">JPEG, PNG or WebP, up to 5 MB. {{ MAX_PHOTOS }} photos at most.</span>
    </div>
    <p v-if="photoError" class="form-error">{{ photoError }}</p>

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

.photos {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 0.5rem;
  margin: 1rem 0;
}

/* position: relative lets the remove button sit in the photo's corner. */
.photo {
  position: relative;
  margin: 0;
}

.photo img {
  display: block;
  width: 100%;
  aspect-ratio: 1;
  border-radius: var(--radius);
  object-fit: cover;
}

.remove-photo {
  position: absolute;
  top: 0.3rem;
  right: 0.3rem;
  width: 1.8rem;
  height: 1.8rem;
  border: none;
  border-radius: 50%;
  background: var(--color-surface);
  color: var(--color-text);
  cursor: pointer;
}

.add-photo {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  margin: 1rem 0;
}

/* Invisible, but keyboard users can still Tab to it. ("display: none" would remove it entirely.) */
.file-input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}

/* Show a focus ring on the button when the hidden picker has keyboard focus. */
.add-photo label:focus-within {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

.hint {
  color: var(--color-muted);
  font-size: 0.9rem;
}

.owner-actions {
  display: flex;
  gap: 0.75rem;
}
</style>
