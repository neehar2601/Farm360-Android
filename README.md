# Farm360 Android & Web (standalone)

A standalone Farm360 app built with React Native (Expo, TypeScript). All data is stored locally in an on-device **SQLite** database (`expo-sqlite` on Android, `sql.js` + IndexedDB in the browser), so it needs no server, login, or internet connection.

```
farm360_android/
├── app/    React Native (Expo Router) frontend: Android + desktop browser
├── data/   Local business-logic repositories + automated SQLite tests
├── db/     SQLite schema + versioned migrations (001 core, 002 workers)
└── docs/   Design notes and cloud-sync roadmap
```

`data/` and `db/` have no React or Expo dependencies. Android (`openDb.native.ts`), Browser (`openDb.web.ts`), and Node tests (`nodeDb.ts`) all plug into the same `Db` interface in `data/db.ts`.

## Scope

| Module | Status |
| --- | --- |
| Dashboard (KPIs, labor + material expenses, 6-month trend, harvest trend, active crops, workers today, out-of-stock, recent activity) | **Real** |
| Farmer profile, farms (add / edit / archive / restore / switch), crops, harvests, grade segregation, crop sales | **Real** |
| Workers & Attendance (per-farm workers, daily P/H/A + monthly grid, effective-dated wage history, Settle-and-Lock + carry-forward payout, advances, bonuses, adjustments, loan repayments, salary accrual) | **Real** |
| Inventory (categories, items, buy / sell / use, weighted-average cost, crop & activity tagging) | **Real** |
| Finance (income vs expense including worker wages, date & crop filters, full ledger, per-crop P&L, labor activity breakdown) | **Real** |
| Dates: displayed and entered in `DD-MM-YYYY` (stored as ISO `YYYY-MM-DD` in SQLite) | **Real** |
| Optional PIN and fingerprint lock | **Real** |
| Service providers, bills & payments, nursery marketplace, cloud sync | **Demo** (static sample screens) |

## Run it locally

### Desktop Browser (fastest way to test)
```bash
cd farm360_android/app
npm install
npm run web
```
Data persists in the browser's IndexedDB via SQLite WASM (`sql.js`).

### Android (Emulator or USB device)
```bash
cd farm360_android/app
npm install
npx expo run:android
```
Build an installable APK in the cloud: `npx eas-cli@latest build -p android --profile preview`.

## Test

```bash
cd farm360_android/data && npm install && npm test        # 7 integration tests against real SQLite (node:sqlite)
cd farm360_android/app  && npm run typecheck
```

See `docs/DESIGN.md` for schema/finance/payroll rules and `docs/CLOUD_SYNC_ROADMAP.md` for future cloud sync.
