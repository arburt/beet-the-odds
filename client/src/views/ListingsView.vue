<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { CATEGORY_LABELS, CONDITION_LABELS, formatDate, photoUrl, type Listing } from '../listings';

const route = useRoute();
const router = useRouter();

const listings = ref<Listing[]>([]);
const isLoading = ref(true);
const errorMessage = ref('');
const fieldErrors = ref<Record<string, string[]>>({});

// The filter form. Everything is text except the checkbox, because that's what
// the inputs give us. An empty value means "don't filter by this".
interface Filters {
  q: string;
  category: string;
  condition: string;
  noCold: boolean;
  near: string;
  maxMiles: string;
}

// route.query is the part of the URL after "?", like { category: 'produce' }.
// A value can also be a list (?a=1&a=2) or missing, so only accept plain text.
function queryText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function filtersFromUrl(): Filters {
  return {
    q: queryText(route.query.q),
    category: queryText(route.query.category),
    condition: queryText(route.query.condition),
    noCold: route.query.noCold === 'true',
    near: queryText(route.query.near),
    maxMiles: queryText(route.query.maxMiles),
  };
}

const filters = ref<Filters>(filtersFromUrl());

// True when any filter is in the URL, so we can offer "Clear filters".
const hasFilters = computed(() => Object.keys(route.query).length > 0);

const totalPounds = computed(() => {
  let total = 0;
  for (const listing of listings.value) {
    total += listing.pounds;
  }
  return total;
});

// The Search button doesn't load anything itself. It only changes the URL;
// the watch() below notices and loads. So Back/Forward, refreshing the page,
// and shared links all show the same results as clicking Search.
function applyFilters() {
  const query: Record<string, string> = {};
  const { q, category, condition, noCold, near, maxMiles } = filters.value;

  if (q.trim()) query.q = q.trim();
  if (category) query.category = category;
  if (condition) query.condition = condition;
  if (noCold) query.noCold = 'true';
  if (near.trim()) {
    query.near = near.trim();
    // Miles only mean something with a ZIP code to measure from.
    if (maxMiles) query.maxMiles = maxMiles;
  }

  router.push({ query });
}

function clearFilters() {
  router.push({ query: {} });
}

async function loadListings() {
  isLoading.value = true;
  errorMessage.value = '';
  fieldErrors.value = {};

  // Send the URL's filters on to the server: /listings?category=dairy -> /api/listings?category=dairy
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(route.query)) {
    if (typeof value === 'string') params.set(key, value);
  }

  try {
    const response = await fetch(`/api/listings?${params}`);
    const data = await response.json();
    if (response.status === 400) {
      listings.value = [];
      fieldErrors.value = data.fields ?? {};
      errorMessage.value = 'Please check the filters.';
      return;
    }
    if (!response.ok) {
      throw new Error('The server returned an error.');
    }
    listings.value = data;
  } catch {
    errorMessage.value = 'Could not load listings.';
  } finally {
    isLoading.value = false;
  }
}

// Whenever the URL's filters change (Search, Clear, Back, Forward), refill the form and reload.
watch(
  () => route.query,
  () => {
    filters.value = filtersFromUrl();
    loadListings();
  }
);

onMounted(loadListings);
</script>

<template>
  <h1>Available food</h1>

  <form class="card form filters" @submit.prevent="applyFilters">
    <label class="search">
      Search
      <input v-model="filters.q" type="search" maxlength="100" placeholder="Apples, bread, cooler..." />
    </label>

    <div class="form-row">
      <label>
        Category
        <select v-model="filters.category">
          <option value="">Any category</option>
          <option v-for="(label, value) in CATEGORY_LABELS" :key="value" :value="value">{{ label }}</option>
        </select>
      </label>
      <label>
        Condition
        <select v-model="filters.condition">
          <option value="">Any condition</option>
          <option v-for="(label, value) in CONDITION_LABELS" :key="value" :value="value">{{ label }}</option>
        </select>
      </label>
    </div>

    <div class="form-row">
      <label class="short">
        Near ZIP
        <input v-model="filters.near" inputmode="numeric" maxlength="5" placeholder="55057" />
      </label>
      <label>
        Distance
        <select v-model="filters.maxMiles" :disabled="!filters.near.trim()">
          <option value="">Any distance</option>
          <option value="10">Within 10 miles</option>
          <option value="25">Within 25 miles</option>
          <option value="50">Within 50 miles</option>
          <option value="100">Within 100 miles</option>
        </select>
      </label>
    </div>
    <p v-if="fieldErrors.near" class="field-error">{{ fieldErrors.near[0] }}</p>

    <label class="choice">
      <input v-model="filters.noCold" type="checkbox" />
      Only food that doesn't need cold transport
    </label>

    <div class="filter-actions">
      <button type="submit" class="button">Search</button>
      <button v-if="hasFilters" type="button" class="button button-secondary" @click="clearFilters">
        Clear filters
      </button>
    </div>
  </form>

  <p v-if="isLoading">Loading...</p>
  <p v-else-if="errorMessage" class="form-error">{{ errorMessage }}</p>

  <template v-else>
    <p class="summary">
      {{ listings.length }} {{ listings.length === 1 ? 'listing' : 'listings' }} · {{ totalPounds }} pounds of food
    </p>

    <p v-if="listings.length === 0">
      {{ hasFilters ? 'Nothing matches these filters. Try widening your search.' : 'No food is available right now.' }}
    </p>

    <ul class="listing-grid">
      <li v-for="listing in listings" :key="listing.id" class="card">
        <!-- alt="" because the title below already describes it for screen readers -->
        <img v-if="listing.coverPhoto" :src="photoUrl(listing.coverPhoto)" alt="" class="cover" loading="lazy" />
        <h2>
          <!-- :to with backticks builds the link from the listing's ID, like /listings/7 -->
          <RouterLink :to="`/listings/${listing.id}`">{{ listing.title }}</RouterLink>
        </h2>
        <p class="category">{{ CATEGORY_LABELS[listing.category] }}</p>
        <p>
          {{ listing.pounds }} lbs · {{ listing.city }}, {{ listing.state }}
          <!-- Only sent when searching near a ZIP code. -->
          <span v-if="listing.distanceMiles != null" class="distance">· {{ listing.distanceMiles }} mi away</span>
        </p>
        <p class="pickup">
          Pick up {{ formatDate(listing.pickupFrom) }} – {{ formatDate(listing.pickupUntil) }}
        </p>
        <p v-if="listing.donorName" class="donor">From {{ listing.donorName }}</p>
      </li>
    </ul>
  </template>
</template>

<style scoped>
/* The shared .form styles (styles.css) do the layout. This form is a bit wider. */
.filters {
  max-width: 650px;
  margin-bottom: 1rem;
}

.filter-actions {
  display: flex;
  gap: 0.75rem;
}

.summary {
  color: var(--color-muted);
}

.distance {
  color: var(--color-accent);
  font-weight: bold;
}

.listing-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 1rem;
  margin-top: 1rem;
  padding: 0;
  list-style: none;
}

/* Every card's photo is the same shape. object-fit: cover crops instead of stretching. */
.cover {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  margin-bottom: 0.5rem;
  border-radius: var(--radius);
  object-fit: cover;
}

.listing-grid h2 {
  margin: 0 0 0.25rem;
  font-size: 1.2rem;
}

.listing-grid p {
  margin: 0.25rem 0;
}

.category {
  color: var(--color-accent);
  font-weight: bold;
}

.pickup,
.donor {
  color: var(--color-muted);
  font-size: 0.9rem;
}
</style>
