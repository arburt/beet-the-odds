<script setup lang="ts">
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import type { Listing } from '../listings';
import { groupIntoPins, type Pin } from '../mapPins';

// showPopups: clicking a pin lists its food. Off on a listing's own page, where it would only link to itself.
const props = withDefaults(defineProps<{ listings: Listing[]; showPopups?: boolean }>(), {
  showPopups: true,
});

const router = useRouter();

// The <div> Leaflet draws into. Vue fills this in once the page is on screen.
const mapElement = ref<HTMLDivElement | null>(null);

// The map and its pins are plain variables, not refs. Vue wraps refs in a
// "reactive proxy" to watch them for changes, and Leaflet's objects don't work
// properly when wrapped. The template never shows them, so no ref is needed.
let map: L.Map | undefined;
const pinLayer = L.layerGroup();

// Where the map looks when there are no pins: southern Minnesota.
const DEFAULT_CENTER: L.LatLngTuple = [44.6, -93.3];

onMounted(() => {
  map = L.map(mapElement.value!, {
    // Scrolling the page shouldn't zoom the map by accident. Use the +/- buttons,
    // or hold Ctrl and scroll. (Fewer accidental zooms also means fewer tiles fetched.)
    scrollWheelZoom: false,
    // The tiles repeat sideways forever, but pins only exist on the "original" world.
    // When you pan onto a copy, this moves the view back to the same spot on the
    // original, so the pins are always there. It looks seamless.
    worldCopyJump: true,
  });

  // The map images ("tiles") come from OpenStreetMap's free tile server.
  // Its usage policy asks us to credit OpenStreetMap, which the attribution does.
  // The browser caches tiles by itself, following the caching rules OSM sends.
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 16, // street level is plenty when pins are ZIP code centers
    minZoom: 4,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);

  pinLayer.addTo(map);
  showPins();
});

// When the filters change, only the pins are replaced. The map itself (and its
// already-downloaded tiles) stays, instead of being rebuilt every time.
watch(() => props.listings, showPins);

// Leaflet attaches its own event listeners to the page. Remove them when we leave,
// just like the debounce timer on the Listings page.
onBeforeUnmount(() => {
  map?.remove();
});

function showPins() {
  if (!map) {
    return;
  }
  pinLayer.clearLayers();

  const pins = groupIntoPins(props.listings);
  for (const pin of pins) {
    const count = pin.listings.length;
    const marker = L.marker([pin.latitude, pin.longitude], {
      icon: pinIcon(count),
      // Read aloud by screen readers, and shown when hovering.
      title: count === 1 ? pin.listings[0].title : `${count} listings`,
    });
    if (props.showPopups) {
      marker.bindPopup(() => popupContent(pin));
    }
    pinLayer.addLayer(marker);
  }

  // Move the map so every pin is in view.
  if (pins.length === 0) {
    map.setView(DEFAULT_CENTER, 7);
  } else if (pins.length === 1) {
    map.setView([pins[0].latitude, pins[0].longitude], 11);
  } else {
    const corners = L.latLngBounds(pins.map((pin): L.LatLngTuple => [pin.latitude, pin.longitude]));
    map.fitBounds(corners, { padding: [30, 30], maxZoom: 12 });
  }
}

// A round pin showing how many listings are at that spot. Drawn with HTML and CSS
// (styled below) rather than Leaflet's default pin image, so it uses our theme colors.
// The count is a number we computed, so putting it into HTML is safe.
function pinIcon(count: number): L.DivIcon {
  return L.divIcon({
    className: 'map-pin',
    html: `<span>${count}</span>`,
    iconSize: [30, 30],
  });
}

// The box that opens when a pin is clicked: the place, then a link per listing.
// Built from elements with textContent, NOT an HTML string. Titles are typed by
// users, so a title like <img src=x onerror=...> would run as code inside an
// HTML string. textContent always shows text as plain text.
function popupContent(pin: Pin): HTMLElement {
  const box = document.createElement('div');
  box.className = 'map-popup';

  const place = document.createElement('strong');
  place.textContent = `${pin.listings[0].city}, ${pin.listings[0].state}`;
  box.append(place);

  for (const listing of pin.listings) {
    const line = document.createElement('p');
    const link = document.createElement('a');
    link.href = `/listings/${listing.id}`;
    link.textContent = listing.title;
    // A normal link would reload the whole app. router.push changes the page the Vue way.
    link.addEventListener('click', (event) => {
      event.preventDefault();
      router.push(`/listings/${listing.id}`);
    });
    line.append(link, ` · ${listing.pounds} lbs`);
    box.append(line);
  }
  return box;
}
</script>

<template>
  <div ref="mapElement" class="map"></div>
</template>

<style scoped>
.map {
  height: 420px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
  /* Leaflet gives its layers high z-index values (400+). isolation keeps those
     numbers inside the map, so the map can't cover anything else on the page. */
  isolation: isolate;
}

/* Leaflet builds the pins and popups itself, outside Vue's templates, so scoped
   styles can't reach them directly. :deep() lets these rules reach inside the map. */
.map :deep(.map-pin) {
  display: grid;
  place-items: center;
  border: 2px solid var(--color-on-primary);
  border-radius: 50%;
  background: var(--color-primary);
  color: var(--color-on-primary);
  font-weight: bold;
  font-size: 0.85rem;
  box-shadow: 0 1px 4px rgb(0 0 0 / 0.4);
}

.map :deep(.leaflet-popup-content-wrapper),
.map :deep(.leaflet-popup-tip) {
  background: var(--color-surface);
  color: var(--color-text);
}

.map :deep(.map-popup p) {
  margin: 0.4rem 0 0;
}

/* OpenStreetMap's tiles are bright. In dark mode, flip their colors so the map
   matches the page: invert makes light areas dark, and hue-rotate turns the colors
   that inverting got wrong (blue water became orange) back to roughly right. */
:root[data-theme='dark'] .map :deep(.leaflet-tile-pane) {
  filter: invert(1) hue-rotate(180deg) brightness(0.9) contrast(0.9);
}
</style>
