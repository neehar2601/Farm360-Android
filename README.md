# Farm360 Android (standalone)

An Android app built with React Native (Expo, TypeScript). All data is stored in an on-device SQLite database, so it needs no server, login, or internet connection.

```
farm360_android/
├── app/    React Native (Expo Router) frontend: screens, UI kit, lock screen
├── data/   "Backend": local repositories (business rules) + automated tests
├── db/     SQLite schema + versioned migrations
└── docs/   Design notes, scope, sync roadmap
```

`data/` and `db/` have no React or Expo dependencies. The app, and the Node tests, plug in different SQLite drivers behind the small `Db` interface in `data/db.ts`.

## Scope of this version

| Module | Status |
| --- | --- |
| Dashboard (KPIs, 6-month trend, harvest trend, active crops, out-of-stock, recent activity) | **Real** |
| Farmer profile, farms (add / edit / archive / restore / switch), crops, harvests, grade segregation, crop sales | **Real** |
| Inventory (categories, items, buy / sell / use, weighted-average cost, crop and activity tagging) | **Real** |
| Finance (income vs expense, date and crop filters, ledger, per-crop profit and loss) | **Real** |
| Optional PIN and fingerprint lock | **Real** |
| Workers and attendance, service providers, bills and payments, nursery marketplace, cloud sync | **Demo**: static sample screens, clearly labelled |

## Run it

```bash
cd farm360_android/app
npm install
npx expo run:android       # needs Android Studio / SDK and an emulator or USB-debugging device
# or: npx expo start       # then open a development build on the device
```

`expo-sqlite`, `expo-local-authentication` and `expo-crypto` include native code. Expo Go may work for a quick look, but use a development build (`npx expo run:android`) for the full app.

Build an installable APK in the cloud: `npx eas-cli@latest build -p android --profile preview`.

## Test

```bash
cd farm360_android/data && npm install && npm test        # business rules against real SQLite (node:sqlite)
cd farm360_android/app  && npm run typecheck
```

## How it differs from the server version

| Server (PostgreSQL, 4 services) | Standalone (SQLite) |
| --- | --- |
| `user_id` / ownership columns, JWT, bcrypt | Single local profile, optional PIN |
| UUID `gen_random_uuid()` | UUIDs generated in the app, stored as `TEXT` |
| `NUMERIC(12,2)` money | `INTEGER` paise (₹1 = 100 paise); converted at the repository edge |
| Cache tables and triggers (`farm_dashboard_cache`, `avg_unit_cost` trigger) | Indexed aggregate queries; avg cost recomputed in the repository |
| Cross-service HTTP calls | Plain SQL in one database |

See `docs/DESIGN.md` for finance semantics and `docs/CLOUD_SYNC_ROADMAP.md` for the sync plan.
