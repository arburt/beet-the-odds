<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { MAX_PHOTOS, MAX_PHOTO_MB, PHOTO_TYPES, photoUrl, type NewPhoto, type Photo } from '../listings';

// The photos part of the listing form. Nothing is uploaded or deleted here: the form
// does that when it's saved, so leaving the page without saving changes nothing.
//
// defineModel makes a two-way binding with the parent, used like
//   <PhotoPicker v-model:kept="keptPhotos" v-model:added="addedPhotos" />
// Assigning kept.value = [...] here updates the parent's keptPhotos.
//   kept:  photos already saved on the server that are staying
//   added: photos picked on this page, to upload on save
const kept = defineModel<Photo[]>('kept', { required: true });
const added = defineModel<NewPhoto[]>('added', { required: true });

const errorMessage = ref('');
const spaceLeft = computed(() => MAX_PHOTOS - kept.value.length - added.value.length);

// Runs when files are picked. "multiple" on the input allows several at once.
function addFiles(event: Event) {
  const input = event.target as HTMLInputElement;
  // input.files is a FileList, which isn't a real array. Array.from makes it one.
  const files = Array.from(input.files ?? []);
  input.value = ''; // clear the picker, so picking the same file again still works

  const problems: string[] = [];
  const accepted: NewPhoto[] = [];

  for (const file of files) {
    if (!PHOTO_TYPES.includes(file.type)) {
      problems.push(`${file.name} isn't a JPEG, PNG or WebP image.`);
    } else if (file.size > MAX_PHOTO_MB * 1024 * 1024) {
      problems.push(`${file.name} is larger than ${MAX_PHOTO_MB} MB.`);
    } else if (accepted.length >= spaceLeft.value) {
      problems.push(`A listing can have at most ${MAX_PHOTOS} photos, so ${file.name} was left out.`);
    } else {
      // createObjectURL gives the file a temporary address, so <img> can show it right away.
      accepted.push({ file, previewUrl: URL.createObjectURL(file) });
    }
  }

  added.value = [...added.value, ...accepted];
  errorMessage.value = problems.join(' ');
}

function removeKept(photoId: number) {
  kept.value = kept.value.filter((photo) => photo.id !== photoId);
}

function removeAdded(index: number) {
  const removed = added.value[index];
  added.value = added.value.filter((_photo, i) => i !== index);
  // A temporary address holds on to the file in memory until it's released.
  if (removed) {
    URL.revokeObjectURL(removed.previewUrl);
  }
}

// Release every temporary address when the form goes away.
onBeforeUnmount(() => {
  for (const photo of added.value) {
    URL.revokeObjectURL(photo.previewUrl);
  }
});
</script>

<template>
  <fieldset class="photo-picker">
    <legend>Photos (optional)</legend>

    <div v-if="kept.length || added.length" class="thumbs">
      <figure v-for="(photo, photoIndex) in kept" :key="`saved-${photo.id}`" class="thumb">
        <img :src="photoUrl(photo.filename)" :alt="`Photo ${photoIndex + 1}`" />
        <button type="button" class="remove" :aria-label="`Remove photo ${photoIndex + 1}`" @click="removeKept(photo.id)">
          ✕
        </button>
      </figure>
      <figure v-for="(photo, photoIndex) in added" :key="photo.previewUrl" class="thumb">
        <img :src="photo.previewUrl" :alt="`New photo: ${photo.file.name}`" />
        <span class="badge">New</span>
        <button type="button" class="remove" :aria-label="`Remove ${photo.file.name}`" @click="removeAdded(photoIndex)">
          ✕
        </button>
      </figure>
    </div>

    <div v-if="spaceLeft > 0" class="add-photo">
      <label class="button button-secondary">
        Add photos
        <!-- The real file picker is invisible but still reachable with the Tab key.
             Clicking the label (or pressing Enter/Space on it) opens it. -->
        <input name="photo" type="file" :accept="PHOTO_TYPES.join(',')" multiple class="file-input" @change="addFiles" />
      </label>
      <span class="hint">JPEG, PNG or WebP, up to {{ MAX_PHOTO_MB }} MB each. {{ MAX_PHOTOS }} photos at most.</span>
    </div>

    <p v-if="errorMessage" class="form-error">{{ errorMessage }}</p>
  </fieldset>
</template>

<style scoped>
.photo-picker {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

legend {
  font-weight: bold;
}

.thumbs {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
  gap: 0.5rem;
}

/* position: relative lets the remove button and badge sit in the photo's corners. */
.thumb {
  position: relative;
  margin: 0;
}

.thumb img {
  display: block;
  width: 100%;
  aspect-ratio: 1;
  border-radius: var(--radius);
  object-fit: cover;
}

.remove {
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

/* Marks photos that will be uploaded when the form is saved. */
.badge {
  position: absolute;
  bottom: 0.3rem;
  left: 0.3rem;
  padding: 0 0.4rem;
  border-radius: var(--radius);
  background: var(--color-surface);
  font-size: 0.8rem;
}

.add-photo {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}

/* The shared .form style turns labels into bold columns. This one is a button. */
.add-photo .button {
  display: inline-block;
  font-weight: normal;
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
</style>
