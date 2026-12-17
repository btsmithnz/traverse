import { useEffect } from 'react';
import { AppState, AppStateStatus } from 'react-native';

import { setLive } from './engine';
import { checkPermission } from './gps';

/**
 * Runs the GPS while the app is on screen and stops it in the background
 * (unless a recording is keeping it alive — see recorder/engine).
 */
export function useLocationLifecycle() {
  useEffect(() => {
    const apply = async (state: AppStateStatus) => {
      const p = await checkPermission();
      // 'inactive' (Control Centre pulled down, incoming call banner) keeps GPS on.
      await setLive(state !== 'background' && p === 'granted');
    };
    void apply((AppState.currentState ?? 'active') as AppStateStatus);
    const sub = AppState.addEventListener('change', (s) => void apply(s));
    return () => sub.remove();
  }, []);
}
