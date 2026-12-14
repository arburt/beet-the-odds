<script setup lang="ts">
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import type { Listing } from '../listings';
import { groupIntoPins, type Pin } from '../mapPins';

// showPopups: pointing at (or clicking) a pin opens a list of its food. Off on a listing's own page,
//   where it would only link to itself.
// showCounts: each pin shows how many listings it holds. Off on a listing's own page,
//   where it would always say 1.
const props = withDefaults(defineProps<{ listings: Listing[]; showPopups?: boolean; showCounts?: boolean }>(), {
  showPopups: true,
  showCounts: true,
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
  // Clicking an empty part of the map closes the food list (handy on touch screens).
  map.on('click', closeShownList);
  showPins();
});

// When the filters change, only the pins are replaced. The map itself (and its
// already-downloaded tiles) stays, instead of being rebuilt every time.
watch(() => props.listings, showPins);

// Leaflet attaches its own event listeners to the page. Remove them when we leave,
// just like the debounce timer on the Listings page.
onBeforeUnmount(() => {
  cancelClose();
  map?.remove();
});

function showPins() {
  if (!map) {
    return;
  }
  pinLayer.clearLayers();
  closeShownList(); // its pin may be about to disappear

  const pins = groupIntoPins(props.listings);
  for (const pin of pins) {
    const count = pin.listings.length;
    const marker = L.marker([pin.latitude, pin.longitude], {
      icon: props.showCounts ? countedPinIcon(count) : plainPinIcon(),
    });
    if (props.showPopups) {
      addFoodList(marker, pin);
    }
    pinLayer.addLayer(marker);

    // A name for screen readers. (Not "title", which would also make the browser show its
    // own little tooltip on hover, on top of our food list.) The pin's element exists
    // once it's on the map, which addLayer just did.
    marker.getElement()?.setAttribute('aria-label', count === 1 ? pin.listings[0].title : `${count} listings`);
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
function countedPinIcon(count: number): L.DivIcon {
  return L.divIcon({
    className: 'map-pin',
    html: `<span>${count}</span>`,
    iconSize: [30, 30],
  });
}

// The same pin, smaller and without a number.
function plainPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'map-pin',
    iconSize: [20, 20],
  });
}

// How long the food list stays open after the mouse leaves its pin. This gives the mouse
// time to cross the small gap from the pin into the list, to click a link there.
const CLOSE_DELAY_MS = 300;

// How far the list's arrow sits from the pin's center: about half the pin's size.
const PIN_GAP = 15;

// The food list showing right now, if any. Only one at a time.
let shownList: L.Tooltip | undefined;
let closeTimer: ReturnType<typeof setTimeout> | undefined;

function cancelClose() {
  clearTimeout(closeTimer);
}

function closeShownList() {
  cancelClose();
  if (map && shownList) {
    map.closeTooltip(shownList);
  }
  shownList = undefined;
}

function closeSoon() {
  cancelClose();
  closeTimer = setTimeout(closeShownList, CLOSE_DELAY_MS);
}

// Shows a pin's food list while the mouse is over the pin, and keeps it open while the
// mouse is over the list itself. Clicking (or pressing Enter on) a pin opens it too,
// which matters on phones and tablets: touch screens have no hover.
//
// It's a Leaflet tooltip, not a popup: popups only ever open upward, but a tooltip can
// open above or below. interactive: true lets its links be clicked.
function addFoodList(marker: L.Marker, pin: Pin) {
  // opacity: 1, because Leaflet makes tooltips slightly see-through by default.
  const list = L.tooltip({ interactive: true, opacity: 1, className: 'map-food-list' });

  // The list's element only exists once it has been shown. Leaflet reuses it after that,
  // so "once" adds these listeners a single time instead of on every showing.
  list.once('add', () => {
    list.getElement()?.addEventListener('mouseenter', cancelClose);
    list.getElement()?.addEventListener('mouseleave', closeSoon);
  });

  function open() {
    if (!map) {
      return;
    }
    cancelClose();
    if (shownList === list) {
      return; // already showing
    }
    closeShownList();

    // Open toward the side with more room: below a pin in the top half of the map,
    // above a pin in the bottom half. containerPoint is the pin's spot in pixels,
    // measured from the map's top-left corner.
    const pinY = map.latLngToContainerPoint(marker.getLatLng()).y;
    const below = pinY < map.getSize().y / 2;
    list.options.direction = below ? 'bottom' : 'top';
    list.options.offset = [0, below ? PIN_GAP : -PIN_GAP];

    list.setLatLng(marker.getLatLng()).setContent(foodListContent(pin));
    map.openTooltip(list);
    shownList = list;
  }

  marker.on('mouseover', open);
  marker.on('click', open);
  marker.on('mouseout', closeSoon);
}

// The list that opens for a pin: the place, then a link per listing.
// Built from elements with textContent, NOT an HTML string. Titles are typed by
// users, so a title like <img src=x onerror=...> would run as code inside an
// HTML string. textContent always shows text as plain text.
function foodListContent(pin: Pin): HTMLElement {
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

/* Styled to look like Leaflet's own popups (see leaflet.css): the same padding, text,
   rounded corners, shadow and arrow size. */
.map :deep(.map-food-list) {
  width: max-content;
  max-width: 260px;
  padding: 13px 20px;
  border: none;
  border-radius: 12px;
  background: var(--color-surface);
  color: var(--color-text);
  font-size: 1.08333em; /* 13px */
  line-height: 1.3;
  white-space: normal; /* Leaflet keeps tooltips on one line; long titles should wrap */
  /* drop-shadow instead of box-shadow: it follows the visible shape, so the arrow
     gets a shadow too, not just the box. */
  box-shadow: none;
  filter: drop-shadow(0 3px 7px rgb(0 0 0 / 0.4));
}

/* The arrow pointing at the pin is a CSS triangle: an empty box with one colored border
   and three see-through ones. A 12px border makes it 24px wide and 12px tall, like the
   popup's arrow (Leaflet's tooltip arrow is half that). The margins move it just outside
   the box, and move the whole list 12px further from the pin to make room for it. */
.map :deep(.map-food-list.leaflet-tooltip-top) {
  margin-top: -12px;
}

.map :deep(.map-food-list.leaflet-tooltip-bottom) {
  margin-top: 12px;
}

.map :deep(.map-food-list.leaflet-tooltip-top::before),
.map :deep(.map-food-list.leaflet-tooltip-bottom::before) {
  border-width: 12px;
  margin-left: -12px;
}

.map :deep(.map-food-list.leaflet-tooltip-top::before) {
  margin-bottom: -24px;
  border-top-color: var(--color-surface);
}

.map :deep(.map-food-list.leaflet-tooltip-bottom::before) {
  margin-top: -24px;
  border-bottom-color: var(--color-surface);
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
