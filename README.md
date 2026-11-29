# SHOS — Sexual Health Operating System

A personal sexual health + lifestyle tracker for one user. Not an EHR,
not a clinical record system, no clinical advice. On-device only — no
backend, no cloud sync, no accounts. Ships as an Android APK
(Capacitor) and a web/PWA build.

See [`CLAUDE.md`](./CLAUDE.md) for architecture rules, current known
issues, and where things live — kept current, unlike this file's old
version was. For AI sessions and contributors, [`docs/START-HERE.md`](./docs/START-HERE.md)
is the short entry point.

## Running locally

```
npm install
npm run dev
```

## Structure

- `src/App.jsx` — app shell: routing, global state, notification
  banners, App Lock/decoy mode. Feature screens live in `src/modules/`,
  not here.
- `src/main.jsx` — Vite/React entry point.
- `src/modules/` — one file per feature area (`SHOS_<Feature>_Prototype.jsx`):
  Contacts, Encounters, Medication Dashboard, Healthcare (Testing,
  Clinic Visits, Menstrual & Contraception & Pregnancy, Symptoms,
  Vaccinations), Home, Settings, Global Search, My Profile, Clinic
  Card, Attachments, Episodes (Timeline), Partner Notification,
  Registry Management, Option List Editor.
- `src/repositories/` — data layer (`getAll`/`getById`/`create`/`update`),
  localStorage-backed via `src/storage/storageAdapter.js`.
- `src/registries/` — small shared vocabularies (Kinks, Chems,
  Protection, Symptoms, Organisms, Results).
- `src/calculations/` — pure derived-data functions and the
  `*ReminderSync.js` notification-scheduling glue.
- `src/storage/` — cross-cutting platform services: backup/export,
  notifications, biometric auth, location, calendar sync, update
  checks.
- `android/` — the Capacitor native Android project.

## Building the Android APK

Handled by `.github/workflows/build-apk.yml` on every push to `main` —
publishes a debug build for evaluation to a public GitHub Release tagged
`latest`. To build locally: `npm run build && npx cap sync android && cd android &&
./gradlew assembleDebug`.

## Beta testing

SHOS is a public alpha. The repository ships with demo data and sanitized
evidence only; records you enter stay on your device. The APK is a debug build
for evaluation, not a production release.

- **Android:** download the current beta APK from
  [`latest`](https://github.com/drwho2001/SHOS-V2/releases/download/latest/SHOS.apk).
  Android may ask you to allow installation from unknown sources.
- **Web/PWA:** open the [hosted app](https://drwho2001.github.io/SHOS-V2/).
  On iPhone or iPad, use Safari → Share → Add to Home Screen.
- **Feedback:** use [GitHub issues](https://github.com/drwho2001/SHOS-V2/issues)
  or the email link in Settings → About.

Do not include personal health data, names, dates, locations, or identifiers in
issues or email. If you use Settings → Developer tools → Error log → Copy
report, review and remove identifying details before pasting it. Screenshots,
backups, and device dumps follow the same private-data rule in
[`docs/CHANGE-PROCEDURE.md`](./docs/CHANGE-PROCEDURE.md).
