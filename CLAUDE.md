# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev                 # Vite dev server (served under /work-tracker/)
npm run build               # production build → dist/
npm run preview             # preview the built app
npm run lint                # oxlint (config: .oxlintrc.json)
npm run check:translations  # verify every t('...') literal has a Burmese translation; exits 1 on missing/mojibake
npm test                    # node:test suite in tests/ (salary math, reminder time math, notification text)
node --test tests/reminders.test.js   # run a single test file
npm run sync:functions      # copy src/utils/salaryCalculations.js into functions/shared/ (also runs as functions predeploy)
npm run deploy              # publish dist/ to GitHub Pages via gh-pages (build first)
firebase deploy --only firestore,functions   # rules + indexes + reminder functions
```

Validate changes with `npm test`, `npm run lint`, `npm run check:translations`, and `npm run build`. The only lint warnings are 6 existing `only-export-components` warnings in `src/context/` (each context file exports its hook).

The app needs a `.env` with the `VITE_FIREBASE_*` keys listed in `.env.example` (including `VITE_FIREBASE_VAPID_KEY` for push). `src/services/firebase.js` only logs a console warning when keys are missing.

## Architecture

A client-only React 19 + Vite SPA with a Firebase backend (Auth + Firestore), plus Cloud Functions in `functions/`. Tailwind v4 is loaded through `@tailwindcss/vite`. The `@` import alias maps to `src/`.

**Routing and base path:** the app uses `HashRouter`, and `vite.config.js` sets `base: '/work-tracker/'` for GitHub Pages hosting. Any asset or service-worker URL must be built from `import.meta.env.BASE_URL`, never `/`.

**Provider order (`src/App.jsx`):** `LanguageProvider → ToastProvider → EmailLinkGate → AuthProvider → CurrencyProvider → HashRouter`. Each provider can only use the providers outside it. For example, `CurrencyProvider` reads `profile.currency` from auth, and `EmailLinkGate` (which finishes email-link sign-in before auth mounts) can use `t()` but not auth.

**Auth gating (`src/components/ProtectedRoute.jsx`):** `ProtectedRoute` requires both a signed-in user and a Firestore profile document (`users/{uid}`). If the profile is missing, it redirects to `/complete-profile`, which is guarded by `OnboardingRoute`.

**Layers:** `services/` wraps all Firestore and Auth calls and turns Firebase errors into user-friendly messages (e.g. `WorkRecordError`). `hooks/` subscribe to services with `onSnapshot` (`useMonthRecords`, `useYearRecords`, `useMonthSettings`). Pages and components never call Firestore directly.

### Data model

The README's "Data Model" section has the full field list.

- `users/{uid}`: profile, default `hourlyRate`/`taxRate`, `currency`, optional `monthlyGoal` (net pay; 0 = none).
- `users/{uid}/workRecords/{YYYY-MM-DD}`: **one document per day**, keyed by date. It holds an `entries` array (each entry has its own hours, minutes, rates and gross/tax/net, plus optional start/end time) and day-level totals summed from the entries. `saveDayEntries` and `recalculateRecordsWithNewRates` in `services/workRecords.js` are the app's write paths. Pass `{ isNew: true }` to `saveDayEntries` only when the day has no record yet, so `createdAt` is set once.
- `users/{uid}/monthSettings/{YYYY-MM}`: an optional per-month rate override. Changing it batch-recalculates that month's entries, after the user confirms.
- `users/{uid}/reminderSettings/daily` and `users/{uid}/pushTokens/{fid}`: reminder settings and one installation ID per device.
- `quickLogTokens/{token}` (top level): single-use grants behind the notification's "Same as last" button. Only the server writes them; the rules deny all client access.

Each entry stores the rates that were active when it was saved, so changing the default rate in Settings never rewrites history. All salary math lives in `src/utils/salaryCalculations.js`; reuse it rather than duplicating calculations. Cloud Functions can't import from `src/`, so they use a generated copy at `functions/shared/salaryCalculations.js`. Never edit the copy: run `npm run sync:functions`. `npm test` fails if the copy is stale.

**Firestore rules (`firestore.rules`)** validate field types and ranges server-side, and `reminderSettings` enforces an exact key whitelist (`hasOnly`). When you add or rename a field on these documents, update the rules too, or writes will fail with `permission-denied`.

**Dates:** dates are always local `YYYY-MM-DD` strings (`src/utils/dateUtils.js`). Never use `toISOString()` for a date key, because it can shift the day across time zones.

### Theme and home screen

All colors are CSS variables in `src/index.css`, with dark values under `html[data-theme='dark']`. Use `var(--…)` in classes, never a raw hex, or dark mode breaks. White text sits only on `--accent`, `--work` and `--danger`. `ThemeContext` stores System/Light/Dark in localStorage, and an inline script in `index.html` applies it before React loads. The calendar heat map uses `--heat-1..4` with matching `--heat-fg-*` text colors.

The streak, "Same as last" and heat levels come from `src/utils/streak.js` (tested in `tests/streak.test.js`), fed by `useRecentRecords` (the newest 60 day-records). Adding time from the form or the Today card ends on the `Celebration` view, not a toast; edits and deletes still use toasts.

### i18n

English source strings are the translation keys: `t('Save Settings')`. Burmese translations live in `src/i18n/translations.js` and `src/i18n/reminderTranslations.js` (looked up in that order). The language preference is stored in localStorage (`work-tracker-language`). Every new user-facing string needs a Burmese entry, and `check:translations` only detects `t()` calls with a literal string argument. Notification text is separate: it lives server-side in `functions/messages.js`.

### Currency

`CurrencyContext` changes **formatting only**; amounts are never converted. Supported currencies are listed in `CURRENCIES` (the default is KRW). Format money through `useCurrency().formatCurrency`, not by hand.

### Daily push reminders

1. `src/services/workReminders.js` registers `public/firebase-messaging-sw.js`. It passes the Firebase config as query-string parameters on the worker URL, because the worker cannot read Vite env vars. It saves the device's FCM installation ID in `pushTokens`, and in `reminderSettings/daily` it saves the time, IANA time zone, `language`, and `nextSendAt` (the next UTC instant the reminder is due).
2. `ReminderSync` in `AppShell.jsx` keeps `language`, `timeZone`, and `nextSendAt` current whenever the app opens or the language changes.
3. `functions/index.js` → `sendDailyWorkReminders` runs every 5 minutes (region `asia-northeast3`). It queries only the reminders that are due, using `nextSendAt <= now`, which needs the collection-group index override in `firestore.indexes.json`. It skips the day if a work record exists, or if the reminder is more than 1 hour overdue. Then it moves `nextSendAt` to the next day. `functions/time.js` does the time-zone math and handles DST; `functions/messages.js` holds the rotating English and Burmese text, the streak message, and the button labels.
4. Notifications are FCM **data-only** messages (every value is a string), and the service worker builds them. When the app is in the foreground, `AppShell` forwards the message to the worker by `postMessage` so it looks the same.
5. The notification buttons are **✅ Same as last** and **✏️ Enter hours**. The first makes the service worker POST a single-use token to the `quickLogWork` HTTPS function, which writes the day record in a transaction and returns confirmation text. The second, or a plain tap (iPhone shows no buttons), opens `#/?add=YYYY-MM-DD`, which `Dashboard` turns into an open add-time modal.
6. Keep the `importScripts` Firebase version in the service worker in step with the `firebase` package.

### Removed features

The Exchange Rates feature was removed. The `/rates` route only redirects to `/`, so old links still work.
