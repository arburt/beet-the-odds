<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { CATEGORY_LABELS, CONDITION_LABELS, formatDate, photoUrl, type Listing } from '../listings';
import { ApiError, apiRequest } from '../api';
import type { FieldErrors } from '../forms';
import FieldError from '../components/FieldError.vue';
import ListingsMap from '../components/ListingsMap.vue';

const route = useRoute();
const router = useRouter();

const listings = ref<Listing[]>([]);
const isFirstLoad = ref(true);
// Show the results as cards or on a map. Both show the same filtered listings.
const view = ref<'list' | 'map'>('list');
const errorMessage = ref('');
const fieldErrors = ref<FieldErrors>({});

// The filter bar. Everything is text except the checkbox, because that's what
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

// A ZIP code only counts once all 5 digits are typed, so half-typed ones aren't sent.
const hasFullZip = computed(() => /^[0-9]{5}$/.test(filters.value.near.trim()));

// True when any filter is in the URL, so we can offer "Clear".
const hasFilters = computed(() => Object.keys(route.query).length > 0);

const totalPounds = computed(() => {
  let total = 0;
  for (const listing of listings.value) {
    total += listing.pounds;
  }
  return total;
});

// Turns the filter bar into URL query values. Empty filters are left out, so URLs stay short.
function queryFromFilters(): Record<string, string> {
  const query: Record<string, string> = {};
  const { q, category, condition, noCold, near, maxMiles } = filters.value;

  if (q.trim()) query.q = q.trim();
  if (category) query.category = category;
  if (condition) query.condition = condition;
  if (noCold) query.noCold = 'true';
  if (hasFullZip.value) {
    query.near = near.trim();
    // Miles only mean something with a ZIP code to measure from.
    if (maxMiles) query.maxMiles = maxMiles;
  }
  return query;
}

// Filters apply as you use them. Typing would send a request per letter, so we
// "debounce": wait until there's been a short pause, then search once.
// Each change cancels the previous timer and starts a new one.
const DEBOUNCE_MS = 250;
let debounceTimer: ReturnType<typeof setTimeout> | undefined;

watch(
  filters,
  () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      // replace (not push) so the Back button doesn't step through every keystroke.
      router.replace({ query: queryFromFilters() });
    }, DEBOUNCE_MS);
  },
  { deep: true } // deep: also notice changes inside the object, like filters.q
);

function clearFilters() {
  filters.value = { q: '', category: '', condition: '', noCold: false, near: '', maxMiles: '' };
}

// Answers can arrive out of order: a slow answer for "app" could land after
// the answer for "apples" and overwrite it. Each load takes a number, and only
// the newest one is allowed to update the page.
let latestLoad = 0;

async function loadListings() {
  const thisLoad = ++latestLoad;

  // Send the URL's filters on to the server: /listings?category=dairy -> /api/listings?category=dairy
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(route.query)) {
    if (typeof value === 'string') params.set(key, value);
  }

  try {
    const data = await apiRequest<Listing[]>(`/api/listings?${params}`);
    if (thisLoad !== latestLoad) {
      return; // a newer search has started, so this answer is out of date
    }
    listings.value = data;
    fieldErrors.value = {};
    errorMessage.value = '';
  } catch (error) {
    if (thisLoad !== latestLoad) {
      return; // out of date, as above
    }
    if (error instanceof ApiError && error.status === 400) {
      // A filter the server didn't accept, like an unknown ZIP code. Show it by the filter bar.
      listings.value = [];
      fieldErrors.value = error.fields;
      errorMessage.value = '';
    } else {
      errorMessage.value = 'Could not load listings.';
    }
  } finally {
    if (thisLoad === latestLoad) {
      isFirstLoad.value = false;
    }
  }
}

// Whenever the URL's filters change, reload. This also covers arriving from a
// bookmark or a link, in which case the bar is filled in from the URL too.
watch(
  () => route.query,
  () => {
    const fromUrl = filtersFromUrl();
    // Only refill the bar if the URL says something different from it (a link, Back, Forward).
    // Otherwise we'd wipe out a half-typed ZIP code, which isn't in the URL yet.
    if (JSON.stringify(queryFromFilters()) !== JSON.stringify(route.query)) {
      filters.value = fromUrl;
    }
    loadListings();
  }
);

onMounted(loadListings);
onBeforeUnmount(() => {
  clearTimeout(debounceTimer);
});
</script>

<template>
  <h1>Available food</h1>

  <!-- No visible labels, to keep the bar compact. aria-label gives each control
       a name for screen readers, and the placeholders and "Any ..." options show sighted users. -->
  <div class="filter-bar card" role="search">
    <input name="q"
      v-model="filters.q"
      type="search"
      class="search"
      maxlength="100"
      placeholder="Search food..."
      aria-label="Search listings"
    />

    <select name="category" v-model="filters.category" aria-label="Category">
      <option value="">Any category</option>
      <option v-for="(label, value) in CATEGORY_LABELS" :key="value" :value="value">{{ label }}</option>
    </select>

    <select name="condition" v-model="filters.condition" aria-label="Condition">
      <option value="">Any condition</option>
      <option v-for="(label, value) in CONDITION_LABELS" :key="value" :value="value">{{ label }}</option>
    </select>

    <input name="near"
      v-model="filters.near"
      class="zip"
      autocomplete="postal-code"
      inputmode="numeric"
      maxlength="5"
      placeholder="ZIP code"
      aria-label="ZIP code"
    />

    <select name="maxMiles" v-model="filters.maxMiles" :disabled="!hasFullZip" aria-label="Distance">
      <option value="">Any distance</option>
      <option value="10">10 miles</option>
      <option value="25">25 miles</option>
      <option value="50">50 miles</option>
      <option value="100">100 miles</option>
      <option value="250">250 miles</option>
    </select>

    <label class="no-cold">
      <input name="noCold" v-model="filters.noCold" type="checkbox" />
      No cold transport
    </label>

    <button v-if="hasFilters" type="button" class="link-button" @click="clearFilters">Clear</button>
  </div>
  <p v-if="isFirstLoad">Loading...</p>
  <p v-else-if="errorMessage" class="form-error">{{ errorMessage }}</p>

  <template v-else>
    <div class="results-heading">
      <!-- A filter the server didn't accept (like an unknown ZIP code) takes the
           place of the counts, so nothing below the filter bar moves. -->
      <FieldError v-if="fieldErrors.near" :messages="fieldErrors.near" class="summary" />
      <p v-else class="summary">
        {{ listings.length }} {{ listings.length === 1 ? 'listing' : 'listings' }} · {{ totalPounds }} pounds of food
      </p>
      <!-- aria-pressed tells screen readers which of the two buttons is switched on. -->
      <div class="view-toggle">
        <button type="button" :aria-pressed="view === 'list'" @click="view = 'list'">List</button>
        <button type="button" :aria-pressed="view === 'map'" @click="view = 'map'">Map</button>
      </div>
    </div>

    <p v-if="listings.length === 0 && !fieldErrors.near">
      {{ hasFilters ? 'Nothing matches these filters. Try widening your search.' : 'No food is available right now.' }}
    </p>

    <!-- v-if builds the map only when it's shown. Switching back and forth rebuilds it,
         but the tiles it already fetched come from the browser's cache, not OSM's server. -->
    <ListingsMap v-if="view === 'map'" :listings="listings" />

    <ul v-else class="listing-grid">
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
/* One row of controls that wraps onto more lines on narrow screens. */
.filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding: 0.6rem;
}

/* Smaller than the form fields elsewhere, so the whole bar fits on one line. */
.filter-bar input,
.filter-bar select {
  padding: 0.35rem 0.6rem;
  font-size: 0.9rem;
}

.filter-bar select {
  padding-right: 2rem; /* room for the chevron */
  background-position: right 0.7rem center;
}

/* The search box takes whatever space is left over. */
.search {
  flex: 1 1 180px;
}

.zip {
  width: 6.5rem;
}

.no-cold {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.9rem;
  white-space: nowrap;
}

.link-button {
  padding: 0;
  border: none;
  background: none;
  color: var(--color-primary);
  font-size: 0.9rem;
  text-decoration: underline;
  cursor: pointer;
}

.results-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  /* The same space above and below, so this row sits centered between
     the filter bar and the results. */
  margin: 1.25rem 0;
}

/* Two buttons joined into one control. The pressed one is filled in. */
.view-toggle {
  display: flex;
}

.view-toggle button {
  padding: 0.3rem 0.9rem;
  border: 1px solid var(--color-border);
  background: transparent;
  color: var(--color-text);
  font-size: 0.9rem;
  cursor: pointer;
}

.view-toggle button:first-child {
  border-radius: var(--radius) 0 0 var(--radius);
}

.view-toggle button:last-child {
  border-left: none;
  border-radius: 0 var(--radius) var(--radius) 0;
}

.view-toggle button[aria-pressed='true'] {
  border-color: var(--color-primary);
  background: var(--color-primary);
  color: var(--color-on-primary);
}

.summary {
  margin: 0;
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
  margin: 0; /* the heading row above already provides the space */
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
