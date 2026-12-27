import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RouteThumb } from '@/components/instruments';
import { Feather, haptic, Readout, Txt } from '@/components/ui';
import { listRoutes, RouteRow } from '@/db';
import { routeTitle } from '@/lib/export';
import * as U from '@/lib/units';
import { useSettings } from '@/state/settings';
import { radius, useTheme } from '@/theme';

function startOfWeek(d = new Date()) {
  const x = new Date(d);
  const day = (x.getDay() + 6) % 7; // Monday = 0
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - day);
  return x.getTime();
}

export default function RoutesScreen() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const units = useSettings((s) => s.units);
  const [routes, setRoutes] = useState<RouteRow[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      void listRoutes().then((r) => alive && setRoutes(r));
      return () => {
        alive = false;
      };
    }, []),
  );

  const week = useMemo(() => {
    const since = startOfWeek();
    const list = (routes ?? []).filter((r) => r.started_at >= since);
    return {
      count: list.length,
      distance: list.reduce((s, r) => s + r.distance_m, 0),
      area: list.reduce((s, r) => s + (r.measure_area ? r.covered_m2 ?? 0 : 0), 0),
      time: list.reduce((s, r) => s + r.active_ms, 0),
    };
  }, [routes]);

  const header = (
    <View style={{ gap: 18, paddingBottom: 18 }}>
      <Txt v="title">Routes</Txt>
      {routes && routes.length > 0 ? (
        <View style={[styles.week, { backgroundColor: c.surface, borderColor: c.line }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Txt v="label" dim>
              This week
            </Txt>
            <Txt v="small" faint>
              {week.count} {week.count === 1 ? 'route' : 'routes'} · {U.durationWords(week.time)}
            </Txt>
          </View>
          <View style={{ flexDirection: 'row', gap: 24 }}>
            <Readout {...U.distance(week.distance, units)} size={34} weight="numBold" />
            {week.area > 0 ? <Readout {...U.area(week.area, units)} size={34} color={c.textDim} /> : null}
          </View>
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <FlatList
        data={routes ?? []}
        keyExtractor={(r) => String(r.id)}
        contentContainerStyle={{
          paddingTop: insets.top + 16,
          paddingLeft: insets.left + 16,
          paddingRight: insets.right + 16,
          paddingBottom: 24,
          flexGrow: 1,
        }}
        ListHeaderComponent={header}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        ListEmptyComponent={routes ? <Empty /> : undefined}
        renderItem={({ item }) => <RouteCard r={item} />}
      />
    </View>
  );
}

function RouteCard({ r }: { r: RouteRow }) {
  const c = useTheme();
  const units = useSettings((s) => s.units);
  const preview = useMemo<[number, number][][]>(() => {
    try {
      return r.preview ? JSON.parse(r.preview) : [];
    } catch {
      return [];
    }
  }, [r.preview]);
  const area = r.measure_area && r.covered_m2 != null ? U.area(r.covered_m2, units) : null;
  const dist = U.distance(r.distance_m, units);
  return (
    <Pressable
      onPress={() => {
        haptic('tap');
        router.push({ pathname: '/route/[id]', params: { id: String(r.id) } });
      }}
      style={({ pressed }) => [styles.card, { backgroundColor: pressed ? c.surfaceHi : c.surface, borderColor: c.line }]}>
      <RouteThumb preview={preview} size={68} />
      <View style={{ flex: 1, gap: 5 }}>
        <Txt v="bodyStrong" numberOfLines={1}>
          {routeTitle(r)}
        </Txt>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 14 }}>
          <Readout value={dist.value} unit={dist.unit} size={22} />
          {area ? <Readout value={area.value} unit={area.unit} size={22} color={c.textDim} /> : null}
        </View>
        <Txt v="small" faint numberOfLines={1}>
          {U.durationWords(r.active_ms)}
          {r.profile_name ? ` · ${r.profile_name}` : ''}
        </Txt>
      </View>
      <Feather name="chevron-right" size={18} color={c.textFaint} />
    </Pressable>
  );
}

function Empty() {
  const c = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingBottom: 80, paddingHorizontal: 24 }}>
      <View style={{ width: 84, height: 84, borderRadius: 24, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: c.line }}>
        <Feather name="git-commit" size={30} color={c.accentInk} />
      </View>
      <Txt v="heading" center>
        No routes yet
      </Txt>
      <Txt dim center>
        Tap Start recording on the Drive screen. Speed, distance and path are saved here on your phone.
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  week: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 10 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, paddingRight: 14, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
});
