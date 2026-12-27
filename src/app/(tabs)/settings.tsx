import Constants from 'expo-constants';
import { router } from 'expo-router';
import { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card, Feather, ListRow, SectionLabel, Segmented, Stepper, Toggle, Txt } from '@/components/ui';
import * as U from '@/lib/units';
import { MapStyle, Smoothing, ThemePref, useSettings } from '@/state/settings';
import { radius, useTheme } from '@/theme';

/** Lets a line wrap between items but never inside "400 L/ha". */
const keepTogether = (t: string) => t.replace(/ /g, '\u00a0').replace(/\//g, '\u2060/\u2060');

export default function SettingsScreen() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const s = useSettings();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{
        paddingTop: insets.top + 16,
        paddingLeft: insets.left + 16,
        paddingRight: insets.right + 16,
        paddingBottom: 40,
        gap: 26,
      }}>
      <Txt v="title">Settings</Txt>

      <View>
        <SectionLabel>Profiles</SectionLabel>
        <Card padded={false}>
          {s.profiles.map((p) => (
            <ListRow
              key={p.id}
              icon={p.kind === 'ride' ? 'truck' : p.kind === 'push' ? 'user' : 'tool'}
              label={p.name}
              detail={[
                p.measureArea ? `${U.length(p.swathM, s.units, 2).value} ${U.length(p.swathM, s.units).unit} swath` : 'Speed and distance',
                p.targetSpeedMs != null ? `target ${U.speed(p.targetSpeedMs, s.units).value} ${U.speedUnit(s.units)}` : null,
                p.measureArea && p.rateLHa != null ? `${U.rate(p.rateLHa, s.units).value} ${U.rateUnit(s.units)}` : null,
              ]
                .filter((x): x is string => x != null)
                .map(keepTogether)
                .join(' · ')}
              right={
                p.id === s.activeProfileId ? (
                  <View style={[styles.activeTag, { backgroundColor: c.accentSoft }]}>
                    <Txt v="label" color={c.accentInk} style={{ fontSize: 11 }}>
                      In use
                    </Txt>
                  </View>
                ) : (
                  <Feather name="chevron-right" size={18} color={c.textFaint} />
                )
              }
              onPress={() => router.push({ pathname: '/profile/[id]', params: { id: p.id } })}
            />
          ))}
          <ListRow icon="plus" label="Add profile" last onPress={() => router.push({ pathname: '/profile/[id]', params: { id: 'new' } })} />
        </Card>
      </View>

      <View>
        <SectionLabel>Display</SectionLabel>
        <Card padded={false}>
          <Block label="Theme" detail="Dark uses true black, ideal for OLED screens.">
            <Segmented<ThemePref>
              value={s.theme}
              onChange={(v) => s.set('theme', v)}
              options={[
                { value: 'dark', label: 'Dark' },
                { value: 'light', label: 'Light' },
                { value: 'system', label: 'System' },
              ]}
            />
          </Block>
          <ListRow
            label="Dark while recording"
            detail="Switch to the black theme whenever a route is recording."
            right={<Toggle value={s.darkWhileRecording} onChange={(v) => s.set('darkWhileRecording', v)} />}
          />
          <Block label="Units">
            <Segmented<U.UnitSystem>
              value={s.units}
              onChange={(v) => s.set('units', v)}
              options={[
                { value: 'metric', label: 'Metric (km/h, ha, L)' },
                { value: 'imperial', label: 'US (mph, ac, gal)' },
              ]}
            />
          </Block>
          <Block label="Map">
            <Segmented<MapStyle>
              value={s.mapStyle}
              onChange={(v) => s.set('mapStyle', v)}
              options={[
                { value: 'hybrid', label: 'Satellite' },
                { value: 'standard', label: 'Street' },
              ]}
            />
          </Block>
          <ListRow
            label="Keep screen on"
            detail="On the Drive screen and while recording."
            right={<Toggle value={s.keepAwake} onChange={(v) => s.set('keepAwake', v)} />}
          />
          <ListRow label="Haptics" last right={<Toggle value={s.haptics} onChange={(v) => s.set('haptics', v)} />} />
        </Card>
      </View>

      <View>
        <SectionLabel>GPS</SectionLabel>
        <Card padded={false}>
          <Block label="Speed smoothing" detail="Low steadies the number without lag. High suits rough ground or a bumpy ride.">
            <Segmented<Smoothing>
              value={s.smoothing}
              onChange={(v) => s.set('smoothing', v)}
              options={[
                { value: 'off', label: 'Off' },
                { value: 'low', label: 'Low' },
                { value: 'high', label: 'High' },
              ]}
            />
          </Block>
          <View style={[styles.block, { borderBottomWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="bodyStrong">Accuracy filter</Txt>
              <Txt v="small" dim>
                Ignore fixes less accurate than this when measuring distance and area.
              </Txt>
            </View>
            <Stepper value={s.maxAccuracyM} step={5} min={5} max={100} format={(v) => String(v)} unit="m" onChange={(v) => s.set('maxAccuracyM', v)} />
          </View>
        </Card>
        <Txt v="small" faint style={{ paddingHorizontal: 4, marginTop: 10 }}>
          Traverse asks the phone for its highest-accuracy navigation GPS mode with automatic pausing off, so iPhones don’t drop to zero when moving slowly.
          Keep the phone where it can see the sky.
        </Txt>
      </View>

      <View>
        <SectionLabel>About</SectionLabel>
        <Card padded={false}>
          <ListRow icon="shield" label="Private by design" detail="No accounts, no cloud. Routes are stored only on this phone. Export them when you need to." />
          <ListRow icon="info" label="Version" value={Constants.expoConfig?.version ?? '1.0.0'} last />
        </Card>
      </View>
    </ScrollView>
  );
}

function Block({ label, detail, children }: { label: string; detail?: string; children: ReactNode }) {
  const c = useTheme();
  return (
    <View style={[styles.block, { borderBottomColor: c.line }]}>
      <View style={{ gap: 2 }}>
        <Txt v="bodyStrong">{label}</Txt>
        {detail ? (
          <Txt v="small" dim>
            {detail}
          </Txt>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { padding: 16, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  activeTag: { paddingHorizontal: 9, height: 24, borderRadius: radius.pill, justifyContent: 'center' },
});
