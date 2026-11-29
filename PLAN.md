# SHOS-V2 — Current plan

This is the canonical queue for what comes next. Detailed item descriptions live
in `BACKLOG.md`; the dated record of shipped work lives in `docs/HISTORY.md`;
the audit index lives in `docs/audits.md` with `audit-tracker.json`.

## Current queue

1. **Release decision: versioning and signing.** Decide the next `versionCode`
   and the distribution signing plan before a wider beta. Source:
   `docs/RELEASE-DECISIONS.md` §§1, 3–5. Existing sideloaded users depend on
   stable signing for in-place updates.
2. **Finish the device-only release pass.** Use
   `docs/DEVICE-TEST-CHECKLIST.md` and `docs/DEVICE-TESTING.md`; many checks are
   already recorded in `docs/HISTORY.md` and the archived 18 Nov handover.
   Reconcile each item against those records before testing.
3. **Complete the public beta path.** Add a beta install/feedback section to
   `README.md` and set the repository description, topics, and homepage so a
   cold internet user can find, download, and understand the APK. Keep the
   public-alpha rule: demo data and sanitized evidence only.
4. **Keep the documentation homes clean.** Archived handovers live in
   `docs/archive/`; current work stays here; shipped reasoning goes to
   `docs/HISTORY.md`; audit findings go to `docs/audits.md`.

## Source map

| Need | Source |
|---|---|
| Current work | this file + `node scripts/session-bridge.mjs pool list` |
| Detailed item descriptions | `BACKLOG.md` |
| Shipped work and why | `docs/HISTORY.md` |
| Rejected or challenged items | `docs/reviews/2026-11-17/CONSOLIDATED-BACKLOG.md` |
| Audit index | `docs/audits.md` + `audit-tracker.json` |
| Historical raw audit log | root `AUDITS.md` (historical evidence only) |
| Release decisions | `docs/RELEASE-DECISIONS.md` |
| Device checklist | `docs/DEVICE-TEST-CHECKLIST.md` + `docs/DEVICE-TESTING.md` |
| Archived handovers | `docs/archive/` |

The canonical audit home is `docs/audits.md`. The root `AUDITS.md` is retained
as historical evidence and carries its own archive notice.
