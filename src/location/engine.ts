import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

/**
 * Owns the phone's GPS session and hands every fix to whoever subscribed
 * (the live speed display and the route recorder).
 *
 * Why two strategies?
 *
 * iOS — `watchPositionAsync` leaves CoreLocation's `pausesLocationUpdatesAutomatically`
 * at Apple's default (on) with a generic activity type, so iOS may decide
 * you're "not really moving" and stop delivering fixes: the familiar "speed
 * drops to 0 for a few seconds" problem. The task-based session lets us turn
 * auto-pause off, request best-for-navigation accuracy with no distance filter,
 * and use the `otherNavigation` activity type (off-road vehicles: no snapping
 * fixes to roads). It needs only "While Using" permission when started from
 * the foreground, so we use it for everything on iOS.
 *
 * Android — the fused provider with high-accuracy priority at 1 Hz is already
 * excellent via a normal watcher. While recording we add the task with a
 * foreground-service notification so recording continues with the screen off.
 */
export const LOCATION_TASK = 'traverse.location';

type Handler = (locations: Location.LocationObject[]) => void;
const handlers = new Set<Handler>();

export function onLocations(h: Handler) {
  handlers.add(h);
  return () => {
    handlers.delete(h);
  };
}

function dispatch(locations: Location.LocationObject[]) {
  if (!locations?.length) return;
  const sorted = locations.length > 1 ? [...locations].sort((a, b) => a.timestamp - b.timestamp) : locations;
  for (const h of handlers) {
    try {
      h(sorted);
    } catch (e) {
      console.warn('[traverse] location handler failed', e);
    }
  }
}

// Must be defined at module scope so it exists when the OS wakes the app.
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error) {
    console.warn('[traverse] location task error', error.message);
    return;
  }
  dispatch(data?.locations ?? []);
});

const IOS_TASK_OPTIONS: Location.LocationTaskOptions = {
  accuracy: Location.Accuracy.BestForNavigation,
  distanceInterval: 0,
  activityType: Location.ActivityType.OtherNavigation,
  pausesUpdatesAutomatically: false,
  showsBackgroundLocationIndicator: true,
};

const ANDROID_TASK_OPTIONS: Location.LocationTaskOptions = {
  accuracy: Location.Accuracy.BestForNavigation,
  timeInterval: 1000,
  distanceInterval: 0,
  mayShowUserSettingsDialog: true,
  foregroundService: {
    notificationTitle: 'Traverse is recording',
    notificationBody: 'Speed, distance and path are being recorded.',
    notificationColor: '#C8F031',
    killServiceOnDestroy: false,
  },
};

const ANDROID_WATCH_OPTIONS: Location.LocationOptions = {
  accuracy: Location.Accuracy.BestForNavigation,
  timeInterval: 1000,
  distanceInterval: 0,
  mayShowUserSettingsDialog: true,
};

let wantLive = false;
let wantRecording = false;
let watchSub: Location.LocationSubscription | null = null;
let queue: Promise<void> = Promise.resolve();
let lastError: string | null = null;

export function getLastEngineError() {
  return lastError;
}

async function taskRunning() {
  try {
    return await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK);
  } catch {
    return false;
  }
}

async function reconcileNow() {
  const perm = await Location.getForegroundPermissionsAsync();
  const allowed = perm.granted;

  if (Platform.OS === 'ios') {
    const need = allowed && (wantLive || wantRecording);
    const running = await taskRunning();
    if (need && !running) {
      await Location.startLocationUpdatesAsync(LOCATION_TASK, IOS_TASK_OPTIONS);
    } else if (!need && running) {
      await Location.stopLocationUpdatesAsync(LOCATION_TASK);
    }
    return;
  }

  // Android
  const needWatch = allowed && wantLive;
  if (needWatch && !watchSub) {
    watchSub = await Location.watchPositionAsync(
      ANDROID_WATCH_OPTIONS,
      (loc) => dispatch([loc]),
      (reason) => {
        lastError = reason;
      },
    );
  } else if (!needWatch && watchSub) {
    watchSub.remove();
    watchSub = null;
  }

  const needTask = allowed && wantRecording;
  const running = await taskRunning();
  if (needTask && !running) {
    await Location.startLocationUpdatesAsync(LOCATION_TASK, ANDROID_TASK_OPTIONS);
  } else if (!needTask && running) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  }
}

function reconcile(): Promise<void> {
  queue = queue
    .then(reconcileNow)
    .then(() => {
      lastError = null;
    })
    .catch((e: unknown) => {
      lastError = e instanceof Error ? e.message : String(e);
      console.warn('[traverse] location engine', lastError);
    });
  return queue;
}

/** Live display updates (app in foreground). */
export function setLive(on: boolean) {
  if (wantLive === on) return queue;
  wantLive = on;
  return reconcile();
}

/** Keep a GPS session alive for recording, including with the screen off. */
export function setRecording(on: boolean) {
  if (wantRecording === on) return queue;
  wantRecording = on;
  return reconcile();
}

/** Re-apply after a permission change. */
export function refresh() {
  return reconcile();
}
