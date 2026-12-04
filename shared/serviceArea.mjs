// Operational delivery coverage, not administrative city boundaries.
export const SERVICE_CENTERS = [
  ["نظرآباد", 35.9548, 50.6042],
  ["آبیک", 36.0396, 50.5292],
  ["هشتگرد", 35.9925, 50.6806],
];
export const SERVICE_RADIUS_KM = 12;
export function serviceCity(lat, lng) {
  if (lat === null || lat === undefined || lat === "" || lng === null || lng === undefined || lng === "") return null;
  const la = Number(lat), ln = Number(lng);
  if (!Number.isFinite(la) || !Number.isFinite(ln) || Math.abs(la) > 90 || Math.abs(ln) > 180) return null;
  let result = null, nearest = SERVICE_RADIUS_KM;
  for (const [city, clat, clng] of SERVICE_CENTERS) {
    const km = Math.hypot((la - clat) * 111, (ln - clng) * 111 * Math.cos(la * Math.PI / 180));
    if (km <= nearest) { result = city; nearest = km; }
  }
  return result;
}
export function addressInServiceArea(address) {
  if (!address) return false;
  const city = String(address.city ?? "").trim();
  if (city && !SERVICE_CENTERS.some(([name]) => name === city)) return false;
  // A city name in free text must never override an outside/missing map pin.
  return serviceCity(address.lat, address.lng) !== null;
}
