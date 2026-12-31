import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GpsBadge, RecPill, TargetBand, targetState } from '@/components/instruments';
import { Button, Feather, haptic, HoldButton, IconButton, Readout, Txt } from '@/components/ui';
import { useNow } from '@/hooks/use-now';
import { compassLabel } from '@/lib/geo';
import * as U from '@/lib/units';
import { fixQuality, requestPermission, requestRecordingNotification, useGps } from '@/location/gps';
import { elapsedMs, recorder, useRecorder } from '@/recording/recorder';
import { useActiveProfile, useSettings } from '@/state/settings';
import { font, radius, useTheme } from '@/theme';

export default function DriveScreen() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  // Short screens (landscape, a folded iPhone Duo, iPhone SE) get tighter stats
  // and one row of buttons, so the speed stays big.
  const compact = landscape || height < 700;

  const units = useSettings((s) => s.units);
  const keepAwake = useSettings((s) => s.keepAwake);
  const maxAcc = useSettings((s) => s.maxAccuracyM);
  const profile = useActiveProfile();

  const gps = useGps();
  const rec = useRecorder();
  const active = rec.status !== 'idle';
  const now = useNow(1000);

  // Speedometer use: keep the screen on while this screen is showing.
  useFocusEffect(
    useCallback(() => {
      if (!keepAwake) return;
      void activateKeepAwakeAsync('traverse.drive');
      return () => {
        void deactivateKeepAwake('traverse.drive');
      };
    }, [keepAwake]),
  );

  const quality = fixQuality(gps.fix, gps.receivedAt, now, maxAcc);
  const stale = quality === 'stale' || quality === 'none';
  const speedMs = stale ? null : gps.speedMs;
  const st = targetState(speedMs, profile.targetSpeedMs, profile.toleranceMs);
  const speedColor = st === 'on' ? c.accentInk : st === 'slow' || st === 'fast' ? c.warn : c.text;
  const sp = U.speed(speedMs, units);

  const elapsed = elapsedMs(rec, now);
  const avg = rec.movingMs > 5000 ? rec.distanceM / (rec.movingMs / 1000) : null;

  const onStart = async () => {
    haptic('heavy');
    await requestRecordingNotification();
    await recorder.start();
  };
  const onFinish = async () => {
    const id = await recorder.stop();
    if (id != null) router.push({ pathname: '/route/[id]', params: { id: String(id), fresh: '1' } });
  };
  const onDiscard = () => {
    Alert.alert('Discard this recording?', 'The path and measurements will be deleted.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => void recorder.discard() },
    ]);
  };

  // ---------- pieces ----------

  const header = (
    <View style={styles.header}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <GpsBadge quality={gps.permission === 'granted' ? quality : 'none'} accuracy={gps.fix?.acc ?? null} />
        {active ? <RecPill paused={rec.status === 'paused'} /> : null}
      </View>
      <Pressable
        onPress={() => {
          haptic('tap');
          if (active) {
            Alert.alert('Profile locked', 'The profile can’t change mid-recording. Finish first to switch.');
            return;
          }
          router.push('/profiles');
        }}
        accessibilityRole="button"
        accessibilityLabel={`Profile: ${profile.name}. Change`}
        style={({ pressed }) => [styles.chip, { backgroundColor: c.surfaceHi, opacity: pressed ? 0.7 : 1 }]}>
        <Feather name={profile.kind === 'ride' ? 'truck' : profile.kind === 'push' ? 'user' : 'tool'} size={15} color={c.textDim} />
        <Text numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 14, color: c.text, maxWidth: 140 }}>
          {active ? rec.profileName : profile.name}
        </Text>
        {!active && profile.measureArea ? (
          <Text style={{ fontFamily: font.medium, fontSize: 13, color: c.textDim }}>
            {U.trimNum(U.lengthToDisplay(profile.swathM, units), 2)} {units === 'metric' ? 'm' : 'ft'}
          </Text>
        ) : null}
        {!active ? <Feather name="chevron-down" size={15} color={c.textDim} /> : null}
      </Pressable>
    </View>
  );

  // Size the read-out to whatever vertical space is left, so it's as big as
  // possible without ever colliding with the band or stats.
  const [midH, setMidH] = useState(0);
  // In landscape the band lives in the right-hand column, so the hero gets the whole left side.
  const bandH = landscape ? 0 : profile.targetSpeedMs != null ? 96 : active ? 0 : 66;
  const fit = midH > 0 ? (midH - bandH - 40) / 1.02 : height * 0.22;
  // Fit the width too, because iOS shrinks overflowing text far more than it needs to.
  // Digits are about 0.47em and the point 0.22em. Allow for at least "00.0", so the
  // size only steps down at 100, not at 10.
  const usable = width - insets.left - insets.right;
  const heroW = landscape ? (usable - 32 - 24) / 2 : usable - 32;
  const heroEm = (Math.max(4, sp.value.length) - 1) * 0.47 + 0.22;
  const heroSize = Math.max(64, Math.min(fit, landscape ? width * 0.3 : usable * 0.5, heroW / heroEm));

  const hero =
    gps.permission !== 'granted' && gps.permission !== 'unknown' ? (
      <PermissionCard blocked={gps.permission === 'blocked'} />
    ) : (
      <View style={{ alignItems: 'center', gap: 2 }}>
        {speedMs == null ? (
          // Same footprint as the number, so nothing jumps when a fix arrives.
          <View
            accessibilityLabel="Waiting for GPS"
            style={{ height: heroSize * 1.02, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
            <Feather name="crosshair" size={Math.min(72, heroSize * 0.3)} color={c.textFaint} />
            <Text style={{ fontFamily: font.semibold, fontSize: 17, color: c.textDim }}>
              {gps.fix ? 'GPS signal lost' : 'Finding GPS…'}
            </Text>
          </View>
        ) : (
        <Text
          accessibilityLabel={`Speed ${sp.value} ${sp.unit}`}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{
            fontFamily: font.num,
            fontSize: heroSize,
            lineHeight: heroSize * 1.02,
            color: stale ? c.textFaint : speedColor,
            fontVariant: ['tabular-nums'],
            letterSpacing: -heroSize * 0.02,
            includeFontPadding: false,
          }}>
          {sp.value}
        </Text>
        )}
        <Text
          style={{
            fontFamily: font.semibold,
            fontSize: 18,
            letterSpacing: 3,
            color: speedMs == null ? 'transparent' : c.textDim,
            marginTop: -heroSize * 0.04,
          }}>
          {sp.unit.toUpperCase()}
        </Text>
      </View>
    );

  const band = profile.targetSpeedMs != null && gps.permission === 'granted' ? (
    <TargetBand speedMs={speedMs} targetMs={profile.targetSpeedMs} toleranceMs={profile.toleranceMs} units={units} />
  ) : gps.permission === 'granted' && !active ? (
    <Pressable
      onPress={() => router.push({ pathname: '/profile/[id]', params: { id: profile.id } })}
      style={({ pressed }) => [styles.setTarget, { borderColor: c.lineStrong, opacity: pressed ? 0.6 : 1 }]}>
      <Feather name="crosshair" size={16} color={c.textDim} />
      <Txt v="small" dim>
        Set a target speed (optional)
      </Txt>
    </Pressable>
  ) : null;

  const area = U.area(rec.coveredM2, units);
  const tiles: { label: string; value: string; unit?: string; sub?: string }[] = active
    ? [
        { label: rec.status === 'paused' ? 'Time · paused' : 'Time', value: U.duration(elapsed) },
        { label: 'Distance', ...U.distance(rec.distanceM, units) },
        ...(rec.measureArea
          ? [{ label: 'Area', value: area.value, unit: area.unit, sub: `${area.secondary.value} ${area.secondary.unit}` }]
          : []),
        rec.rateLHa
          ? { label: 'Product', ...U.volume((rec.rateLHa * rec.coveredM2) / 10_000, units), sub: `at ${U.rate(rec.rateLHa, units).value} ${U.rateUnit(units)}` }
          : { label: 'Avg moving', ...U.speed(avg, units) },
        ...(rec.measureArea ? [] : [{ label: 'Max speed', ...U.speed(rec.maxSpeedMs, units) }]),
      ]
    : [
        {
          label: 'Heading',
          value: gps.fix?.heading != null && !stale ? `${Math.round(gps.fix.heading)}°` : '–',
          unit: gps.fix?.heading != null && !stale ? compassLabel(gps.fix.heading) : undefined,
        },
        {
          label: 'Altitude',
          ...(gps.fix?.alt != null && !stale ? U.length(gps.fix.alt, units, 0) : { value: '–', unit: undefined }),
        },
      ];

  const grid = (
    <View style={[styles.grid, { borderColor: c.line, backgroundColor: c.surface }]}>
      {tiles.map((t, i) => (
        <View
          key={t.label}
          style={[
            styles.tile,
            compact && { paddingVertical: 8, gap: 2 },
            {
              width: '50%',
              borderColor: c.line,
              borderRightWidth: i % 2 === 0 ? StyleSheet.hairlineWidth : 0,
              borderTopWidth: i >= 2 ? StyleSheet.hairlineWidth : 0,
            },
          ]}>
          <Txt v="label" faint>
            {t.label}
          </Txt>
          <Readout value={t.value} unit={t.unit} size={compact ? 26 : 34} />
          {t.sub && !compact ? (
            <Txt v="small" faint numberOfLines={1} style={{ marginTop: -2 }}>
              {t.sub}
            </Txt>
          ) : null}
        </View>
      ))}
    </View>
  );

  const controls =
    rec.status === 'idle' ? (
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <IconButton icon="map" label="Open map" size={64} onPress={() => router.push('/map')} />
        <Pressable
          onPress={onStart}
          disabled={gps.permission !== 'granted'}
          accessibilityRole="button"
          accessibilityLabel="Start recording"
          style={({ pressed }) => [
            styles.startBtn,
            { backgroundColor: c.accent, opacity: gps.permission !== 'granted' ? 0.35 : pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] },
          ]}>
          <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: '#E0281B', borderWidth: 2, borderColor: c.onAccent }} />
          <Text style={{ fontFamily: font.bold, fontSize: 19, color: c.onAccent }}>Start recording</Text>
        </Pressable>
      </View>
    ) : compact ? (
      // One row, so nothing ever needs scrolling on a mounted phone.
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <IconButton icon="map" label="Open map" size={52} onPress={() => router.push('/map')} />
          {rec.status === 'recording' ? (
            <Button label="Pause" icon="pause" size="md" style={{ flex: 1 }} onPress={() => void recorder.pause()} />
          ) : (
            <Button label="Resume" icon="play" size="md" variant="primary" style={{ flex: 1 }} onPress={() => void recorder.resume()} />
          )}
          <HoldButton label="Hold to finish" holdLabel="Holding…" icon="square" onComplete={onFinish} compact style={{ flex: 1.6, height: 52 }} />
        </View>
        {rec.status === 'paused' ? (
          <Pressable onPress={onDiscard} hitSlop={8} style={{ alignSelf: 'center', paddingVertical: 2 }}>
            <Txt v="small" faint>
              Discard recording
            </Txt>
          </Pressable>
        ) : null}
      </View>
    ) : (
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <IconButton icon="map" label="Open map" size={64} onPress={() => router.push('/map')} />
          {rec.status === 'recording' ? (
            <Button label="Pause" icon="pause" size="lg" style={{ flex: 1 }} onPress={() => void recorder.pause()} />
          ) : (
            <Button label="Resume" icon="play" size="lg" variant="primary" style={{ flex: 1 }} onPress={() => void recorder.resume()} />
          )}
        </View>
        <HoldButton label="Hold to finish" holdLabel="Keep holding to finish…" icon="square" onComplete={onFinish} />
        {rec.status === 'paused' ? (
          <Pressable onPress={onDiscard} hitSlop={8} style={{ alignSelf: 'center', paddingVertical: 4 }}>
            <Txt v="small" faint>
              Discard recording
            </Txt>
          </Pressable>
        ) : null}
      </View>
    );

  const warning = gps.reducedAccuracy ? (
    <Pressable onPress={() => void Linking.openSettings()} style={[styles.banner, { backgroundColor: c.warnSoft }]}>
      <Feather name="alert-triangle" size={16} color={c.warn} />
      <Txt v="small" color={c.warn} style={{ flex: 1 }}>
        Precise location is off, so speed and distance will be wrong. Tap to turn it on.
      </Txt>
    </Pressable>
  ) : null;

  if (landscape) {
    return (
      <View style={[styles.root, { backgroundColor: c.bg, paddingTop: insets.top + 8, paddingLeft: insets.left + 16, paddingRight: insets.right + 16 }]}>
        <View style={{ flex: 1, flexDirection: 'row', gap: 24 }}>
          <View style={{ flex: 1, gap: 12 }}>
            {header}
            {warning}
            <View onLayout={(e) => setMidH(e.nativeEvent.layout.height)} style={{ flex: 1, justifyContent: 'center' }}>
              {hero}
            </View>
          </View>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ gap: 14, paddingBottom: 14, flexGrow: 1, justifyContent: 'space-between' }}>
            {band ?? <View />}
            <View style={{ gap: 14 }}>
              {gps.permission === 'granted' ? grid : null}
              {controls}
            </View>
          </ScrollView>
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.root,
        // iPhone Duo puts the status bar down one side, leaving little or no top inset.
        { backgroundColor: c.bg, paddingTop: Math.max(insets.top + 6, 14), paddingLeft: insets.left, paddingRight: insets.right },
      ]}>
      <View style={{ paddingHorizontal: 16, gap: 10 }}>
        {header}
        {warning}
      </View>
      <View
        onLayout={(e) => setMidH(e.nativeEvent.layout.height)}
        style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 16, gap: 18, overflow: 'hidden' }}>
        {hero}
        {band}
      </View>
      <View style={{ paddingHorizontal: 16, gap: 14, paddingBottom: 14 }}>
        {gps.permission === 'granted' ? grid : null}
        {controls}
      </View>
    </View>
  );
}

function PermissionCard({ blocked }: { blocked: boolean }) {
  const c = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 14, paddingHorizontal: 12 }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name="navigation" size={30} color={c.accentInk} />
      </View>
      <Txt v="title" center>
        Location needed
      </Txt>
      <Txt dim center style={{ maxWidth: 320 }}>
        Traverse uses GPS to show your speed and measure routes. Everything stays on this phone.
      </Txt>
      <Button
        label={blocked ? 'Open Settings' : 'Allow location'}
        variant="primary"
        icon={blocked ? 'settings' : 'check'}
        style={{ alignSelf: 'stretch', marginTop: 6 }}
        onPress={() => void requestPermission()}
      />
      {blocked ? (
        <Txt v="small" faint center>
          Location access was turned off. Enable it for Traverse in Settings, with Precise Location on.
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 40 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 34, paddingHorizontal: 12, borderRadius: radius.pill, flexShrink: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  tile: { paddingHorizontal: 16, paddingVertical: 12, gap: 4 },
  startBtn: { flex: 1, height: 64, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  setTarget: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 44, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed' },
  banner: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderRadius: radius.md },
});
