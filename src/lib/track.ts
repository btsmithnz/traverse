import { haversine, LatLng } from './geo';

/** One raw GPS fix as stored on device. */
export type TrackPoint = {
  t: number; // epoch ms
  lat: number;
  lon: number;
  /** Horizontal accuracy radius, metres (null if unknown). */
  acc: number | null;
  /** Doppler speed m/s from the GPS chip (null if unavailable). */
  speed: number | null;
  heading: number | null;
  alt: number | null;
  /** Recording segment — increments every time a paused recording resumes. */
  seg: number;
};

export type TrackFilterOptions = {
  /** Fixes with a worse accuracy radius than this are ignored for distance/path. */
  maxAccuracyM: number;
};

export const DEFAULT_FILTER: TrackFilterOptions = { maxAccuracyM: 20 };

/**
 * A step implying more speed than this is treated as a GPS jump. The limit
 * follows the chip's own (Doppler) speed, so a jump of 50 m is a glitch at a
 * walk but normal on a motorway.
 */
const MIN_JUMP_SPEED = 25; // m/s ≈ 90 km/h: the floor, at a walk or standing still
const NO_DOPPLER_JUMP_SPEED = 70; // m/s ≈ 250 km/h: when the chip gives no speed
const MAX_PLAUSIBLE_SPEED = 100; // m/s ≈ 360 km/h: nothing Traverse measures goes faster

function jumpLimit(a: TrackPoint, b: TrackPoint) {
  const s = Math.max(a.speed ?? -1, b.speed ?? -1);
  if (s < 0) return NO_DOPPLER_JUMP_SPEED;
  return Math.min(MAX_PLAUSIBLE_SPEED, Math.max(MIN_JUMP_SPEED, s * 1.5 + 10));
}
/** Doppler speed below this is "standing still". */
const STATIONARY_SPEED = 0.2; // m/s
/** Longest gap between accepted fixes still counted as moving time. */
const MAX_MOVING_STEP_MS = 5000;
/**
 * No good fix for this long, then one this far away: the app was closed or the
 * phone died and it was moved. The ground between wasn't recorded, so don't
 * join it up. Long enough that driving through a tunnel still joins.
 */
const GAP_MS = 10 * 60_000;
const GAP_M = 500;

export const toLatLng = (p: { lat: number; lon: number }): LatLng => ({
  latitude: p.lat,
  longitude: p.lon,
});

export type AcceptedStep = { from: TrackPoint; to: TrackPoint; distance: number };

/**
 * Turns a stream of noisy fixes into a clean path.
 *
 * - Drops fixes whose accuracy radius is too large.
 * - Drops "teleports" (jumps far faster than the chip says you're moving).
 * - Starts a fresh run after a long gap somewhere else, without joining the two.
 * - Suppresses stationary jitter, so standing still (at a refill, a red
 *   light) doesn't slowly accumulate phantom distance.
 *
 * The exact same builder is used live while recording and when re-computing a
 * saved route, so the numbers always agree.
 */
export class TrackBuilder {
  distance = 0;
  maxSpeed = 0;
  /** Time spent actually moving (stops excluded), ms. */
  movingMs = 0;
  /** Accepted vertices grouped by segment, for drawing. */
  runs: TrackPoint[][] = [];
  private anchor: TrackPoint | null = null;
  private lastRaw: TrackPoint | null = null;
  private jumpCandidate: TrackPoint | null = null;
  /** Last three speed samples; max speed uses their median so one spike can't set it. */
  private recentSpeeds: number[] = [];

  constructor(private opts: TrackFilterOptions = DEFAULT_FILTER) {}

  /** Returns the accepted step if this point extended the path. */
  push(p: TrackPoint): AcceptedStep | null {
    const acc = p.acc ?? 0;
    if (acc > this.opts.maxAccuracyM) return null;

    const prevRaw = this.lastRaw;
    this.lastRaw = p;

    let sample: number | null = null;
    if (p.speed != null && p.speed >= 0 && p.speed < MAX_PLAUSIBLE_SPEED) {
      sample = p.speed;
    } else if (prevRaw && prevRaw.seg === p.seg && p.t > prevRaw.t) {
      const v = haversine(toLatLng(prevRaw), toLatLng(p)) / ((p.t - prevRaw.t) / 1000);
      if (v < jumpLimit(prevRaw, p)) sample = v;
    }
    if (sample != null) {
      this.recentSpeeds.push(sample);
      if (this.recentSpeeds.length > 3) this.recentSpeeds.shift();
      if (this.recentSpeeds.length === 3) {
        const median = [...this.recentSpeeds].sort((x, y) => x - y)[1];
        this.maxSpeed = Math.max(this.maxSpeed, median);
      }
    }

    const a = this.anchor;
    if (!a || a.seg !== p.seg) {
      this.anchor = p;
      this.runs.push([p]);
      return null;
    }

    const d = haversine(toLatLng(a), toLatLng(p));
    const dt = (p.t - a.t) / 1000;
    if (dt <= 0) return null;
    if (prevRaw && p.t - prevRaw.t > GAP_MS && d > GAP_M) {
      this.jumpCandidate = null;
      this.anchor = p;
      this.runs.push([p]);
      return null;
    }
    if (d / dt > jumpLimit(a, p)) {
      // A single wild fix is a glitch, so skip it. But if the next fixes agree
      // with each other, the anchor is the stale one (signal came back
      // somewhere else, or the phone was relocated). Start a fresh run there
      // instead of rejecting every point from now on.
      const c = this.jumpCandidate;
      if (c && p.t > c.t && p.t - c.t < 10_000) {
        const v = haversine(toLatLng(c), toLatLng(p)) / ((p.t - c.t) / 1000);
        if (v < jumpLimit(c, p)) {
          this.jumpCandidate = null;
          this.anchor = p;
          this.runs.push([p]);
          return null;
        }
      }
      this.jumpCandidate = p;
      return null;
    }
    this.jumpCandidate = null;

    const stationary = p.speed != null && p.speed >= 0 && p.speed < STATIONARY_SPEED;
    if (stationary && d < Math.max(2, acc)) return null;

    // Ignore sub-step jitter; the anchor stays put so real movement is still
    // captured once it exceeds the threshold.
    const minStep = Math.min(1.5, Math.max(0.3, acc * 0.25));
    if (d < minStep) return null;

    this.distance += d;
    // A step that took ages is "stood still, then moved off": only count a
    // plausible travel time for it.
    this.movingMs += Math.min(p.t - a.t, MAX_MOVING_STEP_MS);
    this.anchor = p;
    this.runs[this.runs.length - 1].push(p);
    return { from: a, to: p, distance: d };
  }
}

/** Active (un-paused) duration of a recording, ms. */
export function activeDuration(r: {
  active_ms: number;
  resumed_at: number | null;
  status: string;
}, now = Date.now()): number {
  return r.active_ms + (r.status === 'recording' && r.resumed_at ? now - r.resumed_at : 0);
}
