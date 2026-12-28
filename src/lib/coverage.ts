import { segDist2, XY } from './geo';

/**
 * Swath coverage: the ground actually passed over by a boom/spray of a given
 * width, with overlapping passes counted once.
 *
 * We rasterise every path segment as a "capsule" (a line with round ends, as
 * wide as the swath) onto a sparse grid of small cells, then count cells. This
 * is robust to any path shape — back-and-forth stripes, loops, overlaps,
 * GPS noise — where polygon buffering/union gets fragile and slow on a phone.
 *
 * Cell size scales with the swath (≈1/10th) so precision is consistent from a
 * 0.5 m hand boom to a 6 m ride-on.
 */
const TILE_SHIFT = 6; // 64 × 64 cells per tile
const TILE = 1 << TILE_SHIFT;
const TILE_MASK = TILE - 1;
const TILE_OFFSET = 1 << 15;

export function cellSizeForSwath(swathM: number) {
  return Math.min(0.5, Math.max(0.05, swathM / 10));
}

export class CoverageRaster {
  readonly cell: number;
  readonly radius: number;
  private tiles = new Map<number, Uint8Array>();
  /** Number of painted cells. */
  count = 0;
  /** Sum of segment lengths × swath, i.e. area sprayed including overlaps. */
  appliedM2 = 0;

  constructor(readonly swathM: number) {
    this.cell = cellSizeForSwath(swathM);
    this.radius = swathM / 2;
  }

  get coveredM2() {
    return this.count * this.cell * this.cell;
  }

  /** Fraction of applied area that was sprayed more than once. */
  get overlap() {
    if (this.appliedM2 <= 0) return 0;
    return Math.max(0, 1 - this.coveredM2 / this.appliedM2);
  }

  private mark(ix: number, iy: number) {
    const key = ((ix >> TILE_SHIFT) + TILE_OFFSET) * 65536 + ((iy >> TILE_SHIFT) + TILE_OFFSET);
    let tile = this.tiles.get(key);
    if (!tile) {
      tile = new Uint8Array(TILE * TILE);
      this.tiles.set(key, tile);
    }
    const i = ((iy & TILE_MASK) << TILE_SHIFT) | (ix & TILE_MASK);
    if (tile[i] === 0) {
      tile[i] = 1;
      this.count++;
    }
  }

  /** Paint one segment (metres, projected). */
  addSegment(a: XY, b: XY) {
    const r = this.radius;
    const c = this.cell;
    const r2 = r * r;
    const y0 = Math.floor((Math.min(a.y, b.y) - r) / c);
    const y1 = Math.floor((Math.max(a.y, b.y) + r) / c);
    const dy = b.y - a.y;
    for (let iy = y0; iy <= y1; iy++) {
      const cy = (iy + 0.5) * c;
      // Only visit the part of this row near the line. Scanning the whole
      // bounding box of a long diagonal step can freeze the app.
      let ta = 0;
      let tb = 1;
      if (dy !== 0) {
        const t1 = (cy - r - a.y) / dy;
        const t2 = (cy + r - a.y) / dy;
        ta = Math.max(0, Math.min(t1, t2));
        tb = Math.min(1, Math.max(t1, t2));
        if (ta > tb) continue;
      }
      const xa = a.x + (b.x - a.x) * ta;
      const xb = a.x + (b.x - a.x) * tb;
      const x0 = Math.floor((Math.min(xa, xb) - r) / c);
      const x1 = Math.floor((Math.max(xa, xb) + r) / c);
      for (let ix = x0; ix <= x1; ix++) {
        const cx = (ix + 0.5) * c;
        if (segDist2(cx, cy, a.x, a.y, b.x, b.y) <= r2) this.mark(ix, iy);
      }
    }
    this.appliedM2 += Math.hypot(b.x - a.x, b.y - a.y) * this.swathM;
  }
}

/**
 * Area enclosed by the route: the job's outline at the path centre-line, with
 * everything inside filled in.
 *
 * - Walk (or spray) the edge of a lawn → the lawn's area, concave shapes
 *   included.
 * - Spray it in stripes → the whole block, not just a comb. Neighbouring
 *   passes are joined when they're no further apart than about the swath width.
 *
 * Implementation (a morphological "closing" on a raster): paint the closed
 * path with a radius of ~half a swath so adjacent passes merge, flood-fill the
 * outside from the border, then shrink the filled shape back by the same
 * radius so the result sits on the centre-line again.
 */
export function enclosedArea(points: XY[], swathM = 0, maxCells = 3_000_000): number {
  if (points.length < 3) return 0;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const w = maxX - minX;
  const h = maxY - minY;
  if (w <= 0 || h <= 0) return 0;

  // A little over half a swath, so passes with slight GPS wander still join.
  const joinR = swathM > 0 ? swathM * 0.6 : 0;
  const cell = Math.max(0.1, Math.sqrt(((w + 2 * joinR) * (h + 2 * joinR)) / maxCells));
  // Walls must also be thick enough that a 4-connected flood can't squeeze
  // through a diagonal gap.
  const wallR = Math.max(joinR, cell * 0.75);
  const pad = Math.ceil(wallR / cell) + 2;
  const nx = Math.ceil(w / cell) + pad * 2 + 1;
  const ny = Math.ceil(h / cell) + pad * 2 + 1;
  const n = nx * ny;
  const grid = new Uint8Array(n); // 0 = unknown, 1 = wall, 2 = outside
  const ox = minX - pad * cell;
  const oy = minY - pad * cell;

  const wallR2 = wallR * wallR;
  const paint = (a: XY, b: XY) => {
    const x0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - wallR - ox) / cell));
    const x1 = Math.min(nx - 1, Math.floor((Math.max(a.x, b.x) + wallR - ox) / cell));
    const y0 = Math.max(0, Math.floor((Math.min(a.y, b.y) - wallR - oy) / cell));
    const y1 = Math.min(ny - 1, Math.floor((Math.max(a.y, b.y) + wallR - oy) / cell));
    for (let iy = y0; iy <= y1; iy++) {
      const cy = oy + (iy + 0.5) * cell;
      for (let ix = x0; ix <= x1; ix++) {
        const cx = ox + (ix + 0.5) * cell;
        if (segDist2(cx, cy, a.x, a.y, b.x, b.y) <= wallR2) grid[iy * nx + ix] = 1;
      }
    }
  };
  for (let i = 1; i < points.length; i++) paint(points[i - 1], points[i]);
  paint(points[points.length - 1], points[0]);

  // Flood fill outside from the border.
  const stack = new Int32Array(n);
  let sp = 0;
  const push = (i: number) => {
    if (grid[i] === 0) {
      grid[i] = 2;
      stack[sp++] = i;
    }
  };
  for (let x = 0; x < nx; x++) {
    push(x);
    push((ny - 1) * nx + x);
  }
  for (let y = 0; y < ny; y++) {
    push(y * nx);
    push(y * nx + nx - 1);
  }
  while (sp > 0) {
    const i = stack[--sp];
    const x = i % nx;
    if (x > 0) push(i - 1);
    if (x < nx - 1) push(i + 1);
    if (i >= nx) push(i - nx);
    if (i < (ny - 1) * nx) push(i + nx);
  }

  // Shrink back by wallR: keep cells further than wallR from the outside.
  // Two-pass 3-4 chamfer distance transform (≈ Euclidean, in thirds of a cell).
  const BIG = 1 << 30;
  const dist = stack; // reuse the buffer
  for (let i = 0; i < n; i++) dist[i] = grid[i] === 2 ? 0 : BIG;
  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) {
      const i = y * nx + x;
      let d = dist[i];
      if (d === 0) continue;
      if (x > 0) d = Math.min(d, dist[i - 1] + 3);
      if (y > 0) {
        d = Math.min(d, dist[i - nx] + 3);
        if (x > 0) d = Math.min(d, dist[i - nx - 1] + 4);
        if (x < nx - 1) d = Math.min(d, dist[i - nx + 1] + 4);
      }
      dist[i] = d;
    }
  }
  const limit = (wallR / cell) * 3;
  let inside = 0;
  for (let y = ny - 1; y >= 0; y--) {
    for (let x = nx - 1; x >= 0; x--) {
      const i = y * nx + x;
      let d = dist[i];
      if (d !== 0) {
        if (x < nx - 1) d = Math.min(d, dist[i + 1] + 3);
        if (y < ny - 1) {
          d = Math.min(d, dist[i + nx] + 3);
          if (x < nx - 1) d = Math.min(d, dist[i + nx + 1] + 4);
          if (x > 0) d = Math.min(d, dist[i + nx - 1] + 4);
        }
        dist[i] = d;
      }
      // Distances are to outside cell centres; +1.5 (half a cell) puts the
      // boundary on the cell edge.
      if (d - 1.5 >= limit) inside++;
    }
  }
  return inside * cell * cell;
}
