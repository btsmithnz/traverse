import { XY } from './geo';

const cross = (o: XY, a: XY, b: XY) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

/** Andrew's monotone chain. Returns hull in counter-clockwise order. */
export function convexHull(points: XY[]): XY[] {
  if (points.length < 3) return points.slice();
  const pts = points.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  const lower: XY[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: XY[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

export function polygonArea(poly: XY[]): number {
  let s = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    s += (poly[j].x + poly[i].x) * (poly[j].y - poly[i].y);
  }
  return Math.abs(s) / 2;
}

export type BoxResult = {
  corners: XY[];
  /** Longer side, metres. */
  length: number;
  /** Shorter side, metres. */
  width: number;
  area: number;
};

/**
 * Smallest rectangle (any rotation) containing all points. A lawn is rarely
 * aligned to north, so this is far tighter than a lat/long box. One of its
 * sides is always collinear with a convex hull edge.
 */
export function minAreaRect(points: XY[]): BoxResult | null {
  const hull = convexHull(points);
  if (hull.length < 2) return null;
  if (hull.length === 2) {
    const len = Math.hypot(hull[1].x - hull[0].x, hull[1].y - hull[0].y);
    return { corners: [hull[0], hull[1], hull[1], hull[0]], length: len, width: 0, area: 0 };
  }
  let best: BoxResult | null = null;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i];
    const b = hull[(i + 1) % hull.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len === 0) continue;
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    // Perpendicular
    const vx = -uy;
    const vy = ux;
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (const p of hull) {
      const u = p.x * ux + p.y * uy;
      const v = p.x * vx + p.y * vy;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    const area = (maxU - minU) * (maxV - minV);
    if (!best || area < best.area) {
      const at = (u: number, v: number): XY => ({ x: u * ux + v * vx, y: u * uy + v * vy });
      const s1 = maxU - minU;
      const s2 = maxV - minV;
      best = {
        corners: [at(minU, minV), at(maxU, minV), at(maxU, maxV), at(minU, maxV)],
        length: Math.max(s1, s2),
        width: Math.min(s1, s2),
        area,
      };
    }
  }
  return best;
}
