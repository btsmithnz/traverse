import * as Location from 'expo-location';
import { Linking, PermissionsAndroid, Platform } from 'react-native';
import { create } from 'zustand';

import { SpeedEstimator, Smoother, SpeedSource } from '@/lib/speed';
import { useSettings } from '@/state/settings';

import { onLocations, refresh } from './engine';

export type PermissionState = 'unknown' | 'granted' | 'denied' | 'blocked';

export type Fix = {
  t: number;
  lat: number;
  lon: number;
  acc: number | null;
  alt: number | null;
  /** Course over ground, degrees (null when not moving/unknown). */
  heading: number | null;
  /** Raw Doppler speed m/s (null if invalid). */
  speed: number | null;
};

type GpsState = {
  permission: PermissionState;
  /** iOS "Precise Location" off / Android "approximate" only. */
  reducedAccuracy: boolean;
  fix: Fix | null;
  /** Best speed estimate after smoothing, m/s. */
  speedMs: number | null;
  speedSource: SpeedSource;
  /** Time we received the last fix (device clock). */
  receivedAt: number;
};

export const useGps = create<GpsState>(() => ({
  permission: 'unknown',
  reducedAccuracy: false,
  fix: null,
  speedMs: null,
  speedSource: 'none',
  receivedAt: 0,
}));

const TAU: Record<string, number> = { off: 0, low: 1, high: 2.5 };
const estimator = new SpeedEstimator();
const smoother = new Smoother(TAU[useSettings.getState().smoothing] ?? 1);
useSettings.subscribe((s) => {
  smoother.tauS = TAU[s.smoothing] ?? 1;
});

const valid = (n: number | null | undefined, min = -Infinity) => (n != null && Number.isFinite(n) && n >= min ? n : null);

export function toFix(l: Location.LocationObject): Fix {
  const c = l.coords;
  const speed = valid(c.speed, 0);
  return {
    t: l.timestamp,
    lat: c.latitude,
    lon: c.longitude,
    acc: valid(c.accuracy, 0),
    alt: valid(c.altitude),
    heading: speed != null && speed > 0.3 ? valid(c.heading, 0) : null,
    speed,
  };
}

onLocations((locs) => {
  const prev = useGps.getState().fix;
  let latest: Fix | null = null;
  let v: number | null = null;
  for (const l of locs) {
    const f = toFix(l);
    if (prev && f.t <= prev.t) continue;
    if (latest && f.t <= latest.t) continue;
    const raw = estimator.push(f);
    v = smoother.push(raw, f.t);
    latest = f;
  }
  if (!latest) return;
  useGps.setState({ fix: latest, speedMs: v, speedSource: estimator.source, receivedAt: Date.now() });
});

function applyPermission(p: Location.LocationPermissionResponse) {
  const state: PermissionState = p.granted ? 'granted' : p.canAskAgain ? 'denied' : 'blocked';
  const reduced =
    Platform.OS === 'ios' ? p.ios?.accuracy === 'reduced' : p.android?.accuracy === 'coarse';
  useGps.setState({ permission: state, reducedAccuracy: p.granted && reduced });
  return state;
}

export async function checkPermission() {
  const p = await Location.getForegroundPermissionsAsync();
  return applyPermission(p);
}

export async function requestPermission() {
  const current = await Location.getForegroundPermissionsAsync();
  if (!current.granted && !current.canAskAgain) {
    await Linking.openSettings();
    return applyPermission(current);
  }
  const p = await Location.requestForegroundPermissionsAsync();
  const state = applyPermission(p);
  await refresh();
  return state;
}

/**
 * Android 13+ hides the recording notification until the user allows it. Ask
 * before the service starts, because a later "Allow" doesn't bring it back.
 * Recording works either way, so the answer doesn't matter to the caller.
 */
export async function requestRecordingNotification() {
  if (Platform.OS !== 'android' || Platform.Version < 33) return;
  try {
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  } catch (e) {
    console.warn('[traverse] notification permission request failed', e);
  }
}

/** How fresh the current fix is. */
export type FixQuality = 'none' | 'stale' | 'poor' | 'fair' | 'good';
export function fixQuality(fix: Fix | null, receivedAt: number, now: number, maxAcc: number): FixQuality {
  if (!fix) return 'none';
  if (now - receivedAt > 8000) return 'stale';
  const acc = fix.acc ?? 99;
  if (acc > maxAcc) return 'poor';
  if (acc > 8) return 'fair';
  return 'good';
}
