<script setup lang="ts">
// Shows the server's first problem with one form field, or nothing if there is none.
//   <FieldError :messages="fieldErrors.zip" />
// messages is optional ("?"), since most fields have no error.
defineProps<{ messages?: string[] }>();
</script>

<template>
  <p v-if="messages?.length" class="field-error">{{ messages[0] }}</p>
</template>
