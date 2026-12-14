<script setup lang="ts">
import { computed, ref } from 'vue';
import { photoUrl, type Photo } from '../listings';

// The photos to page through, and the words for their alt text.
const props = defineProps<{ photos: Photo[]; title: string }>();

// <dialog> is HTML's built-in pop-up. showModal() puts it above the whole page with a
// dimmed backdrop, keeps keyboard focus inside it, and closes it when Esc is pressed.
const dialog = ref<HTMLDialogElement | null>(null);

// Which photo is showing, counting from 0.
const index = ref(0);
const current = computed(() => props.photos[index.value]);
const hasSeveral = computed(() => props.photos.length > 1);

// The listing page calls this (through a template ref) when a photo is clicked.
function open(startIndex: number) {
  index.value = startIndex;
  dialog.value?.showModal();
}

function close() {
  dialog.value?.close();
}

// Move to the next / previous photo, wrapping around at the ends.
// % is the remainder after dividing: with 4 photos, (3 + 1) % 4 is 0, so "next"
// after the last photo is the first. For "previous", adding the length first keeps
// the number from going negative: in JavaScript, -1 % 4 is -1, but (-1 + 4) % 4 is 3.
function showNext() {
  index.value = (index.value + 1) % props.photos.length;
}

function showPrevious() {
  index.value = (index.value - 1 + props.photos.length) % props.photos.length;
}

// Arrow keys page through the photos. (Esc is already handled by <dialog>.)
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowRight') {
    showNext();
  } else if (event.key === 'ArrowLeft') {
    showPrevious();
  }
}

// A click on the dimmed area around the photo closes it. The backdrop counts as
// part of the <dialog> itself, so "the click landed on the dialog, not on anything
// inside it" means it was outside the photo and buttons.
function onClick(event: MouseEvent) {
  if (event.target === dialog.value) {
    close();
  }
}

// Lets the listing page call open() from outside this component.
defineExpose({ open });
</script>

<template>
  <dialog ref="dialog" class="lightbox" aria-label="Photo viewer" @keydown="onKeydown" @click="onClick">
    <figure v-if="current" class="frame">
      <img :src="photoUrl(current.filename)" :alt="`Photo ${index + 1} of ${title}`" />
      <figcaption v-if="hasSeveral">{{ index + 1 }} / {{ photos.length }}</figcaption>
    </figure>

    <button type="button" class="close" aria-label="Close" @click="close">✕</button>
    <template v-if="hasSeveral">
      <!-- SVG chevrons instead of the ‹ › characters: a character sits wherever its font puts it
           (these sit low), but a drawing is centered exactly. Same viewBox as the theme icon. -->
      <button type="button" class="arrow previous" aria-label="Previous photo" @click="showPrevious">
        <svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="15.5 5 8.5 12 15.5 19" /></svg>
      </button>
      <button type="button" class="arrow next" aria-label="Next photo" @click="showNext">
        <svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="8.5 5 15.5 12 8.5 19" /></svg>
      </button>
    </template>
  </dialog>
</template>

<style scoped>
/* The dialog fills the screen; the photo sits in the middle. */
.lightbox {
  width: 100vw;
  max-width: 100vw;
  height: 100vh;
  max-height: 100vh;
  padding: 0;
  border: none;
  background: transparent;
}

/* ::backdrop is the dimmed layer the browser puts behind a modal dialog. */
.lightbox::backdrop {
  background: rgb(0 0 0 / 0.85);
}

.frame {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  height: 100%;
  margin: 0;
  /* Keeps the photo clear of the arrow buttons at the sides. */
  padding: 3rem 4rem;
  pointer-events: none; /* clicks pass through the empty space to the dialog (and close it) */
}

.frame img {
  max-width: 100%;
  max-height: 100%;
  border-radius: var(--radius);
  object-fit: contain; /* the whole photo, never cropped */
  pointer-events: auto; /* but clicking the photo itself doesn't close it */
}

.frame figcaption {
  /* Pinned to the bottom of the screen instead of taking space under the photo.
     Otherwise it pushes the photo up, and the photo's middle no longer lines up
     with the arrows, which sit at exactly half the screen's height. */
  position: fixed;
  bottom: 1rem;
  left: 50%;
  translate: -50% 0;
  color: #fff;
  font-size: 0.9rem;
}

/* The buttons are round and see-through, so they work over any photo. */
.close,
.arrow {
  position: fixed;
  display: grid;
  place-items: center;
  border: none;
  border-radius: 50%;
  background: rgb(0 0 0 / 0.5);
  color: #fff;
  cursor: pointer;
}

.close:hover,
.arrow:hover {
  background: rgb(0 0 0 / 0.75);
}

.close {
  top: 1rem;
  right: 1rem;
  width: 2.5rem;
  height: 2.5rem;
  font-size: 1.2rem;
}

.arrow {
  top: 50%;
  translate: 0 -50%; /* centers it vertically on that line */
  width: 3rem;
  height: 3rem;
  padding: 0;
}

.arrow svg {
  width: 1.6rem;
  height: 1.6rem;
  fill: none;
  stroke: currentColor; /* the button's text color, white */
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.previous {
  left: 1rem;
}

.next {
  right: 1rem;
}
</style>
