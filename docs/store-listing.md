# Store listing

Copy and answers for App Store Connect and the Play Console. The character
limits are the stores' own.

Privacy policy URL: `https://www.btsmith.nz/traverse/privacy`. The page lives
in the portfolio repo, and its contact link needs this repo to be public.
Support URL (App Store): `https://github.com/btsmithnz/traverse`.

## Shared copy

**App name** (30): `Traverse: GPS Speed & Area`

App Store names must be unique. If it's taken, try `Traverse GPS Speedometer`.

**Full description** (4000, both stores):

```
Traverse is a big, clear GPS speedometer and route recorder. Glance at your speed, record a walk, ride or drive, or measure field work like spraying, spreading and mowing. Use as much or as little of it as you need.

STEADY, ACCURATE SPEED
• Uses the GPS chip's own speed measurement, at full accuracy, with no auto-pausing. No dropping to 0 when you slow down.
• Huge numerals you can read at a glance, in portrait or landscape, mounted or in your hand.
• Optional target speed: a band turns green when you're on it, amber when you're not.

RECORD A ROUTE
• Timer, distance, average moving speed, top speed and the path on a map.
• Pause for a break or a refill and resume where you left off.
• Press and hold to finish, so a bump can't end a recording.
• Keeps recording with the screen off, and picks up again if the app is closed.

MEASURE AREA, THREE WAYS
Turn on Measure area in a profile, or on any saved route.
• Swath: ground covered by your pass width (a boom, spreader or mower deck), with overlap counted once and shown as a %.
• Enclosed: the area inside the route. Walk a lawn's or field's edge to measure it, or cover it in passes.
• Box: the smallest rectangle around the route.

FOR SPRAYING AND SPREADING
• Enter a rate in L/ha to get the product needed for the area covered.
• Enter the litres you used to get the rate you actually applied.
• Profiles store pass width, target speed and rate, and show the output in L/min you need to hit that rate.

MAPS AND EXPORT
• Satellite map of the route, live while recording or afterwards, with the pass width drawn to scale.
• Export as GPX, CSV or GeoJSON.

MADE TO BE USED OUTDOORS
• True-black dark mode for OLED screens, and a high-contrast light mode for bright sun.
• Metric or US units.
• No account, no ads, no tracking. Your routes stay on your phone.
```

## App Store

| Field | Value |
| --- | --- |
| Subtitle (30) | `Speedometer, routes & area` |
| Category | Primary: Navigation. Secondary: Utilities |
| Age rating | 4+ (answer "None" to everything) |
| Price | Free |
| Encryption | Already declared as none in `app.config.ts` |

**Promotional text** (170):

```
Steady GPS speed with no 0 km/h dropouts. Record routes, measure area, and work out spray and spread rates when you need to.
```

**Keywords** (100, comma-separated, no spaces):

```
speedometer,gps,speed,odometer,tracker,route,distance,area,sprayer,spreader,mowing,hectare,acre,lawn
```

**App Privacy**: choose "Data Not Collected". Location is only processed and
stored on the device, which Apple doesn't count as collection.

**Review notes** (App Review Information → Notes):

```
Traverse is a GPS speedometer and route recorder, for everyday speed checks through to field work like spraying.

Background location (UIBackgroundModes: location): it's only used while a recording the user started is running, so the route, distance and area keep recording if the screen locks or the user switches app. The blue location indicator shows during this time. The app only asks for "While Using" permission, never "Always".

To test: allow location, tap Record on the Drive tab and walk or drive a short distance, then press and hold Finish to see the route and map. Tap Measure area on the route to see its area. No account or sign-in is needed.
```

## Google Play

| Field | Value |
| --- | --- |
| Category | Maps & Navigation |
| Content rating | Everyone (answer "No" to everything) |
| Ads | No |
| Target audience | 18+ (keeps it out of the Families policy) |

**Short description** (80):

```
A steady GPS speedometer and route recorder, with area and spray-rate maths.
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
Traverse records a route that the user starts, such as a walk, a drive or a spraying job, so it can measure distance, speed and area covered. Recording uses a location foreground service with a persistent notification, so the route keeps recording when the screen is off or the user switches app. It stops when the user finishes or discards the recording.
```

It also asks for a link to a short video. Record one: start a recording, lock
the screen, show the notification, unlock, then finish. Upload it to YouTube
as unlisted.

**New personal developer accounts** need a closed test with at least 12
testers opted in for 14 days in a row before you can apply for production
access. Set up the closed test as soon as the first build is uploaded.

## Screenshots

In `docs/screenshots` (gitignored, so local only), taken on simulators with demo data and numbered in
upload order. They have no alpha channel, because Apple rejects images with one.

- **iPhone, medium (required):** `iphone-medium/`, 1206 × 2622. The slot is called "iPhone with Dynamic Island (medium display)".
- **iPhone, large (optional):** `iphone-large/`, 1320 × 2868, for "iPhone with Dynamic Island (large display)". Sharper on Pro Max phones.
- **iPad:** `ipad/`, 2064 × 2752 (13"). Needed because `supportsTablet` is on.
- **iPhone Duo:** Apple requires these from April 2027 for apps built with the iOS 27.1 SDK or later.
- **Header and Search Results (optional):** `promo/header.png` (3840 × 1646) and `promo/search-results.png` (3840 × 2560), shown on iOS 27 and later. Drawn by `promo/source/art.py`.
- **Play:** internal testing needs none. A full listing needs at least 2 phone screenshots.

1. Speedometer
2. Recording, with the target band green
3. Live map with the swath drawn
4. Route summary with area
5. Routes list
6. A drive
