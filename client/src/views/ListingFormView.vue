<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  CATEGORY_LABELS,
  CONDITION_LABELS,
  type Category,
  type Condition,
  type Listing,
  type NewPhoto,
  type Photo,
} from '../listings';
import { apiRequest, errorText, fieldErrorsFrom } from '../api';
import { fillForm, type FieldErrors } from '../forms';
import FieldError from '../components/FieldError.vue';
import PhotoPicker from '../components/PhotoPicker.vue';
import { STATE_NAMES, type StateCode } from '../states';

// The form's fields. The names match what the server expects.
interface ListingForm {
  title: string;
  description: string;
  // '' until one is chosen, which is what makes the "Choose one" placeholder show.
  category: Category | '';
  condition: Condition | '';
  // An empty number box gives '' instead of a number.
  pounds: number | '';
  pickupFrom: string;
  pickupUntil: string;
  bestBefore: string;
  needsCold: boolean;
  address: string;
  city: string;
  // The two-letter code ("MN"), or '' until one is chosen. The dropdown shows the names.
  state: StateCode | '';
  zip: string;
}

const route = useRoute();
const router = useRouter();

// This page serves two URLs: /listings/new and /listings/:id/edit.
// If the URL has an ID, we're editing that listing.
const listingId = route.params.id;
const isEditing = listingId !== undefined;

const form = ref<ListingForm>({
  title: '',
  description: '',
  category: '',
  condition: '',
  pounds: '',
  pickupFrom: '',
  pickupUntil: '',
  bestBefore: '',
  needsCold: false,
  address: '',
  city: '',
  state: '',
  zip: '',
});

// Today as "2026-12-12", so the date pickers can't go into the past.
// toLocaleDateString('en-CA') happens to use the YYYY-MM-DD format.
const today = new Date().toLocaleDateString('en-CA');

const isLoading = ref(true);
const isSaving = ref(false);
const errorMessage = ref('');
const fieldErrors = ref<FieldErrors<keyof ListingForm>>({});

// Photos. Changes only reach the server when the form is saved (see savePhotoChanges).
// savedPhotos: what the listing had when the page loaded (none for a new listing).
// keptPhotos:  the saved photos that are staying. Removing one in the picker drops it from here.
// addedPhotos: photos picked on this page, waiting to be uploaded.
let savedPhotos: Photo[] = [];
const keptPhotos = ref<Photo[]>([]);
const addedPhotos = ref<NewPhoto[]>([]);

async function loadForm() {
  try {
    if (isEditing) {
      // Editing: start with the listing's saved values and photos.
      const listing = await apiRequest<Listing>(`/api/listings/${listingId}`);
      fillForm(form.value, listing);
      savedPhotos = listing.photos ?? [];
      keptPhotos.value = [...savedPhotos];
    } else {
      // New listing: start with the pickup address from the donor's profile.
      // Pick<..., 'a' | 'b'> is a type with only those fields of another type.
      try {
        const profile = await apiRequest<Pick<Listing, 'address' | 'city' | 'state' | 'zip'>>('/api/profile');
        fillForm(form.value, { address: profile.address, city: profile.city, state: profile.state, zip: profile.zip });
      } catch {
        // No saved address to start from. That's fine: the donor types it in.
      }
    }
  } catch {
    errorMessage.value = 'Could not load this listing.';
  } finally {
    isLoading.value = false;
  }
}

async function saveListing() {
  errorMessage.value = '';
  fieldErrors.value = {};
  isSaving.value = true;

  try {
    // Same form, two different requests: POST creates, PUT replaces.
    const saved = await apiRequest<{ id: number }>(isEditing ? `/api/listings/${listingId}` : '/api/listings', {
      method: isEditing ? 'PUT' : 'POST',
      body: form.value,
    });

    // The listing is saved. Now the photos, which need its ID.
    const photoFailures = await savePhotoChanges(saved.id);

    // Show the saved listing. If some photos didn't make it, the page says so.
    router.push(photoFailures > 0 ? `/listings/${saved.id}?photoError=1` : `/listings/${saved.id}`);
  } catch (error) {
    errorMessage.value = errorText(error);
    fieldErrors.value = fieldErrorsFrom(error);
  } finally {
    isSaving.value = false;
  }
}

// Deletes the photos removed in the picker, then uploads the new ones, one at a time.
// Deleting first frees up room under the 5-photo limit.
// Returns how many changes failed. The listing itself is already saved by now, so a
// failed photo shouldn't undo it; the listing page tells the donor to try again.
async function savePhotoChanges(id: number): Promise<number> {
  let failures = 0;

  // A Set is a collection with fast "is this in it?" checks.
  const keptIds = new Set(keptPhotos.value.map((photo) => photo.id));
  const removedPhotos = savedPhotos.filter((photo) => !keptIds.has(photo.id));

  for (const photo of removedPhotos) {
    try {
      await apiRequest(`/api/listings/${id}/photos/${photo.id}`, { method: 'DELETE' });
    } catch {
      failures++;
    }
  }

  for (const photo of addedPhotos.value) {
    // Files can't be sent as JSON. FormData sends them the way an HTML form would.
    const formData = new FormData();
    formData.append('photo', photo.file); // "photo" must match upload.single('photo') on the server
    try {
      await apiRequest(`/api/listings/${id}/photos`, { method: 'POST', body: formData });
    } catch {
      failures++;
    }
  }

  return failures;
}

onMounted(loadForm);
</script>

<template>
  <h1>{{ isEditing ? 'Edit listing' : 'Post food' }}</h1>

  <p v-if="isLoading">Loading...</p>

  <form v-else class="card form listing-form" @submit.prevent="saveListing">
    <label>
      Title
      <input name="title" v-model="form.title" required minlength="3" maxlength="100" placeholder="Oddly shaped carrots" />
    </label>
    <FieldError :messages="fieldErrors.title" />

    <div class="form-row">
      <label>
        Category
        <select name="category" v-model="form.category" required>
          <option value="" disabled hidden>Choose one</option>
          <!-- v-for over an object gives each value and its key. -->
          <option v-for="(label, value) in CATEGORY_LABELS" :key="value" :value="value">{{ label }}</option>
        </select>
      </label>
      <label>
        Condition
        <select name="condition" v-model="form.condition" required>
          <option value="" disabled hidden>Choose one</option>
          <option v-for="(label, value) in CONDITION_LABELS" :key="value" :value="value">{{ label }}</option>
        </select>
      </label>
      <label class="short">
        Pounds
        <!-- .number turns the typed text into a number before saving it in form.pounds -->
        <input name="pounds" v-model.number="form.pounds" type="number" min="1" step="1" required />
      </label>
    </div>
    <FieldError :messages="fieldErrors.category" />
    <FieldError :messages="fieldErrors.condition" />
    <FieldError :messages="fieldErrors.pounds" />

    <div class="form-row">
      <label>
        Pickup from
        <input name="pickupFrom" v-model="form.pickupFrom" type="date" :min="isEditing ? undefined : today" required />
      </label>
      <label>
        Pickup until
        <input name="pickupUntil" v-model="form.pickupUntil" type="date" :min="form.pickupFrom || today" required />
      </label>
      <label>
        Best before (optional)
        <input name="bestBefore" v-model="form.bestBefore" type="date" />
      </label>
    </div>
    <FieldError :messages="fieldErrors.pickupFrom" />
    <FieldError :messages="fieldErrors.pickupUntil" />
    <FieldError :messages="fieldErrors.bestBefore" />

    <label class="choice">
      <input name="needsCold" v-model="form.needsCold" type="checkbox" />
      Needs cold transport (refrigerated or frozen)
    </label>

    <label>
      Pickup street address
      <input name="address" v-model="form.address" autocomplete="street-address" required maxlength="200" />
    </label>
    <FieldError :messages="fieldErrors.address" />

    <div class="form-row">
      <label>
        City
        <input name="city" v-model="form.city" autocomplete="address-level2" required maxlength="100" />
      </label>
      <label>
        State
        <!-- Shows names, but each option's value is the code, so "MN" is what's saved. -->
        <select name="state" v-model="form.state" autocomplete="address-level1" required>
          <option value="" disabled hidden>Choose one</option>
          <option v-for="(name, code) in STATE_NAMES" :key="code" :value="code">{{ name }}</option>
        </select>
      </label>
      <label class="short">
        ZIP
        <input name="zip" v-model="form.zip" autocomplete="postal-code" inputmode="numeric" required maxlength="5" />
      </label>
    </div>
    <FieldError :messages="fieldErrors.city" />
    <FieldError :messages="fieldErrors.state" />
    <FieldError :messages="fieldErrors.zip" />

    <label>
      Details (optional)
      <textarea name="description"
        v-model="form.description"
        rows="4"
        maxlength="2000"
        placeholder="How it's packed, where to park, anything a recipient should know"
      ></textarea>
    </label>
    <FieldError :messages="fieldErrors.description" />

    <PhotoPicker v-model:kept="keptPhotos" v-model:added="addedPhotos" />

    <p v-if="errorMessage" class="form-error">{{ errorMessage }}</p>

    <button class="button" type="submit" :disabled="isSaving">
      {{ isSaving ? 'Saving...' : isEditing ? 'Save changes' : 'Post listing' }}
    </button>
  </form>
</template>

<style scoped>
/* The shared .form style caps forms at 420px. This one has more fields side by side,
   so it fills the page width instead, like the other pages. */
.listing-form {
  max-width: none;
}
</style>
