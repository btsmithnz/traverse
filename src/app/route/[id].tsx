import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RouteMap } from '@/components/route-map';
import { Button, Card, Divider, Feather, haptic, IconButton, NumberField, Readout, SectionLabel, Segmented, Stepper, Txt } from '@/components/ui';
import * as db from '@/db';
import { analyzeTrack, RouteAnalysis } from '@/lib/analyze';
import { ExportFormat, routeTitle, shareRoute } from '@/lib/export';
import type { TrackPoint } from '@/lib/track';
import * as U from '@/lib/units';
import { useSettings } from '@/state/settings';
import { font, radius, useTheme } from '@/theme';

type AreaMethod = 'swath' | 'enclosed' | 'box';

export default function RouteDetail() {
  const { id: idParam, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const id = Number(idParam);
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const units = useSettings((s) => s.units);
  const mapStyle = useSettings((s) => s.mapStyle);
  const maxAcc = useSettings((s) => s.maxAccuracyM);

  const [route, setRoute] = useState<db.RouteRow | null>(() => db.getRoute(id));
  const [points, setPoints] = useState<TrackPoint[] | null>(null);
  const [analysis, setAnalysis] = useState<RouteAnalysis | null>(null);
  const [method, setMethod] = useState<AreaMethod>('swath');
  // Spraying/spreading maths stays out of the way until someone wants it.
  const [appOpen, setAppOpen] = useState(false);
  const [name, setName] = useState(route?.name ?? '');

  useEffect(() => {
    let alive = true;
    void db.getPoints(id).then((p) => alive && setPoints(p));
    return () => {
      alive = false;
    };
  }, [id]);

  // Analysis runs off the first frame so the screen appears instantly.
  const swathM = route?.swath_m ?? 1;
  useEffect(() => {
    if (!points) return;
    const t = setTimeout(() => {
      const a = analyzeTrack(points, swathM, { maxAccuracyM: maxAcc });
      setAnalysis(a);
      db.updateRoute(id, {
        distance_m: a.distanceM,
        covered_m2: a.coveredM2,
        applied_m2: a.appliedM2,
        enclosed_m2: a.enclosedM2,
        box_m2: a.box?.areaM2 ?? null,
        max_speed: a.maxSpeedMs,
        preview: JSON.stringify(a.preview),
      });
    }, 30);
    return () => clearTimeout(t);
  }, [points, swathM, maxAcc, id]);

  const patch = (p: Partial<db.RouteRow>) => {
    db.updateRoute(id, p);
    setRoute((r) => (r ? { ...r, ...p } : r));
  };

  const areaM2 = useMemo(() => {
    if (!analysis) return null;
    return method === 'swath' ? analysis.coveredM2 : method === 'enclosed' ? analysis.enclosedM2 : analysis.box?.areaM2 ?? 0;
  }, [analysis, method]);

  if (!route) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
        <Txt dim>This route no longer exists.</Txt>
        <Button label="Back" onPress={() => router.back()} />
      </View>
    );
  }

  const measureArea = route.measure_area === 1;
  const durationMs = route.active_ms;
  // Average while moving: stops to refill or chat don't drag it down, which
  // matters for the nozzle-flow calculation below.
  const avgMs = analysis && analysis.movingMs > 0 ? analysis.distanceM / (analysis.movingMs / 1000) : null;
  const start = new Date(route.started_at);
  const end = route.ended_at ? new Date(route.ended_at) : null;
  const timeFmt: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };

  const onDelete = () => {
    Alert.alert('Delete this route?', 'Its path and measurements will be permanently removed from this phone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          db.deleteRoute(id);
          haptic('warning');
          router.back();
        },
      },
    ]);
  };

  const onExport = async (f: ExportFormat) => {
    if (!points || !analysis) return;
    try {
      await shareRoute(f, route, points, analysis);
    } catch (e) {
      Alert.alert('Export failed', e instanceof Error ? e.message : String(e));
    }
  };

  const area = areaM2 != null ? U.area(areaM2, units) : null;
  const rateLHa = route.rate_l_ha;
  const volumeL = route.volume_l;
  const ha = areaM2 != null ? areaM2 / 10_000 : null;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
        {/* Map */}
        <View style={{ height: 340 + insets.top, backgroundColor: c.surface }}>
          {analysis ? (
            <RouteMap
              runs={analysis.runs}
              swathM={route.swath_m}
              showSwath={measureArea && method === 'swath'}
              box={measureArea && method === 'box' ? analysis.box?.corners : null}
              mapStyle={mapStyle}
              fitPadding={{ top: insets.top + 60, right: insets.right + 36, bottom: 36, left: insets.left + 36 }}
              fitOnReady
            />
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <ActivityIndicator color={c.accentInk} />
            </View>
          )}
          <View style={[styles.mapBar, { top: insets.top + 10, left: insets.left + 16, right: insets.right + 16 }]} pointerEvents="box-none">
            <IconButton icon="chevron-left" label="Back" tone="overlay" onPress={() => (fresh ? router.replace('/routes') : router.back())} />
            <IconButton
              icon="maximize-2"
              label="Open full-screen map"
              tone="overlay"
              onPress={() => router.push({ pathname: '/map', params: { routeId: String(id), box: method === 'box' ? '1' : '0' } })}
            />
          </View>
        </View>

        <View style={{ paddingLeft: insets.left + 16, paddingRight: insets.right + 16, paddingTop: 18, gap: 22 }}>
          {/* Title */}
          <View style={{ gap: 4 }}>
            {fresh ? (
              <View style={[styles.savedPill, { backgroundColor: c.accentSoft }]}>
                <Feather name="check" size={14} color={c.accentInk} />
                <Txt v="label" color={c.accentInk}>
                  Route saved
                </Txt>
              </View>
            ) : null}
            <TextInput
              value={name}
              onChangeText={setName}
              onEndEditing={() => patch({ name: name.trim() || null })}
              placeholder={routeTitle({ name: null, started_at: route.started_at })}
              placeholderTextColor={c.text}
              returnKeyType="done"
              selectionColor={c.accentInk}
              accessibilityLabel="Route name"
              style={{ fontFamily: font.bold, fontSize: 28, color: c.text, paddingVertical: 2, letterSpacing: -0.3 }}
            />
            <Txt dim>
              {start.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} · {start.toLocaleTimeString(undefined, timeFmt)}
              {end ? `–${end.toLocaleTimeString(undefined, timeFmt)}` : ''}
              {route.profile_name ? ` · ${route.profile_name}` : ''}
            </Txt>
          </View>

          {/* Summary */}
          <View style={[styles.grid, { borderColor: c.line, backgroundColor: c.surface }]}>
            {[
              { label: 'Distance', ...(analysis ? U.distance(analysis.distanceM, units) : { value: '…' }) },
              { label: 'Time', value: U.duration(durationMs) },
              { label: 'Avg moving', ...U.speed(avgMs, units) },
              { label: 'Max speed', ...(analysis ? U.speed(analysis.maxSpeedMs, units) : { value: '…' }) },
            ].map((t, i) => (
              <View
                key={t.label}
                style={{
                  width: '50%',
                  padding: 14,
                  paddingHorizontal: 16,
                  gap: 4,
                  borderColor: c.line,
                  borderRightWidth: i % 2 === 0 ? StyleSheet.hairlineWidth : 0,
                  borderTopWidth: i >= 2 ? StyleSheet.hairlineWidth : 0,
                }}>
                <Txt v="label" faint>
                  {t.label}
                </Txt>
                <Readout value={t.value} unit={'unit' in t ? t.unit : undefined} size={32} />
              </View>
            ))}
          </View>

          {/* Area and application: only for field work, but any route can opt in */}
          {measureArea ? (
            <>
              <View>
                <SectionLabel>Area</SectionLabel>
                <Card style={{ gap: 16 }}>
                  <Segmented<AreaMethod>
                    value={method}
                    onChange={setMethod}
                    options={[
                      { value: 'swath', label: 'Swath' },
                      { value: 'enclosed', label: 'Enclosed' },
                      { value: 'box', label: 'Box' },
                    ]}
                  />
                  {area ? (
                    <View style={{ gap: 2 }}>
                      <Readout value={area.value} unit={area.unit} size={56} weight="numBold" />
                      <Txt dim>
                        {area.secondary.value} {area.secondary.unit}
                      </Txt>
                    </View>
                  ) : (
                    <ActivityIndicator color={c.accentInk} style={{ alignSelf: 'flex-start', height: 60 }} />
                  )}
                  <Txt v="small" dim>
                    {method === 'swath'
                      ? 'Ground covered by your swath width along the path. Overlapping passes are only counted once.'
                      : method === 'enclosed'
                        ? 'Area inside the outline of the route, holes filled in. Walk the edge of a lawn or field to measure it, or cover it in passes.'
                        : 'Smallest rectangle, at any angle, that fits around the whole route.'}
                  </Txt>
                  {analysis && method === 'swath' ? (
                    <>
                      <Divider />
                      <View style={{ flexDirection: 'row', gap: 16 }}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Txt v="label" faint>
                            Overlap
                          </Txt>
                          <Readout value={`${Math.round(analysis.overlap * 100)}`} unit="%" size={26} color={analysis.overlap > 0.15 ? c.warn : c.text} />
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Txt v="label" faint>
                            Covered incl. overlap
                          </Txt>
                          <Readout {...U.area(analysis.appliedM2, units)} size={26} />
                        </View>
                      </View>
                      <Divider />
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <View style={{ gap: 2, flex: 1 }}>
                          <Txt v="bodyStrong">Swath width</Txt>
                          <Txt v="small" dim>
                            Adjust to recalculate
                          </Txt>
                        </View>
                        <Stepper
                          value={U.lengthToDisplay(route.swath_m, units)}
                          step={units === 'metric' ? 0.1 : 0.5}
                          min={units === 'metric' ? 0.1 : 0.5}
                          max={units === 'metric' ? 40 : 130}
                          format={(v) => U.trimNum(v, 2)}
                          unit={units === 'metric' ? 'm' : 'ft'}
                          onChange={(v) => patch({ swath_m: U.lengthFromDisplay(v, units) })}
                        />
                      </View>
                    </>
                  ) : null}
                  {analysis?.box && method === 'box' ? (
                    <>
                      <Divider />
                      <Txt dim>
                        {U.length(analysis.box.lengthM, units).value} × {U.length(analysis.box.widthM, units).value} {units === 'metric' ? 'm' : 'ft'}
                      </Txt>
                    </>
                  ) : null}
                  <Divider />
                  <Pressable
                    onPress={() => patch({ measure_area: 0 })}
                    hitSlop={10}
                    accessibilityRole="button"
                    style={({ pressed }) => ({ alignSelf: 'flex-start', opacity: pressed ? 0.6 : 1 })}>
                    <Txt v="small" dim>
                      Hide area for this route
                    </Txt>
                  </Pressable>
                </Card>
              </View>

              {/* Application */}
              <View>
                <SectionLabel>Application</SectionLabel>
                {!(appOpen || rateLHa != null || volumeL != null) ? (
                  <Card style={{ gap: 12 }}>
                    <Txt v="small" dim>
                      For spraying or spreading: work out the product needed, or the rate you actually applied.
                    </Txt>
                    <Button label="Add application rate" icon="droplet" variant="ghost" onPress={() => setAppOpen(true)} />
                  </Card>
                ) : (
                <Card style={{ gap: 14 }}>
                  <Txt v="small" dim>
                    Uses the {method === 'swath' ? 'swath' : method === 'enclosed' ? 'enclosed' : 'box'} area above.
                  </Txt>
                  <View style={{ gap: 8 }}>
                    <Txt v="bodyStrong">Application rate</Txt>
                    <NumberField
                      value={rateLHa != null ? U.rateToDisplay(rateLHa, units) : null}
                      onChange={(v) => patch({ rate_l_ha: v != null ? U.rateFromDisplay(v, units) : null })}
                      unit={U.rateUnit(units)}
                      placeholder="e.g. 400"
                    />
                    {rateLHa != null && ha != null ? (
                      <ResultLine label="Product needed" q={U.volume(rateLHa * ha, units)} />
                    ) : null}
                  </View>
                  <Divider />
                  <View style={{ gap: 8 }}>
                    <Txt v="bodyStrong">Volume actually used</Txt>
                    <NumberField
                      value={volumeL != null ? U.volumeToDisplay(volumeL, units) : null}
                      onChange={(v) => patch({ volume_l: v != null ? U.volumeFromDisplay(v, units) : null })}
                      unit={U.volumeUnit(units)}
                      placeholder="e.g. 25"
                    />
                    {volumeL != null && ha != null && ha > 0 ? (
                      <ResultLine
                        label="Actual rate"
                        q={U.rate(volumeL / ha, units)}
                        note={
                          rateLHa
                            ? `${volumeL / ha > rateLHa ? '+' : ''}${Math.round(((volumeL / ha - rateLHa) / rateLHa) * 100)}% vs target`
                            : undefined
                        }
                      />
                    ) : null}
                  </View>
                  {rateLHa != null && avgMs != null && avgMs > 0.2 ? (
                    <>
                      <Divider />
                      <View style={{ flexDirection: 'row', gap: 10 }}>
                        <Feather name="info" size={16} color={c.textDim} style={{ marginTop: 2 }} />
                        <Txt v="small" dim style={{ flex: 1 }}>
                          At your moving average {U.speed(avgMs, units).value} {U.speedUnit(units)} with a {U.trimNum(U.lengthToDisplay(route.swath_m, units), 2)}{' '}
                          {units === 'metric' ? 'm' : 'ft'} swath, hitting {U.rate(rateLHa, units).value} {U.rateUnit(units)} needs a total output of{' '}
                          {U.volume(U.requiredFlowLMin(rateLHa, avgMs, route.swath_m), units).value} {U.volumeUnit(units)}/min.
                        </Txt>
                      </View>
                    </>
                  ) : null}
                </Card>
                )}
              </View>
            </>
          ) : (
            <Button label="Measure area" icon="maximize" variant="ghost" onPress={() => patch({ measure_area: 1 })} />
          )}

          {/* Export */}
          <View>
            <SectionLabel>Export</SectionLabel>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {(['gpx', 'csv', 'geojson'] as const).map((f) => (
                <Button key={f} label={f === 'geojson' ? 'GeoJSON' : f.toUpperCase()} icon="share" size="md" style={{ flex: 1, paddingHorizontal: 8 }} disabled={!analysis} onPress={() => void onExport(f)} />
              ))}
            </View>
            <Txt v="small" faint style={{ marginTop: 8, paddingHorizontal: 4 }}>
              GPX opens in Google Earth and most mapping tools. CSV has every GPS fix for spreadsheets.
            </Txt>
          </View>

          <Button label="Delete route" icon="trash-2" variant="danger" onPress={onDelete} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function ResultLine({ label, q, note }: { label: string; q: U.Quantity; note?: string }) {
  const c = useTheme();
  return (
    <View style={[styles.result, { backgroundColor: c.accentSoft }]}>
      <Txt v="small" color={c.accentInk} style={{ fontFamily: font.semibold }}>
        {label}
      </Txt>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
        {note ? (
          <Txt v="small" dim>
            {note}
          </Txt>
        ) : null}
        <Readout value={q.value} unit={q.unit} size={26} color={c.accentInk} unitColor={c.accentInk} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mapBar: { position: 'absolute', flexDirection: 'row', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  savedPill: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 10, height: 26, borderRadius: radius.pill, marginBottom: 6 },
  result: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.sm + 2 },
});
