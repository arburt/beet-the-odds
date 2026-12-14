import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type * as GeocodeModule from './geocode.ts';

// test-setup.ts replaces geocode.ts with a fake for every test. Here we want the
// REAL code, so we ask for the actual module. Instead, the network is faked:
// vi.spyOn(globalThis, 'fetch') makes fetch() return whatever answer each test sets up.
const { geocodeAddress } = await vi.importActual<typeof GeocodeModule>('./geocode.ts');

const address = { address: '115 Front St', city: 'Mankato', state: 'MN', zip: '56001' };

// Makes the next fetch() answer with this JSON body and status.
function fakeAnswer(body: unknown, status = 200) {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

beforeEach(() => {
  // geocode.ts warns when a lookup fails. Hide those messages so the test output stays readable.
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  // Put the real fetch and console.warn back after each test.
  vi.restoreAllMocks();
});

describe('geocodeAddress', () => {
  test('returns the first match, turning x/y into longitude/latitude', async () => {
    fakeAnswer({
      result: {
        addressMatches: [
          { matchedAddress: '115 S FRONT ST, MANKATO, MN, 56001', coordinates: { x: -94.0025, y: 44.1673 } },
        ],
      },
    });
    expect(await geocodeAddress(address)).toEqual({ latitude: 44.1673, longitude: -94.0025 });
  });

  test('sends the address parts to the geocoder', async () => {
    fakeAnswer({ result: { addressMatches: [] } });
    await geocodeAddress(address);

    const url = new URL(vi.mocked(fetch).mock.calls[0][0] as string);
    expect(url.searchParams.get('street')).toBe('115 Front St');
    expect(url.searchParams.get('zip')).toBe('56001');
  });

  test('returns null when the address is not found', async () => {
    fakeAnswer({ result: { addressMatches: [] } });
    expect(await geocodeAddress(address)).toBeNull();
  });

  test('returns null when the answer has an unexpected shape', async () => {
    // Coordinates as text instead of numbers. Without a schema check, these would
    // be stored as a broken location instead of being rejected.
    fakeAnswer({ result: { addressMatches: [{ coordinates: { x: 'west', y: 'north' } }] } });
    expect(await geocodeAddress(address)).toBeNull();
  });

  test('returns null when the service answers with an error', async () => {
    fakeAnswer({ error: 'Service unavailable' }, 503);
    expect(await geocodeAddress(address)).toBeNull();
  });

  test('returns null when the network fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('fetch failed'));
    expect(await geocodeAddress(address)).toBeNull();
  });
});
