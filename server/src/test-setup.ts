import { vi } from 'vitest';

// Tests must never call the real Census geocoder: they'd be slow, they'd fail
// without internet, and every test run would send real requests to a free service.
//
// vi.mock swaps out a whole module. Any code that imports geocode.ts during tests
// (like the listing routes) gets this fake instead. By default the fake finds
// nothing, so listings fall back to their ZIP code's center, as they did before.
// A test can make it "find" an address with vi.mocked(geocodeAddress).mockResolvedValueOnce(...).
vi.mock('./geocode.ts', () => ({
  geocodeAddress: vi.fn(async () => null),
}));
