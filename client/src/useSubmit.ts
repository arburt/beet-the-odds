// The steps every form's submit goes through, written once:
//   1. clear the last attempt's errors and mark the form as working (to disable its button)
//   2. run the page's own request
//   3. if it fails, show the server's message and its per-field errors
//   4. mark the form as done, whatever happened
//
// A "composable" is a function that creates reactive state (refs) and hands it back.
// Each call makes fresh refs, so every page (and every component) gets its own copy.
//
// Use:
//   const { isWorking, errorMessage, fieldErrors, submit } = useSubmit<keyof ListingForm>();
//   async function saveListing() {
//     await submit(async () => {
//       await apiRequest(...);   // only what's special about this page
//       router.push(...);        // runs only if the request worked
//     });
//   }

import { ref, type Ref } from 'vue';
import { errorText, fieldErrorsFrom } from './api';
import type { FieldErrors } from './forms';

// <Field> is the form's field names, as in FieldErrors, so fieldErrors.zip is checked.
export function useSubmit<Field extends string = string>() {
  const isWorking = ref(false);
  const errorMessage = ref('');
  // "as Ref<...>": ref() can't tell how a generic type like FieldErrors<Field> looks
  // once unwrapped, so we tell it the plain type we mean.
  const fieldErrors = ref({}) as Ref<FieldErrors<Field>>;

  async function submit(action: () => Promise<void>): Promise<void> {
    errorMessage.value = '';
    fieldErrors.value = {};
    isWorking.value = true;

    try {
      await action();
    } catch (error) {
      errorMessage.value = errorText(error);
      // The server only sends names of fields it checked, which are this form's fields.
      fieldErrors.value = fieldErrorsFrom(error) as FieldErrors<Field>;
    } finally {
      isWorking.value = false;
    }
  }

  return { isWorking, errorMessage, fieldErrors, submit };
}
