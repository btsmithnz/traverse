/// <reference types="jest" />
import { makeProjector } from '../geo';
import { Smoother, SpeedEstimator } from '../speed';

const proj = makeProjector({ latitude: -37.78, longitude: 175.28 });
const fix = (x: number, t: number, speed: number | null, acc = 4) => {
  const ll = proj.toLatLng({ x, y: 0 });
  return { t, lat: ll.latitude, lon: ll.longitude, acc, speed };
};

describe('SpeedEstimator', () => {
  it('uses Doppler speed when valid', () => {
    const e = new SpeedEstimator();
    let v: number | null = null;
    for (let i = 0; i < 6; i++) v = e.push(fix(i * 1.5, i * 1000, 1.52));
    expect(v).toBeCloseTo(1.52, 5);
    expect(e.source).toBe('doppler');
  });

  it('falls back to position speed when iOS reports -1 (invalid)', () => {
    const e = new SpeedEstimator();
    let v: number | null = null;
    for (let i = 0; i < 6; i++) v = e.push(fix(i * 1.6, i * 1000, -1));
    expect(v!).toBeGreaterThan(1.4);
    expect(v!).toBeLessThan(1.8);
    expect(e.source).toBe('position');
  });

  it('overrides a bogus 0 when positions clearly show movement', () => {
    const e = new SpeedEstimator();
    let v: number | null = null;
    for (let i = 0; i < 6; i++) v = e.push(fix(i * 2, i * 1000, 0));
    expect(v!).toBeGreaterThan(1.7);
  });

  it('trusts a 0 when standing still with position jitter', () => {
    const e = new SpeedEstimator();
    let v: number | null = null;
    for (let i = 0; i < 8; i++) v = e.push(fix(Math.sin(i) * 1.2, i * 1000, 0, 6));
    expect(v).toBe(0);
  });
});

describe('Smoother', () => {
  it('converges and snaps to zero', () => {
    const s = new Smoother(1);
    s.push(2, 0);
    let v = 0;
    for (let t = 1000; t <= 10000; t += 1000) v = s.push(0, t)!;
    expect(v).toBe(0);
  });
});
