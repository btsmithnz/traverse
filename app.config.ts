import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Google Maps on Android needs an API key for release builds (the Maps SDK
 * for Android itself is free). Put it in `.env` as GOOGLE_MAPS_ANDROID_API_KEY
 * or as an EAS secret. iOS uses Apple Maps and needs nothing.
 */
const androidMapsKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY;

const LOCATION_COPY =
  'Traverse uses your location to show ground speed and to record the path and area of your routes. Everything stays on this device.';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Traverse',
  slug: 'traverse',
  version: '1.0.3',
  orientation: 'default',
  icon: './assets/images/icon.png',
  scheme: 'traverse',
  userInterfaceStyle: 'automatic',
  backgroundColor: '#000000',
  ios: {
    bundleIdentifier: 'nz.btsmith.traverse',
    supportsTablet: true,
    config: { usesNonExemptEncryption: false },
    infoPlist: {
      // Keeps speed updating if the screen locks mid-run, with the blue
      // location indicator showing. "While Using" permission is enough.
      UIBackgroundModes: ['location'],
    },
  },
  android: {
    package: 'nz.btsmith.traverse',
    adaptiveIcon: {
      backgroundColor: '#000000',
      foregroundImage: './assets/images/android-icon-foreground.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    // We never need "Allow all the time": recording uses a foreground service.
    blockedPermissions: ['android.permission.ACCESS_BACKGROUND_LOCATION'],
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        backgroundColor: '#000000',
        image: './assets/images/splash-icon.png',
        imageWidth: 96,
      },
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission: LOCATION_COPY,
        locationAlwaysAndWhenInUsePermission: LOCATION_COPY,
        isIosBackgroundLocationEnabled: true,
        isAndroidBackgroundLocationEnabled: false,
        isAndroidForegroundServiceEnabled: true,
      },
    ],
    'expo-sqlite',
    'expo-sharing',
    'expo-font',
    [
      'expo-build-properties',
      {
        android: {
          // react-native-maps brings in WorkManager, whose Room version doesn't
          // keep this constructor. Without it, release builds crash on launch.
          extraProguardRules:
            '-keep class * extends androidx.room.RoomDatabase { void <init>(); }',
        },
      },
    ],
    ['react-native-maps', androidMapsKey ? { androidGoogleMapsApiKey: androidMapsKey } : {}],
  ],
  extra: {
    // Lets the app draw routes without map tiles when there's no key, since
    // Google Maps crashes the app on Android without one.
    androidMapsKey: Boolean(androidMapsKey),
    eas: { projectId: '6e654f4b-f7b3-4261-91c6-70367b5baec0' },
  },
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
});
