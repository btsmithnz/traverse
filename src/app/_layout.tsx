// Order matters: the location task must be defined before anything else runs,
// including when the OS relaunches the app in the background.
import '@/location/engine';
import '@/location/gps';

import {
  Barlow_400Regular,
  Barlow_500Medium,
  Barlow_600SemiBold,
  Barlow_700Bold,
} from '@expo-google-fonts/barlow';
import {
  BarlowCondensed_500Medium,
  BarlowCondensed_600SemiBold,
  BarlowCondensed_700Bold,
} from '@expo-google-fonts/barlow-condensed';
import { useFonts } from 'expo-font';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo } from 'react';

import { useLocationLifecycle } from '@/location/lifecycle';
import { useRecorder } from '@/recording/recorder';
import { useSettings } from '@/state/settings';
import { font, ThemeProvider, useTheme } from '@/theme';

void SplashScreen.preventAutoHideAsync();

function Shell() {
  const c = useTheme();
  const recording = useRecorder((s) => s.status !== 'idle');
  const keepAwake = useSettings((s) => s.keepAwake);

  useLocationLifecycle();

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(c.bg);
  }, [c.bg]);

  // A recording always keeps the screen on when the setting is enabled; the
  // Drive screen also does this on its own for plain speedometer use.
  useEffect(() => {
    if (!recording || !keepAwake) return;
    void activateKeepAwakeAsync('traverse.recording');
    return () => {
      void deactivateKeepAwake('traverse.recording');
    };
  }, [recording, keepAwake]);

  const navTheme = useMemo(() => {
    const base = c.scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: { ...base.colors, background: c.bg, card: c.bg, text: c.text, border: c.line, primary: c.accentInk },
    };
  }, [c]);

  return (
    <NavThemeProvider value={navTheme}>
      <StatusBar style={c.scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          // On iOS the navigator sets this, not <StatusBar>, and defaults to the
          // phone's scheme: black on black in our dark theme on a light phone.
          statusBarStyle: c.scheme === 'dark' ? 'light' : 'dark',
          contentStyle: { backgroundColor: c.bg },
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.text,
          headerTitleStyle: { fontFamily: font.semibold },
          headerShadowVisible: false,
        }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="route/[id]" />
        <Stack.Screen name="map" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen
          name="profiles"
          options={{
            presentation: 'formSheet',
            sheetAllowedDetents: [0.6, 1],
            sheetGrabberVisible: true,
            sheetCornerRadius: 28,
          }}
        />
        <Stack.Screen name="profile/[id]" options={{ presentation: 'modal' }} />
      </Stack>
    </NavThemeProvider>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Barlow_400Regular,
    Barlow_500Medium,
    Barlow_600SemiBold,
    Barlow_700Bold,
    BarlowCondensed_500Medium,
    BarlowCondensed_600SemiBold,
    BarlowCondensed_700Bold,
  });

  useEffect(() => {
    if (loaded || error) void SplashScreen.hideAsync();
  }, [loaded, error]);

  if (!loaded && !error) return null;

  return (
    <ThemeProvider>
      <Shell />
    </ThemeProvider>
  );
}
