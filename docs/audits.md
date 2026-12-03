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
  left the banner) without dropping QuickExit's 44px target. Deferred per owner;
  `ModuleBanner` is shared, so this belongs in the design-audit pass.
