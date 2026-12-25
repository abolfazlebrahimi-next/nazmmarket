// Checkout and dispatch coverage: matches the customer map (10 km).
// Pricing still uses the original polygon in shared/deliveryTariff.mjs.
export const COVERAGE_CENTER = { lat: 35.967, lng: 50.604 };
export const COVERAGE_RADIUS_METERS = 10_000;

function coordinate(value, limit) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !value.trim()) return null;
  const n = Number(value);
  return Number.isFinite(n) && Math.abs(n) <= limit ? n : null;
}

export function addressInServiceArea(address) {
  if (!address) return false;
  const lat = coordinate(address.lat, 90);
  const lng = coordinate(address.lng, 180);
  if (lat === null || lng === null) return false;
  const radians = (degrees) => degrees * Math.PI / 180;
  const dLat = radians(lat - COVERAGE_CENTER.lat);
  const dLng = radians(lng - COVERAGE_CENTER.lng);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(COVERAGE_CENTER.lat)) * Math.cos(radians(lat)) * Math.sin(dLng / 2) ** 2;
  const distance = 2 * 6371000 * Math.asin(Math.sqrt(Math.min(1, a)));
  return distance <= COVERAGE_RADIUS_METERS + 1e-6;
}

export function serviceCity(lat,lng) {
  return addressInServiceArea({lat,lng}) ? "نظرآباد" : null;
}
