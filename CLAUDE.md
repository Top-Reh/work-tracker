# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev                 # Vite dev server (served under /work-tracker/)
npm run build               # production build → dist/
npm run preview             # preview the built app
npm run lint                # oxlint (config: .oxlintrc.json)
npm run check:translations  # verify every t('...') literal has a Burmese translation; exits 1 on missing/mojibake
npm run deploy              # publish dist/ to GitHub Pages via gh-pages (build first)
firebase deploy --only firestore:rules,functions   # rules + scheduled reminder function
```

There is no test suite. Validate changes with `npm run lint`, `npm run check:translations`, and `npm run build`.

The app needs a `.env` with the `VITE_FIREBASE_*` keys listed in `.env.example` (including `VITE_FIREBASE_VAPID_KEY` for push). `src/services/firebase.js` only logs a console warning when keys are missing.

## Architecture

A client-only React 19 + Vite SPA with a Firebase backend (Auth + Firestore), plus one Cloud Function in `functions/`. Tailwind v4 is loaded through `@tailwindcss/vite`. The `@` import alias maps to `src/`.

**Routing and base path:** the app uses `HashRouter`, and `vite.config.js` sets `base: '/work-tracker/'` for GitHub Pages hosting. Any asset or service-worker URL must be built from `import.meta.env.BASE_URL`, never `/`.

**Provider order (`src/App.jsx`):** `LanguageProvider → ToastProvider → EmailLinkGate → AuthProvider → CurrencyProvider → HashRouter`. Each provider can only use the providers outside it. For example, `CurrencyProvider` reads `profile.currency` from auth, and `EmailLinkGate` (which finishes email-link sign-in before auth mounts) can use `t()` but not auth.

**Auth gating (`src/components/ProtectedRoute.jsx`):** `ProtectedRoute` requires both a signed-in user and a Firestore profile document (`users/{uid}`). If the profile is missing, it redirects to `/complete-profile`, which is guarded by `OnboardingRoute`.

**Layers:** `services/` wraps all Firestore and Auth calls and turns Firebase errors into user-friendly messages (e.g. `WorkRecordError`). `hooks/` subscribe to services with `onSnapshot` (`useMonthRecords`, `useYearRecords`, `useMonthSettings`). Pages and components never call Firestore directly.

### Data model (more current than the README)

- `users/{uid}`: profile, default `hourlyRate`/`taxRate`, `currency`.
- `users/{uid}/workRecords/{YYYY-MM-DD}`: **one document per day**, keyed by date. It holds an `entries` array (each entry has its own hours, minutes, rates and gross/tax/net, plus optional start/end time) and day-level totals summed from the entries. The README still describes the older one-record-per-day shape without `entries`. `saveDayEntries` and `recalculateRecordsWithNewRates` in `services/workRecords.js` are the write paths.
- `users/{uid}/monthSettings/{YYYY-MM}`: an optional per-month rate override. Changing it batch-recalculates that month's entries, after the user confirms.
- `users/{uid}/reminderSettings/daily` and `users/{uid}/pushTokens/*`: settings and device tokens for push reminders.

Each entry stores the rates that were active when it was saved, so changing the default rate in Settings never rewrites history. All salary math lives in `src/utils/salaryCalculations.js`; reuse it rather than duplicating calculations.

**Firestore rules (`firestore.rules`)** validate field types and ranges server-side, and `reminderSettings` enforces an exact key whitelist (`hasOnly`). When you add or rename a field on these documents, update the rules too, or writes will fail with `permission-denied`.

**Dates:** dates are always local `YYYY-MM-DD` strings (`src/utils/dateUtils.js`). Never use `toISOString()` for a date key, because it can shift the day across time zones.

### i18n

English source strings are the translation keys: `t('Save Settings')`. Burmese translations live in `src/i18n/translations.js` and `src/i18n/reminderTranslations.js` (looked up in that order). The language preference is stored in localStorage (`work-tracker-language`). Every new user-facing string needs a Burmese entry, and `check:translations` only detects `t()` calls with a literal string argument.

### Currency

`CurrencyContext` changes **formatting only**; amounts are never converted. Supported currencies are listed in `CURRENCIES` (the default is KRW). Format money through `useCurrency().formatCurrency`, not by hand.

### Daily push reminders

1. `src/services/workReminders.js` registers `public/firebase-messaging-sw.js`. It passes the Firebase config as query-string parameters on the worker URL, because the worker cannot read Vite env vars.
2. It stores the device's FCM installation ID in `pushTokens`, and the reminder time plus IANA time zone in `reminderSettings/daily`.
3. `functions/index.js` is a scheduled function (Node 22, firebase-functions v2) that runs every 5 minutes. It matches each user's local time, skips the day if a work record already exists, uses `lastSentLocalDate` to avoid sending twice, and deletes installation IDs that are no longer registered.
4. If you change the Firebase SDK version, update the `importScripts` version in the service worker to match.

### Leftovers

`src/pages/ExchangeRates/` and its translation keys still exist, but the `/rates` route now redirects to `/`. The feature was removed from navigation.
