import { z } from 'zod';

// Looks up where an address is, using the US Census Bureau's free geocoder.
// It needs no key. We call it once when a listing is saved and store the result,
// so viewing and searching listings never call it.
const CENSUS_GEOCODER_URL = 'https://geocoding.geo.census.gov/geocoder/locations/address';

// Give up after this long. Saving a listing shouldn't hang because a service is slow.
const TIMEOUT_MS = 5000;

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface AddressParts {
  address: string;
  city: string;
  state: string;
  zip: string;
}

// The parts of the geocoder's answer we use. Its answer looks like this (trimmed):
//   { "result": { "addressMatches": [
//       { "matchedAddress": "115 S FRONT ST, MANKATO, MN, 56001",
//         "coordinates": { "x": -94.0025, "y": 44.1673 } }
//   ] } }
// x is the longitude and y is the latitude, like the axes on a graph.
// addressMatches is an empty list when the address isn't found.
//
// Data from another service is checked just like data from users: if they ever change
// their format, we want a clear "didn't match" instead of a crash or a wrong pin.
const censusResponseSchema = z.object({
  result: z.object({
    addressMatches: z.array(
      z.object({
        coordinates: z.object({ x: z.number(), y: z.number() }),
      })
    ),
  }),
});

export async function geocodeAddress(parts: AddressParts): Promise<Coordinates | null> {
  // URLSearchParams builds "?street=115+Front+St&city=..." and escapes spaces and symbols.
  const query = new URLSearchParams({
    street: parts.address,
    city: parts.city,
    state: parts.state,
    zip: parts.zip,
    benchmark: 'Public_AR_Current', // the Census's latest street data
    format: 'json',
  });

  try {
    // AbortSignal.timeout cancels the request if it takes longer than TIMEOUT_MS.
    const response = await fetch(`${CENSUS_GEOCODER_URL}?${query}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      console.warn(`Geocoder answered ${response.status}; using the ZIP code's center instead`);
      return null;
    }

    const parsed = censusResponseSchema.safeParse(await response.json());
    if (!parsed.success) {
      console.warn("Geocoder's answer wasn't in the expected shape; using the ZIP code's center instead");
      return null;
    }

    // The first match is the geocoder's best guess. No match means it couldn't find the address.
    const match = parsed.data.result.addressMatches[0];
    if (!match) {
      return null;
    }
    return { latitude: match.coordinates.y, longitude: match.coordinates.x };
  } catch (error) {
    // The network failed, the request timed out, or the answer wasn't JSON.
    console.warn('Geocoder request failed; using the ZIP code\'s center instead:', error);
    return null;
  }
}
