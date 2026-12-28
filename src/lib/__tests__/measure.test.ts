/// <reference types="jest" />
import { analyzeTrack } from '../analyze';
import { CoverageRaster, enclosedArea } from '../coverage';
import { haversine, makeProjector, segDist2, XY } from '../geo';
import { convexHull, minAreaRect, polygonArea } from '../shapes';
import { TrackBuilder, TrackPoint } from '../track';

const origin = { latitude: -36.85, longitude: 174.76 }; // Auckland
const proj = makeProjector(origin);

const pt = (x: number, y: number, t: number, extra: Partial<TrackPoint> = {}): TrackPoint => {
  const ll = proj.toLatLng({ x, y });
  return { t, lat: ll.latitude, lon: ll.longitude, acc: 3, speed: 1.4, heading: null, alt: null, seg: 0, ...extra };
};

describe('geo', () => {
  it('haversine agrees with projection over lawn-scale distances', () => {
    const a = proj.toLatLng({ x: 0, y: 0 });
    const b = proj.toLatLng({ x: 300, y: 400 });
    expect(haversine(a, b)).toBeCloseTo(500, 0);
  });
});

describe('swath coverage', () => {
  it('single straight pass ≈ length × width (+ round end caps)', () => {
    const r = new CoverageRaster(2);
    r.addSegment({ x: 0, y: 0 }, { x: 100, y: 0 });
    const expected = 100 * 2 + Math.PI * 1 * 1;
    expect(Math.abs(r.coveredM2 - expected) / expected).toBeLessThan(0.01);
    expect(r.appliedM2).toBeCloseTo(200, 6);
  });

  it('counts a repeated pass only once and reports overlap', () => {
    const r = new CoverageRaster(1.5);
    r.addSegment({ x: 0, y: 0 }, { x: 50, y: 0 });
    const once = r.coveredM2;
    r.addSegment({ x: 50, y: 0 }, { x: 0, y: 0 });
    expect(r.coveredM2).toBeCloseTo(once, 6);
    expect(r.overlap).toBeGreaterThan(0.45);
  });

  it('boustrophedon stripes spaced at swath width tile a rectangle', () => {
    const w = 1.2;
    const r = new CoverageRaster(w);
    const stripes = 10;
    const len = 40;
    let prev: XY | null = null;
    for (let i = 0; i < stripes; i++) {
      const y = i * w;
      const a = { x: i % 2 ? len : 0, y };
      const b = { x: i % 2 ? 0 : len, y };
      if (prev) r.addSegment(prev, a);
      r.addSegment(a, b);
      prev = b;
    }
    // Rectangle of 40 × 12 m plus the turn/caps fringe.
    const core = len * stripes * w;
    expect(r.coveredM2).toBeGreaterThan(core * 0.99);
    expect(r.coveredM2).toBeLessThan(core * 1.08);
  });
});

describe('swath coverage of long steps', () => {
  it('paints exactly the cells within half a swath, at any angle', () => {
    for (const [x, y] of [[37, 0], [0, -29], [31, 23], [-18, 41], [3, -40], [0, 0], [0.4, 0.2]]) {
      const r = new CoverageRaster(3);
      const a = { x: 1.23, y: -4.56 };
      const b = { x: a.x + x, y: a.y + y };
      r.addSegment(a, b);
      let n = 0;
      for (let iy = -200; iy < 200; iy++)
        for (let ix = -200; ix < 200; ix++)
          if (segDist2((ix + 0.5) * r.cell, (iy + 0.5) * r.cell, a.x, a.y, b.x, b.y) <= r.radius ** 2) n++;
      expect(r.count).toBe(n);
    }
  });

  it('stays quick over a 20 km diagonal', () => {
    const r = new CoverageRaster(3);
    const t = Date.now();
    r.addSegment({ x: 0, y: 0 }, { x: 15_000, y: 13_229 });
    expect(Date.now() - t).toBeLessThan(1500); // was about 5 s
    expect(r.coveredM2 / 60_000).toBeCloseTo(1, 1);
  });
});

describe('enclosed area', () => {
  it('walking the perimeter of a 30 × 20 m lawn gives ~600 m²', () => {
    const poly = [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 30, y: 20 },
      { x: 0, y: 20 },
    ];
    const a = enclosedArea(poly);
    expect(Math.abs(a - 600) / 600).toBeLessThan(0.02);
  });

  it('handles an L-shaped (concave) lawn that a hull would over-estimate', () => {
    const L = [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 10 },
      { x: 10, y: 10 },
      { x: 10, y: 20 },
      { x: 0, y: 20 },
    ];
    const truth = polygonArea(L); // 300
    expect(Math.abs(enclosedArea(L) - truth) / truth).toBeLessThan(0.03);
    expect(polygonArea(convexHull(L))).toBeGreaterThan(truth * 1.1);
  });
});

describe('enclosed area with a swath', () => {
  const stripes = (passes: number, len: number, gap: number) => {
    const pts: XY[] = [];
    for (let i = 0; i < passes; i++) {
      const y = i * gap;
      pts.push(...(i % 2 === 0 ? [{ x: 0, y }, { x: len, y }] : [{ x: len, y }, { x: 0, y }]));
    }
    return pts;
  };

  it('fills a striped job to its whole block, not a comb', () => {
    const a = enclosedArea(stripes(8, 40, 1.2), 1.2);
    const truth = 40 * 7 * 1.2; // 336 m² between the outer centre-lines
    expect(Math.abs(a - truth) / truth).toBeLessThan(0.04);
  });

  it('still measures a perimeter walk at the centre-line', () => {
    const poly = [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 30, y: 20 },
      { x: 0, y: 20 },
    ];
    expect(Math.abs(enclosedArea(poly, 1.2) - 600) / 600).toBeLessThan(0.02);
  });
});

describe('bounding box', () => {
  it('finds the rotated rectangle around a lawn not aligned to north', () => {
    const ang = (35 * Math.PI) / 180;
    const rot = (p: XY) => ({ x: p.x * Math.cos(ang) - p.y * Math.sin(ang), y: p.x * Math.sin(ang) + p.y * Math.cos(ang) });
    const pts = [
      { x: 0, y: 0 },
      { x: 40, y: 0 },
      { x: 40, y: 15 },
      { x: 0, y: 15 },
      { x: 20, y: 7 },
    ].map(rot);
    const box = minAreaRect(pts)!;
    expect(box.area).toBeCloseTo(600, 3);
    expect(box.length).toBeCloseTo(40, 3);
    expect(box.width).toBeCloseTo(15, 3);
  });
});

describe('track builder', () => {
  it('ignores stationary jitter but measures real movement', () => {
    const tb = new TrackBuilder({ maxAccuracyM: 20 });
    let t = 0;
    // 60 s standing still with ±1.5 m jitter
    for (let i = 0; i < 60; i++) tb.push(pt(Math.sin(i) * 1.5, Math.cos(i * 1.3) * 1.5, (t += 1000), { speed: 0.05, acc: 5 }));
    expect(tb.distance).toBeLessThan(1);
    // then walk 100 m east at 1.4 m/s
    for (let x = 0; x <= 100; x += 1.4) tb.push(pt(x, 0, (t += 1000)));
    expect(tb.distance).toBeGreaterThan(97);
    expect(tb.distance).toBeLessThan(103);
  });

  it('rejects poor-accuracy fixes and GPS teleports', () => {
    const tb = new TrackBuilder({ maxAccuracyM: 15 });
    tb.push(pt(0, 0, 1000));
    tb.push(pt(5, 0, 2000, { acc: 40 }));
    tb.push(pt(500, 0, 3000)); // 500 m in 2 s
    tb.push(pt(2, 0, 4000));
    expect(tb.distance).toBeCloseTo(2, 0);
  });

  it('recovers when consistent fixes show the anchor was the bad one', () => {
    const tb = new TrackBuilder();
    tb.push(pt(0, 0, 1000));
    tb.push(pt(1000, 0, 2000)); // jump: rejected
    tb.push(pt(1001.5, 0, 3000)); // agrees with the jump → re-anchor here
    tb.push(pt(1003, 0, 4000));
    tb.push(pt(1004.5, 0, 5000));
    expect(tb.distance).toBeCloseTo(3, 0);
    expect(tb.runs.length).toBe(2);
  });

  const MIN = 60_000;
  it('does not join up a long gap when the phone has moved', () => {
    const tb = new TrackBuilder();
    tb.push(pt(0, 0, 1000));
    tb.push(pt(10, 0, 6000));
    expect(tb.push(pt(20_000, 0, 60 * MIN))).toBeNull(); // app closed, reopened at home
    tb.push(pt(20_010, 0, 60 * MIN + 5000));
    expect(tb.distance).toBeCloseTo(20, 0);
    expect(tb.runs.map((r) => r.length)).toEqual([2, 2]);
  });

  it('measures a finished route with a far-away gap quickly', () => {
    const at = (x: number, t0: number) => Array.from({ length: 60 }, (_, i) => pt(x + i * 2, x / 2, t0 + i * 1000));
    const t = Date.now();
    const a = analyzeTrack([...at(0, 1000), ...at(300_000, 16 * 60 * MIN)], 3, { maxAccuracyM: 20 });
    expect(Date.now() - t).toBeLessThan(1500);
    expect(a.runs.length).toBe(2);
    expect(a.distanceM / 236).toBeCloseTo(1, 1);
    expect(a.coveredM2).toBeLessThan(236 * 3 + 20);
  });

  it('still joins a tunnel, and a long stop in one place', () => {
    const tb = new TrackBuilder();
    tb.push(pt(0, 0, 1000, { speed: 22 }));
    tb.push(pt(9000, 0, 1000 + 7 * MIN, { speed: 22 })); // 9 km tunnel
    tb.push(pt(9010, 0, 1000 + 60 * MIN, { speed: 1.5 })); // app closed over lunch
    expect(tb.distance / 9010).toBeCloseTo(1, 2);
    expect(tb.runs.length).toBe(1);
  });

  it('keeps up at motorway speed', () => {
    const tb = new TrackBuilder();
    for (let i = 0; i <= 60; i++) tb.push(pt(i * 30, 0, 1000 + i * 1000, { speed: 30 })); // 108 km/h
    expect(tb.distance).toBeCloseTo(1800, -1);
    expect(tb.maxSpeed).toBeCloseTo(30, 0);
  });

  it('ignores a single speed spike for max speed', () => {
    const tb = new TrackBuilder();
    for (let i = 0; i <= 20; i++) tb.push(pt(i * 1.5, 0, 1000 + i * 1000, { speed: i === 10 ? 12 : 1.5 }));
    expect(tb.maxSpeed).toBeCloseTo(1.5, 1);
  });

  it('still rejects a jump at walking pace that would be normal in a car', () => {
    const tb = new TrackBuilder();
    tb.push(pt(0, 0, 1000));
    tb.push(pt(40, 0, 2000)); // 40 m in 1 s while the chip says 1.4 m/s
    tb.push(pt(1.5, 0, 3000));
    expect(tb.distance).toBeCloseTo(1.5, 0);
  });

  it('excludes standing time from moving time', () => {
    const tb = new TrackBuilder();
    for (let i = 0; i <= 10; i++) tb.push(pt(i * 1.5, 0, 1000 + i * 1000)); // 10 s moving
    for (let i = 1; i <= 60; i++) tb.push(pt(15, 0, 11000 + i * 1000, { speed: 0 })); // 60 s stopped
    for (let i = 1; i <= 10; i++) tb.push(pt(15 + i * 1.5, 0, 71000 + i * 1000)); // 10 s moving
    expect(tb.movingMs / 1000).toBeGreaterThan(19);
    expect(tb.movingMs / 1000).toBeLessThan(26);
  });

  it('does not join across a pause (new segment)', () => {
    const tb = new TrackBuilder();
    tb.push(pt(0, 0, 1000));
    tb.push(pt(10, 0, 9000));
    tb.push(pt(50, 0, 60000, { seg: 1 }));
    tb.push(pt(60, 0, 68000, { seg: 1 }));
    expect(tb.distance).toBeCloseTo(20, 0);
    expect(tb.runs.length).toBe(2);
  });
});
