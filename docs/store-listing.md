# Store listing

Copy and answers for App Store Connect and the Play Console. The character
limits are the stores' own.

Privacy policy URL: `https://www.btsmith.nz/traverse/privacy`. The page lives
in the portfolio repo, and its contact link needs this repo to be public.
Support URL (App Store): `https://github.com/btsmithnz/traverse`.

## Shared copy

**App name** (30): `Traverse: Spray Speed & Area`

App Store names must be unique. If it's taken, try `Traverse Sprayer Speedometer`.

**Full description** (4000, both stores):

```
Traverse is a big, clear GPS speedometer and route recorder for spraying, spreading and mowing. Mount your phone on a push or ride-on sprayer and hold the speed you calibrated at.

STEADY, ACCURATE SPEED
• Uses the GPS chip's own speed measurement, at full accuracy, with no auto-pausing. No dropping to 0 when you slow down.
• Huge numerals you can read at a glance, in portrait or landscape.
• Set a target speed and a band turns green when you're on it, amber when you're not.

RECORD A JOB
• Timer, distance, average moving speed and live area.
• Pause to refill the tank and resume where you left off.
• Press and hold to finish, so a bump can't end a job.
• Keeps recording with the screen off, and picks up again if the app is closed.

AREA, THREE WAYS
• Swath: ground covered by your boom or spreader width, with overlap counted once and shown as a %.
• Enclosed: the area inside the job's outline. Spray in stripes, or walk a lawn's edge to measure it.
• Box: the smallest rectangle around the route.

APPLICATION MATHS
• Enter a rate in L/ha to get the product needed for the job.
• Enter the litres you used to get the rate you actually applied.
• Equipment profiles store swath width, target speed and rate, and show the boom output in L/min you need to hit that rate.

MAPS AND EXPORT
• Satellite map of the route, live while recording or afterwards, with the swath drawn to scale.
• Export as GPX, CSV or GeoJSON.

BUILT FOR THE JOB
• True-black dark mode for OLED screens, and a high-contrast light mode for bright sun.
• Metric or US units.
• No account, no ads, no tracking. Your routes stay on your phone.
```

## App Store

| Field | Value |
| --- | --- |
| Subtitle (30) | `GPS speedometer & job area` |
| Category | Primary: Utilities. Secondary: Navigation |
| Age rating | 4+ (answer "None" to everything) |
| Price | Free |
| Encryption | Already declared as none in `app.config.ts` |

**Promotional text** (170):

```
Steady GPS speed with no 0 km/h dropouts, plus route recording, swath and enclosed area, and L/ha maths for spraying jobs.
```

**Keywords** (100, comma-separated, no spaces):

```
sprayer,spraying,speedometer,gps,lawn,turf,area,hectare,calibration,boom,spreader,mowing,acre,swath
```

**App Privacy**: choose "Data Not Collected". Location is only processed and
stored on the device, which Apple doesn't count as collection.

**Review notes** (App Review Information → Notes):

```
Traverse is a GPS speedometer and route recorder for lawn spraying.

Background location (UIBackgroundModes: location): it's only used while a recording the user started is running, so the route, distance and area keep recording if the screen locks or the user switches app. The blue location indicator shows during this time. The app only asks for "While Using" permission, never "Always".

To test: allow location, tap Record on the Drive tab and walk or drive a short distance, then press and hold Finish to see the route, map and area. No account or sign-in is needed.
```

## Google Play

| Field | Value |
| --- | --- |
| Category | Tools (or Maps & Navigation) |
| Content rating | Everyone (answer "No" to everything) |
| Ads | No |
| Target audience | 18+ (keeps it out of the Families policy) |

**Short description** (80):

```
GPS speedometer and route recorder for spraying, with area and L/ha maths.
```

**Data safety**:

- Does the app collect or share user data? **No.** Location never leaves the
  device. Google counts data processed only on the device as not collected.
- Exports go wherever the user chooses in the share sheet, which Google also
  doesn't count as sharing.

**Location permissions**: the app only asks for foreground location (precise).
There's no background-location declaration, because `ACCESS_BACKGROUND_LOCATION`
is blocked in `app.config.ts`.

**Foreground service declaration** (App content → Foreground service
permissions → Location):

```
Traverse records a route that the user starts, for example a spraying job, so it can measure distance and area covered. Recording uses a location foreground service with a persistent notification, so the route keeps recording when the screen is off or the user switches app. It stops when the user finishes or discards the recording.
```

It also asks for a link to a short video. Record one: start a recording, lock
the screen, show the notification, unlock, then finish. Upload it to YouTube
as unlisted.

**New personal developer accounts** need a closed test with at least 12
testers opted in for 14 days in a row before you can apply for production
access. Set up the closed test as soon as the first build is uploaded.

## Screenshots

- **iPhone:** 6.9" display, 1320 × 2868 portrait. One set is enough; Apple scales it for smaller iPhones.
- **iPad:** 13" screenshots are also needed, because `supportsTablet` is on. To skip them, turn it off.
- **Play:** at least 2 phone screenshots.

Good shots, in order:

1. Drive tab at speed, with the target band green
2. Recording in progress
3. Satellite map with the swath drawn
4. Route summary with area and product
5. Equipment profile
6. Landscape mount
