import type { Listing } from './listings';

// One pin on the map. Listings at the same address (or, when an address couldn't be
// found, in the same ZIP code) land on exactly the same spot. Instead of stacking
// pins on top of each other (where only the top one could be clicked), each spot
// gets one pin that holds all of its listings.
export interface Pin {
  latitude: number;
  longitude: number;
  listings: Listing[];
}

// Turns a list of listings into pins: one pin per location.
// Listings without a location (latitude is null) are left off the map.
export function groupIntoPins(listings: Listing[]): Pin[] {
  const pins = new Map<string, Pin>();

  for (const listing of listings) {
    if (listing.latitude === null || listing.longitude === null) {
      continue; // no known location, so leave it off the map
    }

    const key = `${listing.latitude},${listing.longitude}`;
    let pin = pins.get(key);
    if (!pin) {
      pin = { latitude: listing.latitude, longitude: listing.longitude, listings: [] };
      pins.set(key, pin);
    }
    pin.listings.push(listing);
  }

  return Array.from(pins.values());
}
