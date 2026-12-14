<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { currentUser } from '../auth';
import { ApiError, apiRequest, errorText } from '../api';
import {
  CATEGORY_LABELS,
  CONDITION_LABELS,
  STATUS_LABELS,
  formatDate,
  formatTimestamp,
  photoUrl,
  type Listing,
} from '../listings';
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

// Claims
const isRecipient = computed(() => currentUser.value?.accountType === 'recipient');
// The recipient who claimed this listing. (claimedBy is null when nobody has.)
const isClaimer = computed(() => currentUser.value != null && currentUser.value.id === listing.value?.claimedBy);
const claimError = ref('');
const isWorking = ref(false);

// True if the other person has filled in at least one contact field.
const hasContactDetails = computed(() => {
  const contact = listing.value?.contact;
  return Boolean(contact && (contact.name || contact.contactName || contact.email || contact.phone));
});

// The claim buttons all work the same way: ask first (optionally), send the request,
// then reload the listing so the page shows its new status and contact details.
async function sendClaimRequest(method: 'POST' | 'DELETE', action: 'claim' | 'pickup', question?: string) {
  if (!listing.value || (question && !confirm(question))) {
    return;
  }
  claimError.value = '';
  isWorking.value = true;

  try {
    await apiRequest(`/api/listings/${listing.value.id}/${action}`, { method });
    await loadListing();
  } catch (error) {
    // e.g. "Someone has already claimed this listing"
    claimError.value = errorText(error);
  } finally {
    isWorking.value = false;
  }
}

function claimFood() {
  sendClaimRequest('POST', 'claim');
}

function cancelClaim() {
  const question = isOwner.value
    ? 'Release this claim? The listing will be available to others again.'
    : 'Cancel your claim? Someone else will be able to claim this food.';
  sendClaimRequest('DELETE', 'claim', question);
}

function markPickedUp() {
  sendClaimRequest('POST', 'pickup', 'Mark this food as picked up?');
}

onMounted(loadListing);
</script>

<template>
  <!-- One centered column holds the whole page. -->
  <div class="page-column">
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

      <section class="claim">
        <p class="status">{{ STATUS_LABELS[listing.status] }}</p>

        <!-- Available: recipients can claim it, and visitors are told how. -->
        <template v-if="listing.status === 'available'">
          <button v-if="isRecipient" type="button" class="button" :disabled="isWorking" @click="claimFood">
            Claim this food
          </button>
          <p v-else-if="!currentUser" class="hint">
            <RouterLink to="/login">Log in</RouterLink> as a food bank or nonprofit to claim this food.
          </p>
        </template>

        <!-- Claimed or picked up: only the two people involved see the details. -->
        <template v-else-if="isClaimer || isOwner">
          <p v-if="listing.status === 'picked_up' && listing.pickedUpAt">
            Picked up on {{ formatTimestamp(listing.pickedUpAt) }}.
          </p>
          <p v-else-if="isClaimer && listing.claimedAt">
            You claimed this on {{ formatTimestamp(listing.claimedAt) }}. Contact the donor to arrange pickup.
          </p>
          <p v-else-if="listing.claimedAt">
            Claimed on {{ formatTimestamp(listing.claimedAt) }}. Here's who is picking it up.
          </p>

          <h2>{{ isOwner ? 'Recipient' : 'Donor contact' }}</h2>
          <dl v-if="listing.contact && hasContactDetails" class="details">
            <template v-if="listing.contact.name">
              <dt>{{ isOwner ? 'Organization' : 'Farm or business' }}</dt>
              <dd>{{ listing.contact.name }}</dd>
            </template>
            <template v-if="listing.contact.contactName">
              <dt>Contact</dt>
              <dd>{{ listing.contact.contactName }}</dd>
            </template>
            <template v-if="listing.contact.email">
              <dt>Email</dt>
              <!-- mailto: and tel: links open the email app or phone dialer. -->
              <dd><a :href="`mailto:${listing.contact.email}`">{{ listing.contact.email }}</a></dd>
            </template>
            <template v-if="listing.contact.phone">
              <dt>Phone</dt>
              <dd><a :href="`tel:${listing.contact.phone}`">{{ listing.contact.phone }}</a></dd>
            </template>
          </dl>
          <p v-else class="hint">They haven't added contact details to their profile yet.</p>

          <div v-if="listing.status === 'claimed'" class="claim-actions">
            <button v-if="isOwner" type="button" class="button" :disabled="isWorking" @click="markPickedUp">
              Mark as picked up
            </button>
            <button type="button" class="button button-secondary" :disabled="isWorking" @click="cancelClaim">
              {{ isOwner ? 'Release claim' : 'Cancel my claim' }}
            </button>
          </div>
        </template>

        <p v-if="claimError" class="form-error">{{ claimError }}</p>
      </section>

      <div v-if="isOwner" class="owner-actions">
        <RouterLink :to="`/listings/${listing.id}/edit`" class="button">Edit</RouterLink>
        <button type="button" class="button button-secondary" @click="deleteListing">Delete</button>
      </div>
    </article>

    <p><RouterLink to="/listings">← Back to all listings</RouterLink></p>

    <PhotoLightbox v-if="listing?.photos?.length" ref="lightbox" :photos="listing.photos" :title="listing.title" />
  </div>
</template>

<style scoped>
.page-column {
  max-width: 880px;
  margin: 0 auto;
}

.listing {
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

.hint {
  color: var(--color-muted);
  font-size: 0.9rem;
}

/* class="small-map" lands on the map component's outer <div>. ".listing" in front makes this
   rule more specific than the map's own height, so this one wins. */
.listing .small-map {
  height: 440px;
  margin-top: 1rem;
}

.owner-actions,
.claim-actions {
  display: flex;
  gap: 0.75rem;
}

/* A line above the claim section separates it from the listing details. */
.claim {
  margin: 1.5rem 0;
  padding-top: 1rem;
  border-top: 1px solid var(--color-border);
}

.claim h2 {
  font-size: 1.1rem;
}

.status {
  margin-top: 0;
  color: var(--color-accent);
  font-weight: bold;
}
</style>
