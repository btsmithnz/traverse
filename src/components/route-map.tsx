import Constants from 'expo-constants';
import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Platform, StyleProp, Text, View, ViewStyle } from 'react-native';
import MapView, { Marker, Polygon, Polyline, Region } from 'react-native-maps';
import Svg, { Circle, Path, Polygon as SvgPolygon, Rect } from 'react-native-svg';

import { type LatLng, makeProjector } from '@/lib/geo';
import type { MapStyle } from '@/state/settings';
import { useTheme } from '@/theme';

export type RouteMapHandle = {
  fit: (animated?: boolean) => void;
  centerOn: (p: LatLng, zoomMetres?: number) => void;
};

type Props = {
  runs: LatLng[][];
  swathM: number;
  showSwath: boolean;
  box?: LatLng[] | null;
  mapStyle: MapStyle;
  showsUser?: boolean;
  /** Padding used when fitting the route, to clear overlay UI. */
  fitPadding?: { top: number; right: number; bottom: number; left: number };
  /**
   * Height of UI covering the bottom of the map. Keeps the Apple/Google logo
   * and legal link visible above it, as both providers require.
   */
  coveredBottom?: number;
  initial?: LatLng | null;
  onUserPan?: () => void;
  style?: StyleProp<ViewStyle>;
  interactive?: boolean;
  /** Zoom to the whole route once the map is ready. */
  fitOnReady?: boolean;
};

const ANDROID_DARK = [
  { elementType: 'geometry', stylers: [{ color: '#121410' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8a9182' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0b0c0a' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#22251f' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0a1418' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
];

function regionFor(points: LatLng[], fallback?: LatLng | null): Region | undefined {
  if (!points.length) {
    return fallback ? { ...fallback, latitudeDelta: 0.003, longitudeDelta: 0.003 } : undefined;
  }
  let minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
  for (const p of points) {
    minLat = Math.min(minLat, p.latitude);
    maxLat = Math.max(maxLat, p.latitude);
    minLon = Math.min(minLon, p.longitude);
    maxLon = Math.max(maxLon, p.longitude);
  }
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLon + maxLon) / 2,
    latitudeDelta: Math.max((maxLat - minLat) * 1.5, 0.0008),
    longitudeDelta: Math.max((maxLon - minLon) * 1.5, 0.0008),
  };
}

/**
 * Satellite/standard map with the recorded path, an optional true-width swath
 * overlay (stroke width recomputed from the zoom level so it's drawn to scale)
 * and the bounding box.
 */
const TileMap = forwardRef<RouteMapHandle, Props>(function TileMap(
  { runs, swathM, showSwath, box, mapStyle, showsUser, fitPadding, coveredBottom = 0, initial, onUserPan, style, interactive = true, fitOnReady },
  ref,
) {
  const c = useTheme();
  const map = useRef<MapView>(null);
  const [height, setHeight] = useState(1);
  const all = useMemo(() => runs.flat(), [runs]);
  const [initialRegion] = useState(() => regionFor(all, initial));
  const [metresPerPt, setMetresPerPt] = useState(() =>
    initialRegion ? (initialRegion.latitudeDelta * 111_320) / 600 : 0.5,
  );

  const basePad = fitPadding ?? { top: 40, right: 40, bottom: 40, left: 40 };
  // Fitting adds this on top of mapPadding, so don't count the covered part twice.
  const pad = { ...basePad, bottom: Math.max(0, basePad.bottom - coveredBottom) };

  useImperativeHandle(ref, () => ({
    fit: (animated = true) => {
      if (all.length > 1) map.current?.fitToCoordinates(all, { edgePadding: pad, animated });
    },
    centerOn: (p, zoomMetres) => {
      if (zoomMetres) {
        const d = zoomMetres / 111_320;
        map.current?.animateToRegion({ ...p, latitudeDelta: d, longitudeDelta: d }, 400);
      } else {
        map.current?.animateCamera({ center: p }, { duration: 400 });
      }
    },
  }));

  const swathWidth = Math.max(2, Math.min(swathM / metresPerPt, 400));
  const pathWidth = Math.max(2.5, Math.min(4, swathWidth * 0.18));
  const start = runs[0]?.[0];
  const lastRun = runs[runs.length - 1];
  const end = lastRun?.[lastRun.length - 1];

  return (
    <View style={[{ flex: 1, backgroundColor: c.surface }, style]} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      <MapView
        ref={map}
        style={{ flex: 1 }}
        initialRegion={initialRegion}
        mapPadding={coveredBottom ? { top: 0, right: 0, bottom: coveredBottom, left: 0 } : undefined}
        mapType={mapStyle}
        userInterfaceStyle={c.scheme}
        customMapStyle={Platform.OS === 'android' && mapStyle === 'standard' && c.scheme === 'dark' ? ANDROID_DARK : undefined}
        showsUserLocation={showsUser}
        showsMyLocationButton={false}
        showsCompass={false}
        showsScale
        toolbarEnabled={false}
        // Cafés and shop pins are noise over a lawn; keep the ground readable.
        showsPointsOfInterests={false}
        showsBuildings={false}
        showsIndoors={false}
        pitchEnabled={false}
        rotateEnabled={interactive}
        scrollEnabled={interactive}
        zoomEnabled={interactive}
        onPanDrag={onUserPan}
        onMapReady={() => {
          if (fitOnReady && all.length > 1) map.current?.fitToCoordinates(all, { edgePadding: pad, animated: false });
        }}
        onRegionChangeComplete={(r) => {
          if (height > 1) setMetresPerPt((r.latitudeDelta * 111_320) / height);
        }}>
        {showSwath
          ? runs.map((run, i) =>
              run.length > 1 ? (
                <Polyline
                  key={`s${i}`}
                  coordinates={run}
                  strokeColor={c.swath}
                  strokeWidth={swathWidth}
                  lineCap="round"
                  lineJoin="round"
                  zIndex={1}
                />
              ) : null,
            )
          : null}
        {box && box.length === 4 ? (
          <Polygon
            coordinates={box}
            strokeColor="rgba(255,255,255,0.85)"
            fillColor="rgba(255,255,255,0.06)"
            strokeWidth={1.5}
            lineDashPattern={[6, 6]}
            zIndex={2}
          />
        ) : null}
        {runs.map((run, i) =>
          run.length > 1 ? (
            <Polyline
              key={`p${i}`}
              coordinates={run}
              strokeColor={c.path}
              strokeWidth={pathWidth}
              lineCap="round"
              lineJoin="round"
              zIndex={3}
            />
          ) : null,
        )}
        {start ? (
          <Marker coordinate={start} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} zIndex={4}>
            <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: '#fff', borderWidth: 4, borderColor: c.accent }} />
          </Marker>
        ) : null}
        {end && !showsUser && all.length > 1 ? (
          <Marker coordinate={end} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} zIndex={4}>
            <View style={{ width: 16, height: 16, borderRadius: 3, backgroundColor: '#0A0C05', borderWidth: 3, borderColor: '#fff' }} />
          </Marker>
        ) : null}
      </MapView>
    </View>
  );
});

/**
 * Google Maps on Android throws (and takes the app down) without an API key,
 * so builds without one draw the route on its own instead of on map tiles.
 */
export const mapTilesAvailable = Platform.OS !== 'android' || Constants.expoConfig?.extra?.androidMapsKey === true;

/** The route drawn to scale with no map tiles: same props, no network. */
const PathMap = forwardRef<RouteMapHandle, Props>(function PathMap(
  { runs, swathM, showSwath, box, showsUser, fitPadding, initial, style },
  ref,
) {
  const c = useTheme();
  const [size, setSize] = useState({ w: 0, h: 0 });
  useImperativeHandle(ref, () => ({ fit: () => {}, centerOn: () => {} }));

  const all = runs.flat();
  const origin = all[0] ?? initial ?? null;
  const pad = fitPadding ?? { top: 40, right: 40, bottom: 40, left: 40 };

  let content = null;
  let gridShown = false;
  if (origin && size.w > 0 && size.h > 0) {
    const proj = makeProjector(origin);
    const xyRuns = runs.map((run) => run.map((p) => proj.toXY(p)));
    const xyBox = box && box.length === 4 ? box.map((p) => proj.toXY(p)) : [];
    const pts = [...xyRuns.flat(), ...xyBox];
    if (!pts.length) pts.push({ x: 0, y: 0 });
    const minX = Math.min(...pts.map((p) => p.x));
    const maxX = Math.max(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const maxY = Math.max(...pts.map((p) => p.y));
    const innerW = Math.max(1, size.w - pad.left - pad.right);
    const innerH = Math.max(1, size.h - pad.top - pad.bottom);
    // At least 40 m across, so a route that's only just started isn't a blob.
    const k = Math.min(innerW / Math.max(maxX - minX, 40), innerH / Math.max(maxY - minY, 40));
    const ox = pad.left + (innerW - (maxX - minX) * k) / 2;
    const oy = pad.top + (innerH - (maxY - minY) * k) / 2;
    const sx = (x: number) => ox + (x - minX) * k;
    const sy = (y: number) => oy + (maxY - y) * k;
    const d = xyRuns
      .filter((run) => run.length > 1)
      .map((run) => run.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`).join(''))
      .join('');
    const swathPx = Math.max(2, swathM * k);
    const start = xyRuns[0]?.[0];
    const lastRun = xyRuns[xyRuns.length - 1];
    const end = lastRun?.[lastRun.length - 1];
    // A 10 m grid gives a sense of scale without tiles.
    const gridPx = 10 * k;
    gridShown = gridPx > 12;
    content = (
      <Svg width={size.w} height={size.h}>
        {gridShown
          ? Array.from({ length: Math.ceil(size.w / gridPx) + 1 }, (_, i) => (
              <Rect key={`gx${i}`} x={(ox % gridPx) + i * gridPx} y={0} width={1} height={size.h} fill={c.line} />
            )).concat(
              Array.from({ length: Math.ceil(size.h / gridPx) + 1 }, (_, i) => (
                <Rect key={`gy${i}`} x={0} y={(oy % gridPx) + i * gridPx} width={size.w} height={1} fill={c.line} />
              )),
            )
          : null}
        {showSwath && d ? <Path d={d} stroke={c.swath} strokeWidth={swathPx} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
        {xyBox.length === 4 ? (
          <SvgPolygon
            points={xyBox.map((p) => `${sx(p.x)},${sy(p.y)}`).join(' ')}
            stroke={c.text}
            strokeOpacity={0.85}
            fill={c.text}
            fillOpacity={0.06}
            strokeWidth={1.5}
            strokeDasharray="6 6"
          />
        ) : null}
        {d ? <Path d={d} stroke={c.path} strokeWidth={Math.max(2.5, Math.min(4, swathPx * 0.18))} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
        {start ? <Circle cx={sx(start.x)} cy={sy(start.y)} r={6} fill="#fff" stroke={c.accent} strokeWidth={4} /> : null}
        {end && all.length > 1 ? (
          showsUser ? (
            <Circle cx={sx(end.x)} cy={sy(end.y)} r={7} fill="#3B82F6" stroke="#fff" strokeWidth={2.5} />
          ) : (
            <Rect x={sx(end.x) - 7} y={sy(end.y) - 7} width={14} height={14} rx={3} fill="#0A0C05" stroke="#fff" strokeWidth={3} />
          )
        ) : null}
      </Svg>
    );
  }

  return (
    <View
      style={[{ flex: 1, backgroundColor: c.surface }, style]}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {content}
      <Text style={{ position: 'absolute', left: 12, bottom: Math.max(8, pad.bottom - 28), fontSize: 11, color: c.textFaint }}>
        {gridShown ? 'No map tiles · 10 m grid' : 'No map tiles'}
      </Text>
    </View>
  );
});

export const RouteMap = mapTilesAvailable ? TileMap : PathMap;
