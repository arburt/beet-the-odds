// Helpers shared by the pages with forms.

// The server's problems with each field, like { zip: ['Enter a 5-digit ZIP code'] }.
// <Field extends string = string> lets a page name its own fields:
//   FieldErrors<keyof ListingForm>   -> only the listing form's field names are allowed
// Partial<...> means any field may be missing (most have no error).
export type FieldErrors<Field extends string = string> = Partial<Record<Field, string[]>>;

// Fills a form from data the server sent. Only the form's own fields are copied, so
// extra data (like id or status) is ignored, and null becomes '', because inputs need
// strings. (A checkbox's true / false is copied as it is.)
//
// <Form extends object> makes this work for any form's type.
export function fillForm<Form extends object>(form: Form, data: object): void {
  // TypeScript can't know which keys "data" has, so we read it as a plain record.
  const source = data as Record<string, unknown>;

  // Object.keys gives plain strings; "as" tells TypeScript they're this form's field names.
  for (const key of Object.keys(form) as (keyof Form & string)[]) {
    if (key in source) {
      form[key] = (source[key] ?? '') as Form[typeof key];
    }
  }
}
