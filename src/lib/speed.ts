import { haversine } from './geo';

export type SpeedFix = {
  t: number;
  lat: number;
  lon: number;
  acc: number | null;
  /** Doppler speed m/s, null/negative when the chip didn't provide one. */
  speed: number | null;
};

export type SpeedSource = 'doppler' | 'position' | 'none';

const WINDOW_MS = 4000;
const MIN_SPAN_MS = 1500;

/**
 * Ground-speed estimator.
 *
 * The GPS chip's Doppler speed is the gold standard (accurate to ~0.1 m/s and
 * independent of position noise), so we use it whenever it's valid. But
 * phones — iOS in particular — sometimes report 0 or -1 while you're clearly
 * moving (stationary detection kicking in, a fix without velocity, etc.).
 * We keep a short window of positions and, when the Doppler value is missing
 * or says "stopped" while the positions confidently say otherwise, fall back
 * to the position-derived speed.
 */
export class SpeedEstimator {
  private buf: SpeedFix[] = [];
  source: SpeedSource = 'none';

  reset() {
    this.buf = [];
    this.source = 'none';
  }

  push(f: SpeedFix): number | null {
    const last = this.buf[this.buf.length - 1];
    if (last && f.t <= last.t) return this.estimateFrom(f);
    this.buf.push(f);
    while (this.buf.length > 2 && f.t - this.buf[0].t > WINDOW_MS) this.buf.shift();
    return this.estimateFrom(f);
  }

  private derived(f: SpeedFix): { v: number; confident: boolean } | null {
    // Oldest fix in the window that is at least MIN_SPAN_MS old.
    let ref: SpeedFix | null = null;
    for (const p of this.buf) {
      if (f.t - p.t >= MIN_SPAN_MS && p.t < f.t) {
        ref = p;
        break;
      }
    }
    if (!ref) return null;
    const dt = (f.t - ref.t) / 1000;
    const d = haversine({ latitude: ref.lat, longitude: ref.lon }, { latitude: f.lat, longitude: f.lon });
    const v = d / dt;
    // Movement is "confident" when it clearly exceeds what the position error
    // alone could explain.
    const noise = ((ref.acc ?? 10) + (f.acc ?? 10)) * 0.5;
    return { v, confident: d > Math.max(1.5, noise * 0.8) };
  }

  private estimateFrom(f: SpeedFix): number | null {
    const doppler = f.speed != null && f.speed >= 0 ? f.speed : null;
    const der = this.derived(f);
    if (doppler != null) {
      if (doppler < 0.15 && der && der.confident && der.v > 0.5) {
        this.source = 'position';
        return der.v;
      }
      this.source = 'doppler';
      return doppler;
    }
    if (der) {
      this.source = 'position';
      return der.confident ? der.v : 0;
    }
    this.source = 'none';
    return null;
  }
}

/** Exponential smoothing with a time constant, so it behaves the same at any fix rate. */
export class Smoother {
  private value: number | null = null;
  private t = 0;
  constructor(public tauS: number) {}
  push(v: number | null, t: number): number | null {
    if (v == null) return this.value;
    if (this.value == null || this.tauS <= 0) {
      this.value = v;
    } else {
      const dt = Math.max(0, (t - this.t) / 1000);
      const a = 1 - Math.exp(-dt / this.tauS);
      this.value = this.value + a * (v - this.value);
      // Snap to zero promptly when stopping so the display doesn't creep.
      if (v === 0 && this.value < 0.05) this.value = 0;
    }
    this.t = t;
    return this.value;
  }
  reset() {
    this.value = null;
  }
}
