import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RecPill } from '@/components/instruments';
import { mapTilesAvailable, RouteMap, RouteMapHandle } from '@/components/route-map';
import { IconButton, Readout, Txt } from '@/components/ui';
import { getPointsSync, getRoute } from '@/db';
import { useNow } from '@/hooks/use-now';
import { analyzeTrack } from '@/lib/analyze';
import * as U from '@/lib/units';
import { useGps } from '@/location/gps';
import { elapsedMs, useRecorder } from '@/recording/recorder';
import { useSettings } from '@/state/settings';
import { font, radius, useTheme } from '@/theme';

/**
 * Full-screen map. With `routeId` it shows a saved route; otherwise it's the
 * live view — follows you around and draws the path as you record.
 */
export default function MapScreen() {
  const { routeId, box: boxParam } = useLocalSearchParams<{ routeId?: string; box?: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // A folded iPhone Duo or a small phone: shrink the panel's numbers so they don't run together.
  const narrow = width - insets.left - insets.right < 390;
  const c = useTheme();
  const units = useSettings((s) => s.units);
  const mapStyle = useSettings((s) => s.mapStyle);
  const setSetting = useSettings((s) => s.set);
  const maxAcc = useSettings((s) => s.maxAccuracyM);
  const ref = useRef<RouteMapHandle>(null);
  const [showSwath, setShowSwath] = useState(true);
  const [follow, setFollow] = useState(!routeId);
  const [sheetH, setSheetH] = useState(86);

  const saved = useMemo(() => {
    if (!routeId) return null;
    const r = getRoute(Number(routeId));
    if (!r) return null;
    const a = analyzeTrack(getPointsSync(r.id), r.swath_m, { maxAccuracyM: maxAcc });
    return { r, a };
  }, [routeId, maxAcc]);

  const rec = useRecorder();
  const fix = useGps((s) => s.fix);
  const speedMs = useGps((s) => s.speedMs);
  const now = useNow(1000, !saved);

  const runs = saved ? saved.a.runs : rec.runs;
  const swathM = saved ? saved.r.swath_m : rec.swathM;
  // Swath and area only mean something for field work.
  const measureArea = saved ? saved.r.measure_area === 1 : rec.measureArea;
  const box = measureArea && saved && boxParam === '1' ? saved.a.box?.corners ?? null : null;

  // Follow the operator while live.
  useEffect(() => {
    if (saved || !follow || !fix) return;
    ref.current?.centerOn({ latitude: fix.lat, longitude: fix.lon });
  }, [fix, follow, saved]);

  const top = insets.top + 10;
  const live = !saved;
  const recording = rec.status !== 'idle';
  const movingMs = saved ? saved.a.movingMs : rec.movingMs;
  const avg = movingMs > 5000 ? (saved ? saved.a.distanceM : rec.distanceM) / (movingMs / 1000) : null;
  const area = U.area(saved ? saved.a.coveredM2 : rec.coveredM2, units);

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <RouteMap
        ref={ref}
        runs={runs}
        swathM={swathM}
        showSwath={measureArea && showSwath}
        box={box}
        mapStyle={mapStyle}
        showsUser={live}
        initial={fix ? { latitude: fix.lat, longitude: fix.lon } : null}
        fitPadding={{ top: top + 70, right: insets.right + 40, bottom: 200, left: insets.left + 40 }}
        coveredBottom={insets.bottom + 12 + sheetH}
        onUserPan={() => setFollow(false)}
        fitOnReady={!!saved || rec.runs.flat().length > 1}
      />

      <View style={[styles.topBar, { top, left: insets.left + 16, right: insets.right + 16 }]} pointerEvents="box-none">
        <IconButton icon="x" label="Close map" tone="overlay" onPress={() => router.back()} />
        {live && recording ? <RecPill paused={rec.status === 'paused'} /> : <View />}
        <View style={{ gap: 10 }}>
          {mapTilesAvailable ? (
            <IconButton
              icon={mapStyle === 'hybrid' ? 'map' : 'image'}
              label={mapStyle === 'hybrid' ? 'Switch to street map' : 'Switch to satellite'}
              tone="overlay"
              onPress={() => setSetting('mapStyle', mapStyle === 'hybrid' ? 'standard' : 'hybrid')}
            />
          ) : null}
          {measureArea ? (
            <IconButton
              icon="maximize"
              label={showSwath ? 'Hide swath' : 'Show swath'}
              tone={showSwath ? 'accent' : 'overlay'}
              onPress={() => setShowSwath((v) => !v)}
            />
          ) : null}
          {live && mapTilesAvailable ? (
            <IconButton
              icon="crosshair"
              label="Follow my position"
              tone={follow ? 'accent' : 'overlay'}
              onPress={() => {
                setFollow(true);
                if (fix) ref.current?.centerOn({ latitude: fix.lat, longitude: fix.lon }, 120);
              }}
            />
          ) : null}
          {runs.flat().length > 1 && mapTilesAvailable ? (
            <IconButton
              icon="minimize-2"
              label="Fit route"
              tone="overlay"
              onPress={() => {
                setFollow(false);
                ref.current?.fit();
              }}
            />
          ) : null}
        </View>
      </View>

      <View
        onLayout={(e) => setSheetH(Math.round(e.nativeEvent.layout.height))}
        style={[
          styles.sheet,
          narrow && { paddingHorizontal: 14, gap: 12 },
          {
            bottom: insets.bottom + 12,
            left: insets.left + 12,
            right: insets.right + 12,
            backgroundColor: c.scheme === 'dark' ? 'rgba(10,11,9,0.92)' : 'rgba(255,255,255,0.94)',
            borderColor: c.line,
          },
        ]}>
        {live ? (
          <>
            <View style={{ alignItems: 'flex-start', minWidth: narrow ? 0 : 96 }}>
              <Txt v="label" faint>
                Speed
              </Txt>
              <Readout {...U.speed(speedMs, units)} size={narrow ? 34 : 40} weight="numBold" />
            </View>
            <View style={[styles.vr, { backgroundColor: c.line }]} />
            {recording ? (
              <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'space-between' }}>
                <Mini small={narrow} label="Time" value={U.duration(elapsedMs(rec, now))} />
                <Mini small={narrow} label="Distance" {...U.distance(rec.distanceM, units)} />
                {measureArea ? <Mini small={narrow} label="Area" value={area.value} unit={area.unit} /> : <Mini small={narrow} label="Avg" {...U.speed(avg, units)} />}
              </View>
            ) : (
              <Txt v="small" dim style={{ flex: 1 }}>
                Not recording. Start a recording from the Drive screen to draw your path.
              </Txt>
            )}
          </>
        ) : saved ? (
          <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'space-between' }}>
            <Mini small={narrow} label="Distance" {...U.distance(saved.a.distanceM, units)} />
            {measureArea ? (
              <>
                <Mini small={narrow} label="Swath area" value={area.value} unit={area.unit} />
                <Mini small={narrow} label="Swath" {...U.length(saved.r.swath_m, units, 2)} />
              </>
            ) : (
              <>
                <Mini small={narrow} label="Time" value={U.duration(saved.r.active_ms)} />
                <Mini small={narrow} label="Avg moving" {...U.speed(avg, units)} />
              </>
            )}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function Mini({ label, value, unit, small }: { label: string; value: string; unit?: string; small?: boolean }) {
  const c = useTheme();
  return (
    <View style={{ gap: 2 }}>
      <Txt v="label" faint>
        {label}
      </Txt>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 3 }}>
        <Text style={{ fontFamily: font.num, fontSize: small ? 20 : 24, color: c.text, fontVariant: ['tabular-nums'] }}>{value}</Text>
        {unit ? <Text style={{ fontFamily: font.medium, fontSize: 13, color: c.textDim }}>{unit}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { position: 'absolute', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  sheet: {
    position: 'absolute',
    borderRadius: radius.lg,
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  vr: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
});
