// One way to talk to our server, used by every page.
//
// Before this, each page wrote out the same steps: set the JSON header, stringify the body,
// check response.ok, read data.error and data.fields, and catch network failures.
// apiRequest does all of that. It returns the data on success, and THROWS an ApiError
// on any failure, so a page only needs one try / catch.

import type { FieldErrors } from './forms';

// An error from talking to the server, carrying what the server said about it.
// "extends Error" makes it a real error (it has a message, and can be thrown and caught),
// with two extra properties of our own.
export class ApiError extends Error {
  // The HTTP status, like 404 or 409. 0 means the server couldn't be reached at all.
  readonly status: number;
  // Problems with individual form fields, like { zip: ['Enter a 5-digit ZIP code'] }.
  readonly fields: FieldErrors;

  constructor(message: string, status: number, fields: FieldErrors = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  // Sent as JSON. Or a FormData, for uploading files.
  body?: unknown;
}

// <T> is the type of data this request gives back, chosen by the caller:
//   const listing = await apiRequest<Listing>('/api/listings/7');
// "= void" is the default, for requests that send back nothing (like a 204).
//
// One honest limit: TypeScript can't check what the server REALLY sends. "as T" below
// is a promise we make. (The server checks the data it receives with Zod; checking what
// we receive the same way would need the schemas on both sides.)
export async function apiRequest<T = void>(url: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body } = options;
  const init: RequestInit = { method };

  if (body instanceof FormData) {
    // The browser sets the right Content-Type for files itself, so we don't.
    init.body = body;
  } else if (body !== undefined) {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    // fetch only throws when there's no answer at all: offline, server down, and so on.
    throw new ApiError('Could not reach the server. Please try again.', 0);
  }

  // 204 means "done, nothing to send back", so there's no JSON to read.
  if (response.status === 204) {
    return undefined as T;
  }

  // .catch(() => null): if the body isn't JSON (rare), carry on with nothing instead of crashing.
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiError(data?.error ?? 'Something went wrong. Please try again.', response.status, data?.fields ?? {});
  }
  return data as T;
}

// The words to show for a caught error. Code inside a try block can throw other kinds
// of error too (catch gives us "unknown"), so check before reading ApiError's message.
export function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
}

// The field errors from a caught error, or none.
export function fieldErrorsFrom(error: unknown): FieldErrors {
  return error instanceof ApiError ? error.fields : {};
}
