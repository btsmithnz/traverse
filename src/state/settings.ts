import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { UnitSystem } from '@/lib/units';

export type ThemePref = 'system' | 'dark' | 'light';
export type MapStyle = 'hybrid' | 'standard';
export type Smoothing = 'off' | 'low' | 'high';
export type EquipmentKind = 'push' | 'ride' | 'other';

/**
 * A profile: one per way of getting about — on foot, a bike, a car, a ride-on
 * mower or sprayer. Width and rate only matter for area and application work.
 */
export type Profile = {
  id: string;
  name: string;
  kind: EquipmentKind;
  /** Field work: measure area and application. Off = speed, distance and path only. */
  measureArea: boolean;
  /** Width covered in one pass (boom, spreader, deck), metres. Used for swath area. */
  swathM: number;
  /** Target ground speed, m/s (null = no target). */
  targetSpeedMs: number | null;
  /** ± window around the target counted as "on target", m/s. */
  toleranceMs: number;
  /** Default application rate, L/ha (null = not set). */
  rateLHa: number | null;
};

export type Settings = {
  theme: ThemePref;
  /** Force the OLED-black theme while a route is recording, whatever the theme. */
  darkWhileRecording: boolean;
  units: UnitSystem;
  keepAwake: boolean;
  smoothing: Smoothing;
  maxAccuracyM: number;
  mapStyle: MapStyle;
  haptics: boolean;
  profiles: Profile[];
  activeProfileId: string;
};

type Actions = {
  set: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  upsertProfile: (p: Profile) => void;
  deleteProfile: (id: string) => void;
  setActiveProfile: (id: string) => void;
};

const KMH = 1 / 3.6;

export const DEFAULT_PROFILES: Profile[] = [
  {
    id: 'push',
    name: 'On foot',
    kind: 'push',
    measureArea: false,
    swathM: 1.2,
    targetSpeedMs: null,
    toleranceMs: 0.5 * KMH,
    rateLHa: null,
  },
  {
    id: 'ride',
    name: 'Vehicle',
    kind: 'ride',
    measureArea: false,
    swathM: 3,
    targetSpeedMs: null,
    toleranceMs: 0.5 * KMH,
    rateLHa: null,
  },
];

const defaults: Settings = {
  theme: 'dark',
  darkWhileRecording: true,
  units: 'metric',
  keepAwake: true,
  smoothing: 'low',
  maxAccuracyM: 20,
  mapStyle: 'hybrid',
  haptics: true,
  profiles: DEFAULT_PROFILES,
  activeProfileId: 'push',
};

// Synchronous adapter so the persisted theme is applied on the very first frame
// (no white flash on an OLED screen at 5am).
const syncStorage = {
  getItem: (k: string) => Storage.getItemSync(k),
  setItem: (k: string, v: string) => Storage.setItemSync(k, v),
  removeItem: (k: string) => {
    Storage.removeItemSync(k);
  },
};

export const useSettings = create<Settings & Actions>()(
  persist(
    (set, get) => ({
      ...defaults,
      set: (key, value) => set({ [key]: value } as Partial<Settings>),
      upsertProfile: (p) => {
        const exists = get().profiles.some((x) => x.id === p.id);
        set({
          profiles: exists ? get().profiles.map((x) => (x.id === p.id ? p : x)) : [...get().profiles, p],
        });
      },
      deleteProfile: (id) => {
        const profiles = get().profiles.filter((p) => p.id !== id);
        if (profiles.length === 0) return;
        set({
          profiles,
          activeProfileId: get().activeProfileId === id ? profiles[0].id : get().activeProfileId,
        });
      },
      setActiveProfile: (id) => set({ activeProfileId: id }),
    }),
    {
      name: 'traverse.settings',
      version: 2,
      // v2 added measureArea. A profile with an application rate was already doing field work.
      migrate: (persisted, version) => {
        const s = persisted as Settings;
        if (version < 2) s.profiles = s.profiles.map((p) => ({ ...p, measureArea: p.rateLHa != null }));
        return s as Settings & Actions;
      },
      storage: createJSONStorage(() => syncStorage),
      partialize: (s) => {
        const { set: _s, upsertProfile: _u, deleteProfile: _d, setActiveProfile: _a, ...rest } = s;
        return rest;
      },
    },
  ),
);

export function useActiveProfile(): Profile {
  return useSettings((s) => s.profiles.find((p) => p.id === s.activeProfileId) ?? s.profiles[0]);
}

export function getActiveProfile(): Profile {
  const s = useSettings.getState();
  return s.profiles.find((p) => p.id === s.activeProfileId) ?? s.profiles[0];
}

export function newProfileId() {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
