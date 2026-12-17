/**
 * Small, dependency-free geodesy helpers.
 *
 * Everything Traverse measures is "lawn sized" (metres to a few kilometres),
 * so a local equirectangular projection centred on the route is accurate to
 * well under 0.1% and keeps the area maths simple planar geometry.
 */

export type LatLng = { latitude: number; longitude: number };
export type XY = { x: number; y: number };

/** Mean Earth radius (IUGG), metres. */
export const EARTH_RADIUS_M = 6371008.8;
const DEG = Math.PI / 180;

/** Great-circle distance in metres. */
export function haversine(a: LatLng, b: LatLng): number {
  const dLat = (b.latitude - a.latitude) * DEG;
  const dLon = (b.longitude - a.longitude) * DEG;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.latitude * DEG) * Math.cos(b.latitude * DEG) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(s)));
}

export type Projector = {
  origin: LatLng;
  toXY(p: LatLng): XY;
  toLatLng(p: XY): LatLng;
};

/** Local tangent-plane projection (x = east, y = north, metres). */
export function makeProjector(origin: LatLng): Projector {
  const kx = EARTH_RADIUS_M * DEG * Math.cos(origin.latitude * DEG);
  const ky = EARTH_RADIUS_M * DEG;
  return {
    origin,
    toXY: (p) => ({
      x: (p.longitude - origin.longitude) * kx,
      y: (p.latitude - origin.latitude) * ky,
    }),
    toLatLng: (p) => ({
      latitude: origin.latitude + p.y / ky,
      longitude: origin.longitude + p.x / kx,
    }),
  };
}

/** Ramer–Douglas–Peucker simplification on projected points. Returns kept indices. */
export function simplifyIndices(points: XY[], tolerance: number): number[] {
  const n = points.length;
  if (n <= 2) return points.map((_, i) => i);
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  const tol2 = tolerance * tolerance;
  while (stack.length) {
    const [s, e] = stack.pop()!;
    const a = points[s];
    const b = points[e];
    let maxD = -1;
    let idx = -1;
    for (let i = s + 1; i < e; i++) {
      const d = segDist2(points[i].x, points[i].y, a.x, a.y, b.x, b.y);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (idx !== -1 && maxD > tol2) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(i);
  return out;
}

/** Squared distance from point P to segment AB. */
export function segDist2(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const cx = ax + t * dx - px;
  const cy = ay + t * dy - py;
  return cx * cx + cy * cy;
}

/** Compass heading to 16-wind label. */
export function compassLabel(deg: number): string {
  const names = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return names[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}
