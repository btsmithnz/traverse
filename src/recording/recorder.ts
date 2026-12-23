import type { LocationObject } from 'expo-location';
import { create } from 'zustand';

import * as db from '@/db';
import { analyzeTrack } from '@/lib/analyze';
import { CoverageRaster } from '@/lib/coverage';
import { LatLng, makeProjector, Projector } from '@/lib/geo';
import { TrackBuilder, TrackPoint } from '@/lib/track';
import { onLocations, setRecording } from '@/location/engine';
import { toFix } from '@/location/gps';
import { getActiveProfile, useSettings } from '@/state/settings';

export type RecorderStatus = 'idle' | 'recording' | 'paused';

type RecorderState = {
  status: RecorderStatus;
  routeId: number | null;
  startedAt: number;
  /** Active time accumulated before the current running stretch. */
  activeMs: number;
  /** When the current running stretch began (null while paused). */
  resumedAt: number | null;
  seg: number;
  profileName: string;
  /** Field work: show area and application. */
  measureArea: boolean;
  swathM: number;
  rateLHa: number | null;
  distanceM: number;
  coveredM2: number;
  appliedM2: number;
  maxSpeedMs: number;
  movingMs: number;
  pointCount: number;
  /** Accepted path, one array per un-paused stretch. */
  runs: LatLng[][];
};

const initial: RecorderState = {
  status: 'idle',
  routeId: null,
  startedAt: 0,
  activeMs: 0,
  resumedAt: null,
  seg: 0,
  profileName: '',
  measureArea: false,
  swathM: 1,
  rateLHa: null,
  distanceM: 0,
  coveredM2: 0,
  appliedM2: 0,
  maxSpeedMs: 0,
  movingMs: 0,
  pointCount: 0,
  runs: [],
};

export const useRecorder = create<RecorderState>(() => initial);

// Mutable working set — kept outside React for speed.
let builder = new TrackBuilder();
let raster = new CoverageRaster(1);
let proj: Projector | null = null;
let lastT = 0;
let lastSummaryWrite = 0;

function resetWorkingSet(swathM: number) {
  builder = new TrackBuilder({ maxAccuracyM: useSettings.getState().maxAccuracyM });
  raster = new CoverageRaster(swathM);
  proj = null;
  lastT = 0;
}

/** Feeds points through the filter + coverage raster. Returns true if the path grew. */
function feed(p: TrackPoint): boolean {
  if (!proj) proj = makeProjector({ latitude: p.lat, longitude: p.lon });
  const step = builder.push(p);
  if (!step) return false;
  raster.addSegment(
    proj.toXY({ latitude: step.from.lat, longitude: step.from.lon }),
    proj.toXY({ latitude: step.to.lat, longitude: step.to.lon }),
  );
  return true;
}

function runsFromBuilder(): LatLng[][] {
  return builder.runs.map((r) => r.map((p) => ({ latitude: p.lat, longitude: p.lon })));
}

function ingest(locs: LocationObject[]) {
  const s = useRecorder.getState();
  if (s.status !== 'recording' || s.routeId == null) return;

  const fresh: TrackPoint[] = [];
  for (const l of locs) {
    if (l.timestamp <= lastT) continue;
    // Fixes timestamped before recording/resume began are from the previous stretch.
    if (s.resumedAt && l.timestamp < s.resumedAt - 1500) continue;
    const f = toFix(l);
    fresh.push({ ...f, seg: s.seg });
    lastT = l.timestamp;
  }
  if (!fresh.length) return;

  db.insertPoints(s.routeId, fresh);

  let grew = false;
  let runs = s.runs;
  for (const p of fresh) {
    const runCountBefore = builder.runs.length;
    const extended = feed(p);
    if (builder.runs.length !== runCountBefore) {
      runs = [...runs, [{ latitude: p.lat, longitude: p.lon }]];
      grew = true;
    } else if (extended) {
      const last = runs[runs.length - 1] ?? [];
      runs = [...runs.slice(0, -1), [...last, { latitude: p.lat, longitude: p.lon }]];
      grew = true;
    }
  }

  const next = {
    distanceM: builder.distance,
    coveredM2: raster.coveredM2,
    appliedM2: raster.appliedM2,
    maxSpeedMs: builder.maxSpeed,
    movingMs: builder.movingMs,
    pointCount: s.pointCount + fresh.length,
    ...(grew ? { runs } : null),
  };
  useRecorder.setState(next);

  const now = Date.now();
  if (now - lastSummaryWrite > 10_000) {
    lastSummaryWrite = now;
    db.updateRoute(s.routeId, {
      distance_m: next.distanceM,
      point_count: next.pointCount,
      max_speed: next.maxSpeedMs,
      covered_m2: next.coveredM2,
      applied_m2: next.appliedM2,
    });
  }
}

onLocations(ingest);

export const recorder = {
  start() {
    const s = useRecorder.getState();
    if (s.status !== 'idle') return;
    const profile = getActiveProfile();
    const rateLHa = profile.measureArea ? profile.rateLHa : null;
    const now = Date.now();
    const routeId = db.createRoute({
      started_at: now,
      profile_name: profile.name,
      swath_m: profile.swathM,
      rate_l_ha: rateLHa,
      measure_area: profile.measureArea ? 1 : 0,
    });
    resetWorkingSet(profile.swathM);
    lastT = now - 1000;
    useRecorder.setState({
      ...initial,
      status: 'recording',
      routeId,
      startedAt: now,
      resumedAt: now,
      profileName: profile.name,
      measureArea: profile.measureArea,
      swathM: profile.swathM,
      rateLHa,
    });
    return setRecording(true);
  },

  pause() {
    const s = useRecorder.getState();
    if (s.status !== 'recording' || s.routeId == null) return;
    const now = Date.now();
    const activeMs = s.activeMs + (s.resumedAt ? now - s.resumedAt : 0);
    useRecorder.setState({ status: 'paused', activeMs, resumedAt: null });
    db.updateRoute(s.routeId, {
      status: 'paused',
      active_ms: activeMs,
      resumed_at: null,
      distance_m: s.distanceM,
      point_count: s.pointCount,
    });
    return setRecording(false);
  },

  resume() {
    const s = useRecorder.getState();
    if (s.status !== 'paused' || s.routeId == null) return;
    const now = Date.now();
    const seg = s.seg + 1;
    useRecorder.setState({ status: 'recording', resumedAt: now, seg });
    db.updateRoute(s.routeId, { status: 'recording', resumed_at: now, seg });
    return setRecording(true);
  },

  /** Finishes the recording, computes final measurements and returns the route id. */
  async stop(): Promise<number | null> {
    const s = useRecorder.getState();
    if (s.status === 'idle' || s.routeId == null) return null;
    const now = Date.now();
    const activeMs = s.activeMs + (s.status === 'recording' && s.resumedAt ? now - s.resumedAt : 0);
    const id = s.routeId;
    useRecorder.setState({ ...initial });
    await setRecording(false);

    const points = db.getPointsSync(id);
    const a = analyzeTrack(points, s.swathM, { maxAccuracyM: useSettings.getState().maxAccuracyM });
    db.updateRoute(id, {
      status: 'done',
      ended_at: now,
      active_ms: activeMs,
      resumed_at: null,
      distance_m: a.distanceM,
      covered_m2: a.coveredM2,
      applied_m2: a.appliedM2,
      enclosed_m2: a.enclosedM2,
      box_m2: a.box?.areaM2 ?? null,
      max_speed: a.maxSpeedMs,
      point_count: points.length,
      preview: JSON.stringify(a.preview),
    });
    return id;
  },

  /** Throws the current recording away. */
  async discard() {
    const s = useRecorder.getState();
    if (s.routeId == null) return;
    const id = s.routeId;
    useRecorder.setState({ ...initial });
    await setRecording(false);
    db.deleteRoute(id);
  },

  /**
   * Re-attach to a recording that was in progress when the app was closed or
   * killed (or after the OS relaunched us headless to deliver a location).
   */
  restore() {
    if (useRecorder.getState().status !== 'idle') return;
    const r = db.getActiveRoute();
    if (!r) return;
    resetWorkingSet(r.swath_m);
    const points = db.getPointsSync(r.id);
    for (const p of points) feed(p);
    lastT = points.length ? points[points.length - 1].t : r.started_at;
    useRecorder.setState({
      status: r.status === 'recording' ? 'recording' : 'paused',
      routeId: r.id,
      startedAt: r.started_at,
      activeMs: r.active_ms,
      resumedAt: r.status === 'recording' ? r.resumed_at : null,
      seg: r.seg,
      profileName: r.profile_name ?? '',
      measureArea: r.measure_area === 1,
      swathM: r.swath_m,
      rateLHa: r.rate_l_ha,
      distanceM: builder.distance,
      coveredM2: raster.coveredM2,
      appliedM2: raster.appliedM2,
      maxSpeedMs: builder.maxSpeed,
      movingMs: builder.movingMs,
      pointCount: points.length,
      runs: runsFromBuilder(),
    });
    if (r.status === 'recording') void setRecording(true);
  },
};

export function elapsedMs(s: Pick<RecorderState, 'activeMs' | 'resumedAt' | 'status'>, now = Date.now()) {
  return s.activeMs + (s.status === 'recording' && s.resumedAt ? now - s.resumedAt : 0);
}

// Attach immediately on import — this also runs in a headless relaunch.
try {
  recorder.restore();
} catch (e) {
  console.warn('[traverse] restore failed', e);
}
