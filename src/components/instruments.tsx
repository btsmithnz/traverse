import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { makeProjector } from '@/lib/geo';
import { msToSpeed, speedUnit, trimNum, UnitSystem } from '@/lib/units';
import { FixQuality } from '@/location/gps';
import { font, radius, useTheme } from '@/theme';

import { Feather, haptic, Txt } from './ui';

// ---------- GPS badge ----------

export function GpsBadge({ quality, accuracy, compact }: { quality: FixQuality; accuracy: number | null; compact?: boolean }) {
  const c = useTheme();
  const color =
    quality === 'good' ? c.accentInk : quality === 'fair' ? c.warn : quality === 'poor' || quality === 'stale' ? c.rec : c.textFaint;
  const label =
    quality === 'none'
      ? 'Finding GPS'
      : quality === 'stale'
        ? 'GPS lost'
        : `GPS ±${accuracy != null ? (accuracy < 10 ? accuracy.toFixed(1) : Math.round(accuracy)) : '–'} m`;
  const bars = quality === 'good' ? 3 : quality === 'fair' ? 2 : quality === 'poor' ? 1 : 0;
  const [pulse] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (quality !== 'none' && quality !== 'stale') return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.35, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      pulse.setValue(1);
    };
  }, [quality, pulse]);

  return (
    <Animated.View
      // Remount when leaving the searching state so the native opacity resets.
      key={quality === 'none' || quality === 'stale' ? 'searching' : 'fixed'}
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        height: compact ? 30 : 34,
        paddingHorizontal: 12,
        borderRadius: radius.pill,
        backgroundColor: c.surfaceHi,
        opacity: quality === 'none' || quality === 'stale' ? pulse : 1,
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 12 }}>
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            style={{ width: 3, height: 5 + i * 3.5, borderRadius: 1, backgroundColor: i < bars ? color : c.lineStrong }}
          />
        ))}
      </View>
      <Text style={{ fontFamily: font.semibold, fontSize: 13, color: quality === 'good' ? c.text : color, fontVariant: ['tabular-nums'] }}>
        {label}
      </Text>
    </Animated.View>
  );
}

// ---------- Target speed band ----------

export type TargetState = 'none' | 'on' | 'slow' | 'fast';

export function targetState(speedMs: number | null, target: number | null, tol: number): TargetState {
  if (target == null || speedMs == null) return 'none';
  if (speedMs < target - tol) return 'slow';
  if (speedMs > target + tol) return 'fast';
  return 'on';
}

/**
 * Horizontal "hold the needle in the box" instrument. Easier to read at a
 * glance than a dial when what you care about is staying inside a window.
 */
export function TargetBand({
  speedMs,
  targetMs,
  toleranceMs,
  units,
}: {
  speedMs: number | null;
  targetMs: number;
  toleranceMs: number;
  units: UnitSystem;
}) {
  const c = useTheme();
  const [w, setW] = useState(0);
  const span = Math.max(toleranceMs * 3, targetMs * 0.3, 0.4);
  const lo = Math.max(0, targetMs - span);
  const hi = targetMs + span;
  const frac = (v: number) => Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  const [pos] = useState(() => new Animated.Value(0.5));
  const st = targetState(speedMs, targetMs, toleranceMs);

  useEffect(() => {
    Animated.timing(pos, {
      toValue: speedMs == null ? 0 : frac(speedMs),
      duration: 450,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  });

  const prevState = useRef(st);
  useEffect(() => {
    if (prevState.current !== st && prevState.current !== 'none' && st !== 'none') haptic(st === 'on' ? 'tap' : 'warning');
    prevState.current = st;
  }, [st]);

  const zoneL = frac(targetMs - toleranceMs);
  const zoneR = frac(targetMs + toleranceMs);
  const markerColor = st === 'on' ? c.accent : st === 'none' ? c.textFaint : c.warn;
  const delta = speedMs == null ? 0 : msToSpeed(Math.abs(speedMs - targetMs), units);
  const H = 46;

  return (
    <View style={{ gap: 12 }}>
      <View
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        style={{ height: H, borderRadius: 12, backgroundColor: c.surfaceHi, overflow: 'hidden', justifyContent: 'center' }}>
        {/* ticks */}
        {Array.from({ length: 13 }).map((_, i) => (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: `${(i / 12) * 100}%`,
              width: StyleSheet.hairlineWidth * 2,
              height: i % 3 === 0 ? 14 : 8,
              bottom: 0,
              backgroundColor: c.lineStrong,
            }}
          />
        ))}
        <View
          style={{
            position: 'absolute',
            left: `${zoneL * 100}%`,
            width: `${(zoneR - zoneL) * 100}%`,
            top: 0,
            bottom: 0,
            backgroundColor: c.accentSoft,
            borderLeftWidth: 2,
            borderRightWidth: 2,
            borderColor: c.accent,
          }}
        />
        {w > 0 && speedMs != null ? (
          <Animated.View
            style={{
              position: 'absolute',
              left: -5,
              top: 5,
              bottom: 5,
              width: 10,
              borderRadius: 5,
              backgroundColor: markerColor,
              transform: [{ translateX: pos.interpolate({ inputRange: [0, 1], outputRange: [5, w - 5] }) }],
              shadowColor: '#000',
              shadowOpacity: 0.5,
              shadowRadius: 4,
            }}
          />
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Txt v="label" color={st === 'on' ? c.accentInk : st === 'none' ? c.textFaint : c.warn} style={{ fontSize: 14 }}>
          {st === 'on'
            ? 'On target'
            : st === 'slow'
              ? `Speed up  ${trimNum(delta, 1)}`
              : st === 'fast'
                ? `Slow down  ${trimNum(delta, 1)}`
                : 'Waiting for speed'}
        </Txt>
        <Txt v="label" faint style={{ fontSize: 13 }}>
          Target {msToSpeed(targetMs, units).toFixed(1)} ±{msToSpeed(toleranceMs, units).toFixed(1)} {speedUnit(units)}
        </Txt>
      </View>
    </View>
  );
}

// ---------- Route thumbnail ----------

/** Tiny vector drawing of a route's shape — no map tiles, instant to render. */
export function RouteThumb({ preview, size = 64 }: { preview: [number, number][][]; size?: number }) {
  const c = useTheme();
  const pts = preview.flat();
  if (pts.length < 2) {
    return (
      <View style={{ width: size, height: size, borderRadius: radius.sm, backgroundColor: c.surfaceHi, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name="map-pin" size={18} color={c.textFaint} />
      </View>
    );
  }
  const proj = makeProjector({ latitude: pts[0][0], longitude: pts[0][1] });
  const xy = preview.map((run) => run.map(([la, lo]) => proj.toXY({ latitude: la, longitude: lo })));
  const flat = xy.flat();
  const minX = Math.min(...flat.map((p) => p.x));
  const maxX = Math.max(...flat.map((p) => p.x));
  const minY = Math.min(...flat.map((p) => p.y));
  const maxY = Math.max(...flat.map((p) => p.y));
  const pad = 9;
  const span = Math.max(maxX - minX, maxY - minY, 1);
  const k = (size - pad * 2) / span;
  const ox = pad + ((size - pad * 2) - (maxX - minX) * k) / 2;
  const oy = pad + ((size - pad * 2) - (maxY - minY) * k) / 2;
  const d = xy
    .map((run) => run.map((p, i) => `${i ? 'L' : 'M'}${(ox + (p.x - minX) * k).toFixed(1)} ${(oy + (maxY - p.y) * k).toFixed(1)}`).join(''))
    .join('');
  return (
    <View style={{ width: size, height: size, borderRadius: radius.sm, backgroundColor: c.scheme === 'dark' ? '#0A1206' : '#E4EEDA' }}>
      <Svg width={size} height={size}>
        <Path d={d} stroke={c.scheme === 'dark' ? c.accent : c.accentInk} strokeWidth={1.75} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      </Svg>
    </View>
  );
}

// ---------- Recording pill ----------

export function RecPill({ paused, onPress }: { paused: boolean; onPress?: () => void }) {
  const c = useTheme();
  const [blink] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (paused) {
      blink.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(blink, { toValue: 0.2, duration: 800, useNativeDriver: true }),
        Animated.timing(blink, { toValue: 1, duration: 800, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [paused, blink]);
  const color = paused ? c.warn : c.rec;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        height: 34,
        paddingHorizontal: 12,
        borderRadius: radius.pill,
        backgroundColor: paused ? c.warnSoft : c.recSoft,
      }}>
      <Animated.View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: color, opacity: blink }} />
      <Text style={{ fontFamily: font.bold, fontSize: 13, letterSpacing: 1.4, color }}>{paused ? 'PAUSED' : 'REC'}</Text>
    </Pressable>
  );
}
