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

**Review notes** (App Review Information → Notes, 4000 max). These answer the
seven questions Apple asked under Guideline 2.1 for the first submission. Send
the same text as the reply, with the screen recording attached:

```
1. SCREEN RECORDING
Attached to our reply in App Store Connect. Recorded on a physical iPhone. The app has no accounts, user-generated content sharing or paid features, so there are none to show.

2. PURPOSE AND AUDIENCE
Traverse is a GPS speedometer and route recorder. It is for anyone who wants a clear speed reading or a record of a walk, ride or drive, and for people doing field work such as spraying, spreading and mowing.
The problem: many speed apps are hard to read at a glance and drop to 0 at low speed. People doing field work also need a steady speed and the area covered to apply product at the right rate.
The value: a large, steady speed display; recorded time, distance, speed and path on a map; and optional area and application-rate calculations.
It is a general consumer app, not made for a specific business or organisation.

3. SETUP AND MAIN FEATURES
No account, login or sample files are needed.
- Speed: open the app and allow location (While Using, with Precise Location on). The Drive tab shows speed. It is best tested outdoors on an iPhone while moving.
- Record: on the Drive tab, tap Start recording and walk or drive for a minute or two. Tap the map button to see the live path. Hold the "Hold to finish" button to save.
- Route: the saved route opens with its map, distance, time and speeds. It is also in the Routes tab.
- Area (optional): on a saved route, tap Measure area, then choose Swath, Enclosed or Box. To see area while recording, turn on Measure area in a profile (Settings tab, tap a profile).
- Export: on a saved route, tap GPX, CSV or GeoJSON to open the share sheet.
- Delete: Delete route, at the bottom of a saved route, permanently removes it.
Background location is only used while a recording the user started is running, so the route keeps recording if the screen locks or the user switches app. The blue location indicator shows during this time. The app only asks for While Using permission, never Always.

4. EXTERNAL SERVICES
Apple Maps (MapKit) draws the maps, and Apple's Core Location provides position and speed. There are no other external services: no backend, authentication, analytics, advertising, payment or AI services. Routes and settings are stored only on the device.

5. REGIONAL DIFFERENCES
None. The app has the same features and content in every region. It is in English, and users can choose metric or US units in Settings. Apple Maps imagery and detail may vary by location.

6. REGULATED INDUSTRY OR PROTECTED MATERIAL
Not applicable. The app does not operate in a highly regulated industry. Its application-rate figures are arithmetic on values the user enters, and it gives no chemical or product advice. The only third-party content is map data from Apple's MapKit.

7. IN-APP PURCHASES
None. The app is free, with no purchases, subscriptions, ads or paid content.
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

Tick **Other** under Background location updates. It also asks for a link to a
short video: start a recording and wait 10 seconds (Android delays the
notification), show the notification, use another app, go back to Traverse, then
finish. Locking the phone can stop its screen recorder, so skip that. Upload it
to YouTube as unlisted.

**New personal developer accounts** need a closed test with at least 12
testers opted in for 14 days in a row before you can apply for production
access. Set up the closed test as soon as the first build is uploaded.

## Screenshots

In `docs/screenshots` (gitignored, so local only), taken on simulators with demo data and numbered in
upload order. They have no alpha channel, because Apple rejects images with one.

- **iPhone, medium (required):** `iphone-medium/`, 1206 × 2622. The slot is called "iPhone with Dynamic Island (medium display)".
- **iPhone, large (optional):** `iphone-large/`, 1320 × 2868, for "iPhone with Dynamic Island (large display)". Sharper on Pro Max phones.
- **iPad:** `ipad/`, 2064 × 2752 (13"). Needed because `supportsTablet` is on.
- **iPhone Duo:** `iphone-duo-outer/`, 1398 × 2034 (folded), and `iphone-duo-inner/`, 2007 × 2853 (open). Apple requires Duo screenshots from April 2027 for apps built with the iOS 27.1 SDK or later. Adding them sooner gets the app a "made for iPhone Duo" badge.
- **Header and Search Results (optional):** `promo/header.png` (3840 × 1646) and `promo/search-results.png` (3840 × 2560), shown on iOS 27 and later. Drawn by `promo/source/art.py`.
- **Google Play:** `play/phone/`, 1280 × 2856, taken on a Pixel 10 Pro emulator. Play takes 2 to 8, no more than 2.3 times as tall as wide.
- **Google Play icon and feature graphic:** `play/icon.png` (512 × 512) and `play/feature-graphic.png` (1024 × 500, cropped from `promo/header.png`). Both are required to publish a listing.

1. Speedometer
2. Recording, with the target band green
3. Live map with the swath drawn
4. Route summary with area
5. Routes list
6. A drive
