# Traverse

A GPS speedometer and route recorder that grows with what you need. Use it
as a plain speedometer, record your speed and path over a walk, ride or
drive, or use it for field work like spraying, spreading and mowing, with
target speeds, area and application rates. Built with Expo for iOS and
Android. It has no accounts and no cloud: everything lives in a SQLite file
on the phone.

## What it does

- **Drive**: a large, glanceable ground-speed read-out with GPS accuracy.
  Optionally set a target speed on a profile to get a "hold it in the box"
  band that turns green when you're on target and amber when you're not.
- **Record**: timer, distance, average moving speed and top speed, plus live
  area on field work profiles. Pause and resume, for example at a refill or a break. Press and hold
  to finish, so a bump can't end a recording. Recording keeps going with the
  screen off.
- **Map**: satellite map, live while recording or for any saved route. The
  path is drawn with its swath width to scale for field work.
- **Profiles**: one per way you get about (on foot, a bike, a car, a ride-on
  mower or sprayer), each with an optional target speed. Turn on **Measure
  area** for field work to set a pass width and application rate.
- **Area**, for routes recorded with a Measure area profile, or any saved
  route once you tap Measure area. Three ways:
  - **Swath**: ground covered by the profile's pass width along the path,
    with overlapping passes counted once. Also shows overlap % and the area
    covered including overlap.
  - **Enclosed**: area inside the outline of the route, with holes filled in.
    Walk the edge of a lawn or field and it measures it, concave shapes
    included. Cover it in passes and it gives the whole block (passes up to
    about a swath apart are joined).
  - **Box**: the smallest rectangle, at any rotation, around the route.
- **Application** (optional, for spraying and spreading): enter a rate (L/ha)
  to get the product needed, or the litres you used to get the actual rate.
  Profiles with a rate also show the total output (L/min) needed to hit it at
  the target speed. Hidden on a route until you add a rate.
- **Export**: GPX, CSV (every raw fix) and GeoJSON through the share sheet.
- Dark (true OLED black) by default, a high-contrast light theme for bright
  sun, and an option to force dark while recording. Metric or US units.
  Works in portrait and landscape mounts.

## GPS accuracy notes

`src/location/engine.ts` explains this in full. In short:

- **iOS**: Expo's `watchPositionAsync` leaves CoreLocation's
  `pausesLocationUpdatesAutomatically` on (Apple's default). iOS then pauses
  updates when it thinks you're barely moving, which is why many apps drop to
  0 km/h at walking pace. Traverse runs every GPS update through the
  location-task session instead. That session sets auto-pause **off**,
  `BestForNavigation` accuracy, no distance filter, and the `otherNavigation`
  activity type (off-road vehicles, so fixes aren't snapped to roads).
- **Android**: the fused provider at high-accuracy priority, 1 Hz. While
  recording it runs as a foreground service with a notification.
- **Neither platform asks for "Always" location.** "While Using" is enough
  because recording is always started by the user in the foreground.
- **Speed** comes from the GPS chip's Doppler measurement. When that value is
  missing, or reads 0 while the positions clearly show movement,
  `SpeedEstimator` falls back to speed worked out from positions
  (`src/lib/speed.ts`).
- **Distance** ignores fixes worse than the accuracy filter (20 m by default)
  and GPS "teleports", and drops stationary jitter. It doesn't creep up while
  you stand still. The jump limit follows the chip's own speed, so it works
  from walking pace to motorway speeds.

## Development

Uses **pnpm**. Background location and maps need a development build. Expo Go
won't do.

```bash
pnpm install
pnpm ios            # builds & runs on the iOS simulator (expo run:ios)
pnpm android        # needs Android Studio / SDK
pnpm start          # Metro for an already-installed dev build
pnpm test           # unit tests for the measurement maths
pnpm typecheck
pnpm lint
```

To simulate driving on the iOS simulator, use **Features → Location → City
Run / Freeway Drive**, or `xcrun simctl location <udid> start --speed=1.5 <lat,lon> <lat,lon> ...`.

### Code map

| Path | What |
| --- | --- |
| `src/app/` | Screens (Expo Router): Drive, Routes, Settings, route detail, map, profiles |
| `src/location/engine.ts` | GPS session per platform and the background task |
| `src/location/gps.ts` | Live fix, permission and smoothed speed store |
| `src/recording/recorder.ts` | Recording state machine; restores after the app is killed |
| `src/lib/` | Pure maths: track filtering, swath coverage raster, enclosed area, min-area box, units (unit-tested) |
| `src/db/` | SQLite schema and queries |
| `src/theme/` | Colour tokens and type: Barlow plus Barlow Condensed for numerals |

## Releasing

Costs: Apple Developer Program (US$99/yr) and Google Play (US$25 one-off).
Expo's free tier covers the occasional cloud build, or add `--local` to build
on this Mac for free. Build profiles are in `eas.json`:

```bash
npx eas-cli@latest build --profile preview --platform android      # APK to install directly
npx eas-cli@latest build --profile production --platform ios       # for TestFlight / App Store
npx eas-cli@latest submit --platform ios                           # upload the latest build
```

Store copy, review notes and privacy answers are in
[`docs/store-listing.md`](docs/store-listing.md). The privacy policy is at
https://www.btsmith.nz/traverse/privacy (source in the `btsmithnz/portfolio`
repo, `src/routes/traverse/privacy.tsx`).

For each new version, bump `version` in `app.config.ts` and `package.json`, and
add the "What's New" text as `docs/release/<version>.md`. EAS sets the build
number.

Before the first store build:

1. The app ID is `nz.btsmith.traverse` (`bundleIdentifier` / `package` in
   `app.config.ts`). It can't change once the app is in a store.
2. **Android maps key**: in Google Cloud, enable *Maps SDK for Android*
   (free for mobile map loads) and create a key restricted to your package
   and SHA-1. Set it as `GOOGLE_MAPS_ANDROID_API_KEY` in `.env` for local builds, and
   as an EAS environment variable (`npx eas-cli@latest env:set`, visibility
   *sensitive*) for cloud builds. iOS uses Apple Maps and needs no key.
3. **Google Play**: declare the *location foreground service* use in the
   Play Console. Describe it as "records a route the user starts, with a
   persistent notification". No background-location declaration is needed.
4. **App Store**: the `location` background mode is used. The review notes
   should say it records a user-started route with the blue location
   indicator showing.

## License

MIT. See [LICENSE](LICENSE).
