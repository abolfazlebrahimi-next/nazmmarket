// Business coverage approved by the user: the enclosed area between all eight
// endpoints of the four supplied routes, NOT the roads/routes or a city radius.
// Coordinates are [latitude, longitude]. See docs/delivery-coverage.md for sources.
export const SERVICE_POINTS = [
  [36.0005784, 50.6195419],
  [35.9407996, 50.5995718],
  [35.9792581, 50.5912177],
  [35.9468846, 50.6176536],
  [35.964347, 50.6175012],
  [35.9671681, 50.5868731],
  [35.9738909, 50.5910585],
  [35.9443131, 50.5955496],
];

// Convex outer envelope of SERVICE_POINTS, ordered around the boundary.
// The other two supplied points are inside this envelope. No radius/buffer.
export const SERVICE_POLYGON = [
  [35.9671681, 50.5868731],
  [35.9443131, 50.5955496],
  [35.9407996, 50.5995718],
  [35.9468846, 50.6176536],
  [36.0005784, 50.6195419],
  [35.9792581, 50.5912177],
];

function coordinate(value, max) {
  if ((typeof value !== "number" && typeof value !== "string") ||
      (typeof value === "string" && !value.trim())) return null;
  const n = Number(value);
  return Number.isFinite(n) && Math.abs(n) <= max ? n : null;
}

export function serviceCity(lat, lng) {
  const y = coordinate(lat, 90), x = coordinate(lng, 180);
  if (y === null || x === null) return null;
  let inside = false;
  for (let i = 0, j = SERVICE_POLYGON.length - 1; i < SERVICE_POLYGON.length; j = i++) {
    const [ay, ax] = SERVICE_POLYGON[j];
    const [by, bx] = SERVICE_POLYGON[i];
    // Include boundary points; numerical tolerance is sub-millimetre, not a buffer.
    const cross = (x - ax) * (by - ay) - (y - ay) * (bx - ax);
    if (Math.abs(cross) <= 1e-12 &&
        x >= Math.min(ax, bx) - 1e-12 && x <= Math.max(ax, bx) + 1e-12 &&
        y >= Math.min(ay, by) - 1e-12 && y <= Math.max(ay, by) + 1e-12)
      return "نظرآباد";
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax)
      inside = !inside;
  }
  return inside ? "نظرآباد" : null;
}

export function addressInServiceArea(address) {
  // Map coordinates alone decide coverage. A typed city/address cannot extend it.
  return !!address && serviceCity(address.lat, address.lng) !== null;
}
