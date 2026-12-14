<script setup lang="ts">
// The claim part of a listing's page: its status, the claim/cancel/pickup buttons,
// and the other person's contact details once the food is claimed.
import { computed, ref } from 'vue';
import { currentUser } from '../auth';
import { apiRequest, errorText } from '../api';
import { STATUS_LABELS, formatTimestamp, type Listing } from '../listings';

const props = defineProps<{ listing: Listing }>();

// "changed" tells the page to reload the listing after a claim button worked,
// so it shows the new status and contact details. The page owns the listing,
// so this component asks for the reload instead of changing it itself.
const emit = defineEmits<{ changed: [] }>();

const isOwner = computed(() => currentUser.value?.id === props.listing.userId);
const isRecipient = computed(() => currentUser.value?.accountType === 'recipient');
// The recipient who claimed this listing. (claimedBy is null when nobody has.)
const isClaimer = computed(() => currentUser.value != null && currentUser.value.id === props.listing.claimedBy);
const claimError = ref('');
const isWorking = ref(false);

// True if the other person has filled in at least one contact field.
const hasContactDetails = computed(() => {
  const contact = props.listing.contact;
  return Boolean(contact && (contact.name || contact.contactName || contact.email || contact.phone));
});

// The claim buttons all work the same way: ask first (optionally), send the request,
// then ask the page to reload the listing.
async function sendClaimRequest(method: 'POST' | 'DELETE', action: 'claim' | 'pickup', question?: string) {
  if (question && !confirm(question)) {
    return;
  }
  claimError.value = '';
  isWorking.value = true;

  try {
    await apiRequest(`/api/listings/${props.listing.id}/${action}`, { method });
    emit('changed');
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
</script>

<template>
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
</template>

<style scoped>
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
}

.claim-actions {
  display: flex;
  gap: 0.75rem;
}
</style>
