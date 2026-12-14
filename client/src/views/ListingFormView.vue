<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { CATEGORY_LABELS, CONDITION_LABELS } from '../listings';

// The form's fields. The names match what the server expects.
interface ListingForm {
  title: string;
  description: string;
  category: string;
  condition: string;
  // An empty number box gives '' instead of a number.
  pounds: number | '';
  pickupFrom: string;
  pickupUntil: string;
  bestBefore: string;
  needsCold: boolean;
  address: string;
  city: string;
  state: string;
  zip: string;
}
type FieldErrors = Partial<Record<keyof ListingForm, string[]>>;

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
const fieldErrors = ref<FieldErrors>({});

// Fill the form from an object, turning null into '' (same idea as the profile page).
// Only keys the form has are copied, so extra data (like id or status) is ignored.
function fillForm(data: Record<string, unknown>) {
  const fields = form.value as Record<string, unknown>;
  for (const key of Object.keys(fields)) {
    if (key in data) {
      fields[key] = data[key] ?? '';
    }
  }
}

async function loadForm() {
  try {
    if (isEditing) {
      // Editing: start with the listing's saved values.
      const response = await fetch(`/api/listings/${listingId}`);
      if (!response.ok) {
        throw new Error('Could not load listing');
      }
      fillForm(await response.json());
    } else {
      // New listing: start with the pickup address from the donor's profile.
      const response = await fetch('/api/profile');
      if (response.ok) {
        const profile = await response.json();
        fillForm({ address: profile.address, city: profile.city, state: profile.state, zip: profile.zip });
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
    const response = await fetch(isEditing ? `/api/listings/${listingId}` : '/api/listings', {
      method: isEditing ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form.value),
    });
    const data = await response.json();

    if (!response.ok) {
      errorMessage.value = data.error;
      fieldErrors.value = data.fields ?? {};
      return;
    }
    // Both routes send back the listing's ID. Show the saved listing.
    router.push(`/listings/${data.id}`);
  } catch {
    errorMessage.value = 'Could not reach the server. Please try again.';
  } finally {
    isSaving.value = false;
  }
}

onMounted(loadForm);
</script>

<template>
  <!-- One centered column holds the heading and the form. -->
  <div class="page-column">
    <h1>{{ isEditing ? 'Edit listing' : 'Post food' }}</h1>

    <p v-if="isLoading">Loading...</p>

    <form v-else class="card form listing-form" @submit.prevent="saveListing">
      <label>
        Title
        <input name="title" v-model="form.title" required minlength="3" maxlength="100" placeholder="Oddly shaped carrots" />
      </label>
      <p v-if="fieldErrors.title" class="field-error">{{ fieldErrors.title[0] }}</p>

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
      <p v-if="fieldErrors.category" class="field-error">{{ fieldErrors.category[0] }}</p>
      <p v-if="fieldErrors.condition" class="field-error">{{ fieldErrors.condition[0] }}</p>
      <p v-if="fieldErrors.pounds" class="field-error">{{ fieldErrors.pounds[0] }}</p>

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
      <p v-if="fieldErrors.pickupFrom" class="field-error">{{ fieldErrors.pickupFrom[0] }}</p>
      <p v-if="fieldErrors.pickupUntil" class="field-error">{{ fieldErrors.pickupUntil[0] }}</p>
      <p v-if="fieldErrors.bestBefore" class="field-error">{{ fieldErrors.bestBefore[0] }}</p>

      <label class="choice">
        <input name="needsCold" v-model="form.needsCold" type="checkbox" />
        Needs cold transport (refrigerated or frozen)
      </label>

      <label>
        Pickup street address
        <input name="address" v-model="form.address" autocomplete="street-address" required maxlength="200" />
      </label>
      <p v-if="fieldErrors.address" class="field-error">{{ fieldErrors.address[0] }}</p>

      <div class="form-row">
        <label>
          City
          <input name="city" v-model="form.city" autocomplete="address-level2" required maxlength="100" />
        </label>
        <label class="short">
          State
          <input name="state" v-model="form.state" autocomplete="address-level1" required maxlength="2" placeholder="MN" />
        </label>
        <label class="short">
          ZIP
          <input name="zip" v-model="form.zip" autocomplete="postal-code" inputmode="numeric" required maxlength="5" />
        </label>
      </div>
      <p v-if="fieldErrors.city" class="field-error">{{ fieldErrors.city[0] }}</p>
      <p v-if="fieldErrors.state" class="field-error">{{ fieldErrors.state[0] }}</p>
      <p v-if="fieldErrors.zip" class="field-error">{{ fieldErrors.zip[0] }}</p>

      <label>
        Details (optional)
        <textarea name="description"
          v-model="form.description"
          rows="4"
          maxlength="2000"
          placeholder="How it's packed, where to park, anything a recipient should know"
        ></textarea>
      </label>
      <p v-if="fieldErrors.description" class="field-error">{{ fieldErrors.description[0] }}</p>

      <p v-if="errorMessage" class="form-error">{{ errorMessage }}</p>

      <button class="button" type="submit" :disabled="isSaving">
        {{ isSaving ? 'Saving...' : isEditing ? 'Save changes' : 'Post listing' }}
      </button>
    </form>
  </div>
</template>

<style scoped>
/* Centered, and wider than the other forms: it has more fields side by side. */
.page-column {
  max-width: 760px;
  margin: 0 auto;
}

/* The shared .form style caps forms at 420px. This one fills the column instead. */
.listing-form {
  max-width: none;
}
</style>
