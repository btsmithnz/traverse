import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Platform, StyleProp, View, ViewStyle } from 'react-native';
import MapView, { Marker, Polygon, Polyline, Region } from 'react-native-maps';

import type { LatLng } from '@/lib/geo';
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
export const RouteMap = forwardRef<RouteMapHandle, Props>(function RouteMap(
  { runs, swathM, showSwath, box, mapStyle, showsUser, fitPadding, initial, onUserPan, style, interactive = true, fitOnReady },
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

  const pad = fitPadding ?? { top: 40, right: 40, bottom: 40, left: 40 };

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
