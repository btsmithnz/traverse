import { CoverageRaster, enclosedArea } from './coverage';
import { LatLng, makeProjector, simplifyIndices, XY } from './geo';
import { minAreaRect } from './shapes';
import { TrackBuilder, TrackFilterOptions, TrackPoint } from './track';

export type RouteAnalysis = {
  runs: LatLng[][];
  distanceM: number;
  /** Time spent moving, ms — the honest basis for average speed. */
  movingMs: number;
  maxSpeedMs: number;
  coveredM2: number;
  appliedM2: number;
  overlap: number;
  enclosedM2: number;
  box: { corners: LatLng[]; lengthM: number; widthM: number; areaM2: number } | null;
  /** Simplified runs for thumbnails, [lat, lon] tuples. */
  preview: [number, number][][];
};

export function analyzeTrack(points: TrackPoint[], swathM: number, filter: TrackFilterOptions): RouteAnalysis {
  const empty: RouteAnalysis = {
    runs: [],
    distanceM: 0,
    movingMs: 0,
    maxSpeedMs: 0,
    coveredM2: 0,
    appliedM2: 0,
    overlap: 0,
    enclosedM2: 0,
    box: null,
    preview: [],
  };
  if (!points.length) return empty;

  const proj = makeProjector({ latitude: points[0].lat, longitude: points[0].lon });
  const tb = new TrackBuilder(filter);
  const raster = new CoverageRaster(swathM);
  for (const p of points) {
    const step = tb.push(p);
    if (step) {
      raster.addSegment(
        proj.toXY({ latitude: step.from.lat, longitude: step.from.lon }),
        proj.toXY({ latitude: step.to.lat, longitude: step.to.lon }),
      );
    }
  }

  const runsXY: XY[][] = tb.runs.map((run) => run.map((p) => proj.toXY({ latitude: p.lat, longitude: p.lon })));
  const allXY = runsXY.flat();
  const box = allXY.length >= 2 ? minAreaRect(allXY) : null;

  // Preview: simplify to ~1–2% of the route's extent.
  const extent = box ? Math.max(box.length, 1) : 1;
  const preview = runsXY
    .map((run, i) => simplifyIndices(run, extent * 0.01).map((k) => {
      const p = tb.runs[i][k];
      return [Number(p.lat.toFixed(6)), Number(p.lon.toFixed(6))] as [number, number];
    }))
    .filter((r) => r.length > 0);

  return {
    runs: tb.runs.map((run) => run.map((p) => ({ latitude: p.lat, longitude: p.lon }))),
    distanceM: tb.distance,
    movingMs: tb.movingMs,
    maxSpeedMs: tb.maxSpeed,
    coveredM2: raster.coveredM2,
    appliedM2: raster.appliedM2,
    overlap: raster.overlap,
    // Can't exceed the tightest rectangle around the route; clamp raster error.
    enclosedM2: box ? Math.min(enclosedArea(allXY, swathM), box.area) : enclosedArea(allXY, swathM),
    box: box
      ? {
          corners: box.corners.map((c) => proj.toLatLng(c)),
          lengthM: box.length,
          widthM: box.width,
          areaM2: box.area,
        }
      : null,
    preview,
  };
}
