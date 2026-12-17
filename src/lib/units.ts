export type UnitSystem = 'metric' | 'imperial';

export type Quantity = { value: string; unit: string };

const M_PER_MI = 1609.344;
const FT_PER_M = 3.28084;
const M2_PER_HA = 10_000;
const M2_PER_AC = 4046.8564224;
const L_PER_GAL = 3.785411784; // US gallon
/** 1 L/ha expressed in US gal/ac */
const GALAC_PER_LHA = M2_PER_AC / M2_PER_HA / L_PER_GAL;

const fixed = (n: number, dp: number) =>
  n.toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp });

export function speedFactor(u: UnitSystem) {
  return u === 'metric' ? 3.6 : 3.6 / 1.609344;
}
export const speedUnit = (u: UnitSystem) => (u === 'metric' ? 'km/h' : 'mph');

/** m/s → display number (one decimal — sprayer work lives between 3 and 15 km/h). */
export function speed(ms: number | null | undefined, u: UnitSystem): Quantity {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return { value: '–', unit: speedUnit(u) };
  return { value: fixed(ms * speedFactor(u), 1), unit: speedUnit(u) };
}

/** Converts a display-unit speed (km/h or mph) to m/s. */
export function speedToMs(v: number, u: UnitSystem) {
  return v / speedFactor(u);
}
export function msToSpeed(ms: number, u: UnitSystem) {
  return ms * speedFactor(u);
}

export function distance(m: number, u: UnitSystem): Quantity {
  if (u === 'metric') {
    if (m < 1000) return { value: fixed(m, 0), unit: 'm' };
    return { value: fixed(m / 1000, m < 10_000 ? 2 : 1), unit: 'km' };
  }
  const ft = m * FT_PER_M;
  if (ft < 1000) return { value: fixed(ft, 0), unit: 'ft' };
  const mi = m / M_PER_MI;
  return { value: fixed(mi, mi < 10 ? 2 : 1), unit: 'mi' };
}

/** Length for swath widths, box sides. */
export function length(m: number, u: UnitSystem, dp = 1): Quantity {
  if (u === 'metric') return { value: fixed(m, dp), unit: 'm' };
  return { value: fixed(m * FT_PER_M, dp), unit: 'ft' };
}

/**
 * Area, choosing the unit an operator thinks in: small lawns in m²/ft²,
 * anything bigger in ha/ac. `secondary` gives the other one.
 */
export function area(m2: number, u: UnitSystem): Quantity & { secondary: Quantity } {
  if (u === 'metric') {
    const ha: Quantity = { value: fixed(m2 / M2_PER_HA, m2 < 100_000 ? 3 : 2), unit: 'ha' };
    const sq: Quantity = { value: fixed(m2, 0), unit: 'm²' };
    return m2 < 1000 ? { ...sq, secondary: ha } : { ...ha, secondary: sq };
  }
  const ac: Quantity = { value: fixed(m2 / M2_PER_AC, m2 < 40_000 ? 3 : 2), unit: 'ac' };
  const sq: Quantity = { value: fixed(m2 * FT_PER_M * FT_PER_M, 0), unit: 'ft²' };
  return m2 < 1000 ? { ...sq, secondary: ac } : { ...ac, secondary: sq };
}

export const rateUnit = (u: UnitSystem) => (u === 'metric' ? 'L/ha' : 'gal/ac');
export const volumeUnit = (u: UnitSystem) => (u === 'metric' ? 'L' : 'gal');

/** Application rate stored canonically in L/ha. */
export function rateToDisplay(lha: number, u: UnitSystem) {
  return u === 'metric' ? lha : lha * GALAC_PER_LHA;
}
export function rateFromDisplay(v: number, u: UnitSystem) {
  return u === 'metric' ? v : v / GALAC_PER_LHA;
}
export function volumeToDisplay(l: number, u: UnitSystem) {
  return u === 'metric' ? l : l / L_PER_GAL;
}
export function volumeFromDisplay(v: number, u: UnitSystem) {
  return u === 'metric' ? v : v * L_PER_GAL;
}
export function volume(l: number, u: UnitSystem): Quantity {
  const v = volumeToDisplay(l, u);
  return { value: fixed(v, v < 100 ? 1 : 0), unit: volumeUnit(u) };
}
export function rate(lha: number, u: UnitSystem): Quantity {
  const v = rateToDisplay(lha, u);
  return { value: fixed(v, v < 100 ? 1 : 0), unit: rateUnit(u) };
}

export function lengthToDisplay(m: number, u: UnitSystem) {
  return u === 'metric' ? m : m * FT_PER_M;
}
export function lengthFromDisplay(v: number, u: UnitSystem) {
  return u === 'metric' ? v : v / FT_PER_M;
}

/** "1:02:09" or "12:09" */
export function duration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0');
  const ss = String(sec).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** "1 h 02 min" for summaries */
export function durationWords(ms: number): string {
  const totalMin = Math.round(ms / 60000);
  if (totalMin < 1) return `${Math.max(0, Math.round(ms / 1000))} s`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`;
}

/**
 * Sprayer calibration: total boom output needed to hit a rate at a speed.
 * L/min = L/ha × km/h × swath(m) / 600
 */
export function requiredFlowLMin(rateLHa: number, speedMs: number, swathM: number) {
  return (rateLHa * speedMs * 3.6 * swathM) / 600;
}

export function parseNum(s: string): number | null {
  const n = Number(s.replace(',', '.').trim());
  return s.trim() !== '' && Number.isFinite(n) ? n : null;
}

export function trimNum(n: number, dp = 2): string {
  return String(Number(n.toFixed(dp)));
}
