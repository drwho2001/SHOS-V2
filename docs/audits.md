# Audits — SHOS-V2

Consolidated audit findings. Each entry: scope, finding, action/pool task.

The raw historical log remains at root `AUDITS.md`. It is evidence from the
time it was written; use `docs/HISTORY.md` and current code for status.

## Touch targets
- Scope: all modules + App.jsx + settings.
- Finding: interactive icons <20px across 12 modules, App.jsx, settings.
- Action: enlarged to 20px + padding. Shipped ff37902, 963ecae, fc75a12, 2f7eb4e. Settings still has ~100 cursor:pointer sites without minHeight:44 (t184).

## Icon-only UI
- Scope: all src.
- Finding: only 2 icon-only elements (Contacts Star, Warning) with reasoned verdicts.
- Action: gated by iconOnlyUIAudit.test.js; no changes needed.

## Escape-to-close
- Scope: 21 modules.
- Finding: only Home/Healthcare lack useEscapeToClose; neither has role=dialog overlays. No gaps.

## Backup coverage
- Scope: 29 data repositories.
- Finding: all wired in backupService; only clearSampleData/resetAllData (utilities) absent. No gaps.

## Widget default redaction
- Scope: widgetPrivacy.js.
- Finding: defaults redacted, allowlists fail-closed. No code changes.

## Beta walkthrough + barrier label (17 Nov 2026)
- Scope: fresh install, every screen/sub-screen/form/toggle, dark + light; full report `AUDIT-2026-11-17.md`, ranked fixes `BETA-ACTION-PLAN.md`.
- Findings: update banner never dismisses (`App.jsx` sessionStorage/localStorage mismatch); ~15 icon 404s + CSP font/meta errors; repeated summary cards across Healthcare tabs; no "Restore demo data" action; transient all-zero counts in Developer tools; multiple settings dialogs stay mounted; two simultaneous "ongoing" periods allowed; pregnancy test form has no sample type while Testing does.
- Action on barrier label: SHIPPED — `canonicalProtectionNames()` folds "None"/"No condom" into one derived "No barrier method"; search + filter added; 27 tests pass, lint/build clean. Remaining findings captured in `BETA-ACTION-PLAN.md` R1–R13; owner decisions recorded in `docs/HISTORY.md` and `BACKLOG.md`.

## Meta
- All findings also logged in session bus (notices #511-#538).

## Escape-to-close (settings)
- Scope: 20 settings screens with role=dialog.
- Finding: none use useEscapeToClose.
- Action: extracted to pool (t185).
## Touch targets (settings)
- Scope: settings screens.
- Finding: ~100 cursor:pointer sites without minHeight:44.
- Action: extracted to pool (t186).
## Dark-mode accent resolution
- Scope: modules.
- Finding: Home active-session border uses ACCENTS.encounters in dark mode without resolveDarkAccent.
- Action: extracted to pool (t187).
## Modal overlays (role=dialog)
- Scope: modules.
- Finding: many fixed overlays lack role=dialog (e.g., Medication 14 fixed/8 dialog, Contacts 9/3). Not all fixed overlays are modals; needs manual review.
- Action: extracted to pool (t192 finding).
## ARIA labels (settings)
- Scope: settings screens.
- Finding: role=button elements without aria-label all have visible text. No gaps.
## Quick audits (batch)
- Dark-mode accent: only Home active-session border uses ACCENTS.encounters without resolveDarkAccent (line 958). Action: t187.
- Modal overlays: many fixed overlays lack role=dialog (Medication 14/8, Contacts 9/3). Needs manual review. Action: t192 finding.
- Escape-to-close: modules complete (only Home/Healthcare lack, no dialogs); settings 20 screens with dialogs lack it. Action: t185.
- ARIA labels: settings role=button elements without aria-label all have visible text. No gaps.
## Medium audits
- Orphan reference coverage: 17/17 pass.
- Backup preference/migrations/seed-import: 36/36 pass.
- Icon-only UI audit: 5/5 pass.
## Large audits
- Widget privacy: 22/22 pass.
- Seed id collision/routing: 57/57 pass.
- Disclosure copy guard: 9/9 pass.
- Widget visibility restored: 9/9 pass.
## Large audits (remaining)
- i18n: Settings module has 0 t()/tr() calls; adoption uneven. Action: t193.
- Smoke test: 32 flows; CRUD gaps for encounter, testing, clinic visit, medication. Action: t194.
- Native/device validation: requires CI build-apk + real device; not runnable locally.
- Accessibility contrast/live regions: manual audit pending.
## Remaining audits
- Accessibility contrast/live regions: manual audit pending. Action: t195.
- Native/device validation: CI build-apk + real device. Action: t196.
## Manual audits (28 Oct 2026)
- Bubble/chip height regression: fixed (removed accidental minHeight:44 from chips/bubbles, t197).
- PrEP coverage calculation: fixed (encounter form passed DoxyPEP logs where PrEP logs were meant; brand/genus detection widened). Recheck on device with Descovy/Truvada (t199, t205).
- Streak spacing regression: fixed. Root cause was minHeight:44 on the 11px AdherencePill info icon, which stretched the streak row; tap target is now padding:16/margin:-16 with the row height unchanged (t200, t206).
- Session workflow: attendee list now stores on the Session and per-activity role cards split Top/Bottom for fisting; still needs a manual pass (t201-t204, t207, t208).
- Live Session widget: manual device test required (t174).
- Vaccine smoke flow: retired from CI; manual check required (t173).

## Design audit queue (next pass, flagged 3 Dec 2026)
- **Contacts header icon spacing is uneven.** Live measurement on a 1080px-wide
  phone (build b5b0464): icon centres Search 573 / Download 644 / Profile 738 /
  Settings 853 / QuickExit 974 → gaps 71 / 94 / 116 / 121 px. The Search+Download
  boxes overlap (~41px) while Settings→QuickExit is wide. Cause: `ModuleBanner`'s
  Search and the Contacts `extras` use `margin:-8` on all sides (24px effective
  footprint), while Profile/Settings use `margin:"-8px 0"` (40px footprint), and
  QuickExit has its own 44px target — so per-icon effective widths differ and the
  flex `gap` cannot even them. Fix at the next design audit: normalise horizontal
  margins across the five action icons (and re-check `actionsGap` now Select has
  left the banner) without dropping QuickExit's 44px target. **Fixed 4 Dec 2026
  (owner-approved):** Profile and Settings now use `margin:"-8px"` and QuickExit
  `margin:"-10px"` on all sides, giving all five icons a 24px visual footprint
  while keeping the 44px touch target. The Select control was also resized from
  a 44px-tall button to the same compact pill as Filter. Guarded in
  `moduleBannerGuard.test.js`.

## Widget design audit — 3 Dec 2026
Baseline: build b5b0464 on a 1080x2400 phone in portrait. Page 4 = owner-resized
mixed-size layout; pages 5/6 = original picker sizes. Captures at Full (41-43),
Redacted (35-37) and Off (38-40), private copies under `SHOS-artifacts`. Owner
decided: fix root causes, "No cycle data" copy, widget respects the menstrual
tracking toggle, and include the clipping fix in this pass.

**Fixed**
- Cycle tile's stale "Tracking - Menstrual": it was a phase-derived Redacted line
  left on screen because `cycleWidgetSync.js` skipped the bridge call with no
  usable cycle day; the Java Redacted branch also never cleared it. The pusher now
  always pushes one update; with tracking off or no data it sends day:0 and no
  phase/date/flow. Full renders "Menstrual Cycle / No cycle data", Redacted
  "Tracking - no data", Off blanks. Flipping the tracking toggle re-pushes widgets.
  Guarded by `cycleWidgetEmptyState.test.js`; BACKLOG 119b supersedes the old
  "working as designed" verdict.
- Redacted title clipping: `WidgetTextFit` accepted a wrap when the longest word
  fitted, without counting the lines the full string needed. In a `maxLines=2`
  title, "Antibiotics - no window" clipped to "Antibiotics - no" and "Clinic card
  -" lost its value. The fitter now measures a greedy space-only wrap and keeps
  stepping down until the whole string fits in the declared lines; the decision
  log reports `WRAPS lines=N`. Guarded in `widgetTextFitMaxLinesGuard.test.js`.

**Checked, no change needed**
- Truncation guard: 18 `fit()` call sites, both `maxLines` and `maxSp` asserted
  against each layout (`widgetTextFitMaxLinesGuard.test.js`). CLAUDE.md's stale
  "19" corrected.
- Width-based field dropping on narrow tiles is documented design (DoxyPEP and
  Clinic Card providers), not accidental truncation. The shorter text on the
  resized page 4 is this, not a render fault.
- Light/dark variants already exist: light teal in `values/colors.xml`, dark green
  in `values-night/colors.xml`, AA contrast checked in `widgetPaletteGuard.test.js`.
  The dark tiles on device mean night resources are active, not that a light
  variant is missing.
- Colour-blind friendliness: status is carried by words ("Active", "EXPIRED",
  "Take within 72h", "DUE", "Overdue", "Soon", "None") alongside colour; no
  colour-only status found.
- Spacing / vertical budget and resize bounds are already guarded
  (`widgetVerticalBudgetGuard.test.js`, `widgetPaletteGuard.test.js`).

**Deferred (owner-agreed, separate passes)**
- Re-render widgets when the system theme changes mid-session; app-launch sync
  already re-pushes.
- The green ring arc stays green in every state; changing it needs separate
  ProgressBars, not a tint.
- 9sp legibility floor on ring/countdown fields is an intentional format trade.
- General spacing pass, including the Contacts header item above.
- The unused "Tracking - Menstrual" tile: owner is XY male with no menstrual
  data, so a title-only tile is correct; remove from the home screen if unwanted.
- Device re-check done on build 6786cbd (private screenshots under
  `SHOS-artifacts/visual-qa/build-6786cbd`): 18 SHOS widgets preserved across the
  in-place install; Full shows "Menstrual Cycle / No cycle data"; Redacted shows
  "Tracking - no data" and an unclipped "Clinic card - nothing due"; all three
  tiers restored to Full afterwards with every field back and no blanks.
  Rotation was left untouched (accelerometer_rotation=1, user_rotation=0).

## Device pass — 3 Dec 2026 (remaining items)
Private screenshots: `SHOS-artifacts/visual-qa/device-pass-3dec`. Phone stayed in
portrait; `accelerometer_rotation=1`, `user_rotation=0` throughout, including
after a reboot. 18 SHOS widgets placed before and after.

**Passed**
- **Resize by hand via adb:** a long press (`input swipe x y x y 1200`) selects a
  widget and shows resize handles; dragging the right handle narrowed the DoxyPEP
  tile from 472px to 300px, and dragging back restored it. All fields reflowed —
  no clipping, no blanks — which exercises `onAppWidgetOptionsChanged`.
- **UK postcode lookup:** with Address lookup on, typing `SW1A 1AA` in a new
  contact's Address field resolved to "SW1A 1AA, City of Westminster, Greater
  London, England, United Kingdom" with OSM attribution. The form was closed
  without saving.
- **Widget tap deep-link, warm app:** tapping the DoxyPEP tile opened the
  Medication dashboard. Tapping another data tile opened the Medication module.
- **Privacy settings:** no account/server/cloud; Disclosure = Detailed (owner's
  choice, not the widget tier), Anonymise off, App Lock off, Revert PIN set,
  Allow screenshots on (owner's deliberate choice). Settings → Data & network
  confirms the problem-report endpoint is blank and both other outbound paths
  are disclosed to the user.

**Findings needing owner decision (not fixed here)**
- **Widgets show Full data after reboot before the app is opened.** After an adb
  reboot and launcher restore, the tiles were full (medication names, test date,
  countdown) — contrary to `WidgetBootReceiver`'s stated guarantee that rendered
  pixels are blanked at `LOCKED_BOOT_COMPLETED` until the next app-driven update.
  No SHOS process was running at the time. Candidate causes: the reboot receiver
  is racing the launcher's restore, or a launcher-driven
  `onAppWidgetOptionsChanged` re-renders from the encrypted store after the
  blanking pass. **Fixed 3 Dec 2026:** `WidgetPrefs` now carries a `boot_blank`
  latch, set by `WidgetBootReceiver` at boot (and on Off) and cleared only by a
  real Full/Redacted bridge update. Every data provider renders its own layout
  with `widget_root` set to `GONE` while the latch is set, so launcher re-renders
  cannot republish stored data. The shared "Open SHOS to load" text belongs to
  the separate `prefs == null` fail-closed path, not to the latch. Guarded in
  `widgetBootBlank.test.js`.
  **Device re-check 4 Dec found the latch alone insufficient:** after a real
  reboot the widgets still showed Full-tier data. The launcher restores its
  cached RemoteViews after the boot broadcast, overwriting the single blank.
  `WidgetBootReceiver` now re-blanks at 3s and 15s after each boot broadcast,
  so the later passes outlast that restore. **Device re-check 4 Dec, twice, with
  and without MIUI Autostart enabled: Full-tier data was still visible after
  reboot with no SHOS process running.** The receiver/latch/delayed-pass
  approach does not deliver the documented guarantee on this Xiaomi device.
  **Owner decision 4 Dec: publish with this as a known limitation** rather than
  attempt a third mechanism before release. Revisit with a provider-side
  boot-time comparison after release; see notice #759.
- **A stale custom-scheme launch URL can replay on cold start.** After one
  `com.shos.app://...` URI was delivered, later cold starts and a Quick Add
  widget tap landed on that earlier screen instead of the tapped widget's target
  (Add Contact opened Healthcare → Testing). `App.jsx` calls
  `CapacitorApp.getLaunchUrl()` on every mount; the returned URL appears not to
  clear. Warm widget taps routed correctly. **Fixed 3 Dec 2026 after the owner
  approved:** `App.jsx` now consumes `getLaunchUrl()` once per process via
  `routeLaunchUrl`, so an old URL cannot be replayed; `appUrlOpen` still fires for
  every live tap, including repeated taps of the same Quick Add widget. Guarded
  in `widgetDeepLinkWiring.test.js`; device re-check after the next APK is owed.
- **Android auto-backup includes all shared preferences.** `AndroidManifest.xml`
  has `allowBackup="true"` and `backup_rules.xml` includes
  `domain="sharedpref" path="."`, which covers the widget's
  `EncryptedSharedPreferences` (Full-tier health data). This conflicts with the
  "no cloud" claim unless the owner has deliberately opted into device backup.
  **Owner decision 3 Dec 2026: keep the current backup rules as they are.** No
  code change.

## Pre-publish static audit — 4 Dec 2026

Two high notification bugs, owner-approved for this release:
- Overdue vaccination reminders had no `shouldAnnounceDue` guard, so the 60s
  poll re-armed a `now+3s` notification continuously. `vaccinationReminderSync.js`
  now uses the same once-per-process signature guard as meds and refill.
- Testing, clinic-visit and vaccination snoozes were overwritten by the next
  sync, because only the banner's due-state read honoured them. Each sync now
  returns early while its snooze alarm owns the notification id. Guarded in
  `notificationSnoozeAndOnceGuard.test.js`.

Deferred until after release (owner agreed): pause "resumes on its own" copy
and re-arming, test-notification master-switch wording, safety-check-in bypass
wording, Contacts duplicate O(n²) scan, Testing `isRecentTest` O(n² log n) sort,
Encounters linear attendee-name lookup, day-boundary clock samples, dynamic
a11y, TalkBack, long-list thresholds, real OS notification timing, FHIR import
round-trip, date edges (31st/DST). Private evidence:
`SHOS-artifacts/browser-audit-3dec/`.
