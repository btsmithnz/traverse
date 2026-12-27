import { router, useLocalSearchParams } from 'expo-router';
import { ReactNode, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, Divider, Feather, haptic, NumberField, Readout, SectionLabel, Segmented, Stepper, Toggle, Txt } from '@/components/ui';
import * as U from '@/lib/units';
import { EquipmentKind, newProfileId, Profile, useSettings } from '@/state/settings';
import { font, radius, useTheme } from '@/theme';

const KMH = 1 / 3.6;

// Sheets don't always reach the sides of the screen, so SafeAreaView measures
// where this one really sits instead of using the window's insets.
const SIDES = ['left', 'right'] as const;

export default function ProfileEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { profiles, upsertProfile, deleteProfile, units, activeProfileId, setActiveProfile } = useSettings();
  const existing = profiles.find((p) => p.id === id);
  const isNew = !existing;

  const [draft, setDraft] = useState<Profile>(
    () =>
      existing ?? {
        id: newProfileId(),
        name: '',
        kind: 'push',
        measureArea: false,
        swathM: 1,
        targetSpeedMs: null,
        toleranceMs: 0.5 * KMH,
        rateLHa: null,
      },
  );
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const speedStep = units === 'metric' ? 0.1 : 0.1;
  const targetDisplay = draft.targetSpeedMs != null ? U.msToSpeed(draft.targetSpeedMs, units) : 5;
  const flow =
    draft.rateLHa != null && draft.targetSpeedMs != null ? U.requiredFlowLMin(draft.rateLHa, draft.targetSpeedMs, draft.swathM) : null;

  const save = () => {
    const name = draft.name.trim() || (draft.kind === 'ride' ? 'Vehicle' : draft.kind === 'push' ? 'On foot' : 'Profile');
    upsertProfile({ ...draft, name });
    if (isNew) setActiveProfile(draft.id);
    haptic('success');
    router.back();
  };

  const remove = () => {
    if (profiles.length <= 1) {
      Alert.alert('Keep at least one', 'You need at least one profile.');
      return;
    }
    Alert.alert(`Delete ${existing?.name}?`, 'Saved routes keep their measurements.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteProfile(draft.id);
          router.back();
        },
      },
    ]);
  };

  const lengthUnit = units === 'metric' ? 'm' : 'ft';

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SafeAreaView edges={SIDES} style={[styles.bar, { paddingTop: Platform.OS === 'android' ? insets.top + 8 : 14, borderBottomColor: c.line }]}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Txt dim>Cancel</Txt>
        </Pressable>
        <Txt v="bodyStrong">{isNew ? 'New profile' : 'Edit profile'}</Txt>
        <Pressable onPress={save} hitSlop={10}>
          <Txt v="bodyStrong" color={c.accentInk}>
            Save
          </Txt>
        </Pressable>
      </SafeAreaView>
      <ScrollView contentContainerStyle={{ paddingTop: 16, paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled">
        <SafeAreaView edges={SIDES} style={{ paddingHorizontal: 16, gap: 24 }}>
          <View style={{ gap: 12 }}>
            <TextInput
              value={draft.name}
              onChangeText={(v) => set('name', v)}
              placeholder="Name, e.g. Bike or Ride-on boom"
              placeholderTextColor={c.textFaint}
              autoFocus={isNew}
              selectionColor={c.accentInk}
              style={{ fontFamily: font.bold, fontSize: 26, color: c.text, paddingVertical: 6 }}
            />
            <Segmented<EquipmentKind>
              value={draft.kind}
              onChange={(v) => set('kind', v)}
              options={[
                { value: 'push', label: 'On foot' },
                { value: 'ride', label: 'Vehicle' },
                { value: 'other', label: 'Other' },
              ]}
            />
          </View>

          <View>
            <SectionLabel>Target speed</SectionLabel>
            <Card style={{ gap: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt v="bodyStrong">Show target on Drive screen</Txt>
                  <Txt v="small" dim>
                    A band shows whether you’re in your speed window.
                  </Txt>
                </View>
                <Toggle value={draft.targetSpeedMs != null} onChange={(on) => set('targetSpeedMs', on ? U.speedToMs(targetDisplay, units) : null)} />
              </View>
              {draft.targetSpeedMs != null ? (
                <>
                  <Divider />
                  <Row label="Target">
                    <Stepper
                      value={Number(targetDisplay.toFixed(1))}
                      step={speedStep}
                      min={0.5}
                      max={40}
                      format={(v) => v.toFixed(1)}
                      unit={U.speedUnit(units)}
                      onChange={(v) => set('targetSpeedMs', U.speedToMs(v, units))}
                    />
                  </Row>
                  <Row label="Window ±">
                    <Stepper
                      value={Number(U.msToSpeed(draft.toleranceMs, units).toFixed(1))}
                      step={0.1}
                      min={0.1}
                      max={5}
                      format={(v) => v.toFixed(1)}
                      unit={U.speedUnit(units)}
                      onChange={(v) => set('toleranceMs', U.speedToMs(v, units))}
                    />
                  </Row>
                </>
              ) : null}
            </Card>
          </View>

          <View>
            <SectionLabel>Field work</SectionLabel>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="bodyStrong">Measure area</Txt>
                <Txt v="small" dim>
                  For spraying, spreading or mowing. Shows the area you cover as you record.
                </Txt>
              </View>
              <Toggle value={draft.measureArea} onChange={(on) => set('measureArea', on)} />
            </Card>
          </View>

          {draft.measureArea ? (
            <>
              <View>
                <SectionLabel>Swath width</SectionLabel>
                <Card style={{ gap: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Txt v="small" dim style={{ flex: 1, paddingRight: 12 }}>
                      The width you cover in one pass, such as a spray boom, spreader or mower deck. Used for swath area.
                    </Txt>
                    <Stepper
                      value={U.lengthToDisplay(draft.swathM, units)}
                      step={units === 'metric' ? 0.1 : 0.5}
                      min={units === 'metric' ? 0.1 : 0.5}
                      max={units === 'metric' ? 40 : 130}
                      format={(v) => U.trimNum(v, 2)}
                      unit={lengthUnit}
                      onChange={(v) => set('swathM', U.lengthFromDisplay(v, units))}
                    />
                  </View>
                </Card>
              </View>

              <View>
                <SectionLabel>Application rate</SectionLabel>
                <Card style={{ gap: 14 }}>
                  <Txt v="small" dim>
                    Optional, for spraying or spreading. Shows the product needed while recording and on each route.
                  </Txt>
                  <NumberField
                    value={draft.rateLHa != null ? Number(U.rateToDisplay(draft.rateLHa, units).toFixed(2)) : null}
                    onChange={(v) => set('rateLHa', v != null && v > 0 ? U.rateFromDisplay(v, units) : null)}
                    unit={U.rateUnit(units)}
                    placeholder="e.g. 400"
                  />
                  {flow != null ? (
                    <View style={[styles.calc, { backgroundColor: c.accentSoft }]}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Feather name="droplet" size={15} color={c.accentInk} />
                        <Txt v="label" color={c.accentInk}>
                          Calibration
                        </Txt>
                      </View>
                      <Readout value={U.volume(flow, units).value} unit={`${U.volumeUnit(units)}/min total`} size={34} color={c.accentInk} unitColor={c.accentInk} />
                      <Txt v="small" dim>
                        Total output needed across the boom to apply {U.rate(draft.rateLHa!, units).value} {U.rateUnit(units)} at{' '}
                        {U.speed(draft.targetSpeedMs, units).value} {U.speedUnit(units)} over {U.trimNum(U.lengthToDisplay(draft.swathM, units), 2)} {lengthUnit}.
                      </Txt>
                    </View>
                  ) : draft.rateLHa != null ? (
                    <Txt v="small" faint>
                      Set a target speed to see the nozzle output this needs.
                    </Txt>
                  ) : null}
                </Card>
              </View>
            </>
          ) : null}

          {!isNew ? (
            <View style={{ gap: 10 }}>
              {activeProfileId !== draft.id ? (
                <Button
                  label="Use this profile"
                  icon="check"
                  onPress={() => {
                    upsertProfile(draft);
                    setActiveProfile(draft.id);
                    router.back();
                  }}
                />
              ) : null}
              <Button label="Delete profile" icon="trash-2" variant="danger" onPress={remove} />
            </View>
          ) : null}
        </SafeAreaView>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Txt v="bodyStrong">{label}</Txt>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  calc: { borderRadius: radius.md, padding: 14, gap: 6 },
});
