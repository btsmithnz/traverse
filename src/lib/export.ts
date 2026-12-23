import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import type { RouteRow } from '@/db';

import type { RouteAnalysis } from './analyze';
import type { TrackPoint } from './track';

export type ExportFormat = 'gpx' | 'csv' | 'geojson';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function routeTitle(r: Pick<RouteRow, 'name' | 'started_at'>) {
  if (r.name) return r.name;
  const d = new Date(r.started_at);
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) +
    ', ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function toGpx(r: RouteRow, points: TrackPoint[]): string {
  const segs = new Map<number, TrackPoint[]>();
  for (const p of points) {
    if (!segs.has(p.seg)) segs.set(p.seg, []);
    segs.get(p.seg)!.push(p);
  }
  const trksegs = [...segs.values()]
    .map(
      (seg) =>
        `    <trkseg>\n${seg
          .map(
            (p) =>
              `      <trkpt lat="${p.lat.toFixed(7)}" lon="${p.lon.toFixed(7)}">${p.alt != null ? `<ele>${p.alt.toFixed(1)}</ele>` : ''}<time>${new Date(p.t).toISOString()}</time>${
                p.speed != null ? `<extensions><speed>${p.speed.toFixed(2)}</speed></extensions>` : ''
              }</trkpt>`,
          )
          .join('\n')}\n    </trkseg>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Traverse" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${esc(routeTitle(r))}</name><time>${new Date(r.started_at).toISOString()}</time></metadata>
  <trk>
    <name>${esc(routeTitle(r))}</name>
${trksegs}
  </trk>
</gpx>
`;
}

export function toCsv(points: TrackPoint[]): string {
  const rows = ['time_iso,epoch_ms,latitude,longitude,accuracy_m,speed_ms,speed_kmh,heading_deg,altitude_m,segment'];
  for (const p of points) {
    rows.push(
      [
        new Date(p.t).toISOString(),
        p.t,
        p.lat.toFixed(7),
        p.lon.toFixed(7),
        p.acc?.toFixed(1) ?? '',
        p.speed?.toFixed(3) ?? '',
        p.speed != null ? (p.speed * 3.6).toFixed(2) : '',
        p.heading?.toFixed(0) ?? '',
        p.alt?.toFixed(1) ?? '',
        p.seg,
      ].join(','),
    );
  }
  return rows.join('\n') + '\n';
}

export function toGeoJson(r: RouteRow, a: RouteAnalysis): string {
  const features: object[] = [
    {
      type: 'Feature',
      properties: {
        name: routeTitle(r),
        started: new Date(r.started_at).toISOString(),
        distance_m: Math.round(a.distanceM * 10) / 10,
        ...(r.measure_area
          ? {
              swath_m: r.swath_m,
              swath_area_m2: Math.round(a.coveredM2),
              applied_area_m2: Math.round(a.appliedM2),
              enclosed_area_m2: Math.round(a.enclosedM2),
              box_area_m2: a.box ? Math.round(a.box.areaM2) : null,
              rate_l_ha: r.rate_l_ha,
              volume_l: r.volume_l,
            }
          : null),
      },
      geometry: {
        type: 'MultiLineString',
        coordinates: a.runs.map((run) => run.map((p) => [Number(p.longitude.toFixed(7)), Number(p.latitude.toFixed(7))])),
      },
    },
  ];
  if (r.measure_area && a.box) {
    const ring = [...a.box.corners, a.box.corners[0]].map((p) => [Number(p.longitude.toFixed(7)), Number(p.latitude.toFixed(7))]);
    features.push({ type: 'Feature', properties: { kind: 'bounding_box', area_m2: Math.round(a.box.areaM2) }, geometry: { type: 'Polygon', coordinates: [ring] } });
  }
  return JSON.stringify({ type: 'FeatureCollection', features }, null, 1);
}

export async function shareRoute(format: ExportFormat, r: RouteRow, points: TrackPoint[], a: RouteAnalysis) {
  const base = routeTitle(r).replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-').slice(0, 48) || `route-${r.id}`;
  const content = format === 'gpx' ? toGpx(r, points) : format === 'csv' ? toCsv(points) : toGeoJson(r, a);
  const mime = format === 'gpx' ? 'application/gpx+xml' : format === 'csv' ? 'text/csv' : 'application/geo+json';
  const file = new File(Paths.cache, `traverse-${base}.${format}`);
  if (file.exists) file.delete();
  file.create();
  file.write(content);
  await Sharing.shareAsync(file.uri, { mimeType: mime, dialogTitle: `Export ${format.toUpperCase()}` });
}
