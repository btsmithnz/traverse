import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Feather, haptic, Txt } from '@/components/ui';
import * as U from '@/lib/units';
import { useSettings } from '@/state/settings';
import { radius, useTheme } from '@/theme';

// Sheets don't always reach the sides of the screen, so SafeAreaView measures
// where this one really sits instead of using the window's insets.
const SIDES = ['left', 'right'] as const;

/** Quick profile switcher, opened from the chip on the Drive screen. */
export default function ProfilesSheet() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { profiles, activeProfileId, setActiveProfile, units } = useSettings();

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: 24, paddingBottom: insets.bottom + 24 }}>
      <SafeAreaView edges={SIDES} style={{ paddingHorizontal: 16, gap: 10 }}>
        <Txt v="heading" style={{ marginBottom: 6, paddingHorizontal: 4 }}>
          Profiles
        </Txt>
        {profiles.map((p) => {
          const on = p.id === activeProfileId;
          return (
            <Pressable
              key={p.id}
              onPress={() => {
                haptic('tap');
                setActiveProfile(p.id);
                router.back();
              }}
              style={({ pressed }) => [
                styles.row,
                { backgroundColor: pressed ? c.surfaceHi : c.surface, borderColor: on ? c.accent : c.line, borderWidth: on ? 1.5 : StyleSheet.hairlineWidth },
              ]}>
              <View style={[styles.icon, { backgroundColor: on ? c.accent : c.surfaceHi }]}>
                <Feather name={p.kind === 'ride' ? 'truck' : p.kind === 'push' ? 'user' : 'tool'} size={20} color={on ? c.onAccent : c.textDim} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="bodyStrong">{p.name}</Txt>
                <Txt v="small" dim>
                  {p.measureArea ? `${U.length(p.swathM, units, 2).value} ${U.length(p.swathM, units).unit} swath` : 'Speed and distance'}
                  {p.targetSpeedMs != null ? ` · target ${U.speed(p.targetSpeedMs, units).value} ${U.speedUnit(units)}` : ''}
                </Txt>
              </View>
              <Pressable
                hitSlop={10}
                accessibilityLabel={`Edit ${p.name}`}
                onPress={() => router.push({ pathname: '/profile/[id]', params: { id: p.id } })}
                style={({ pressed }) => [styles.edit, { backgroundColor: pressed ? c.lineStrong : c.surfaceHi }]}>
                <Feather name="edit-2" size={16} color={c.text} />
              </Pressable>
            </Pressable>
          );
        })}
        <Button label="Add profile" icon="plus" variant="ghost" style={{ marginTop: 6 }} onPress={() => router.push({ pathname: '/profile/[id]', params: { id: 'new' } })} />
      </SafeAreaView>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: radius.lg },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  edit: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
