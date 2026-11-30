# SHOS-V2 — Current plan

This is the canonical queue for what comes next. Detailed item descriptions live
in `BACKLOG.md`; the dated record of shipped work lives in `docs/HISTORY.md`;
the audit index lives in `docs/audits.md` with `audit-tracker.json`.

## Current queue

1. **Finish the device-only release pass.** Use
   `docs/DEVICE-TEST-CHECKLIST.md` and `docs/DEVICE-TESTING.md`; many checks are
   already recorded in `docs/HISTORY.md` and the archived 18 Nov handover.
   Reconcile each item against those records before testing. The alpha/beta
   signing decision and its deferred private-keystore step are recorded in
   `docs/RELEASE-DECISIONS.md` §6.

Closed items and their evidence belong in git and `docs/HISTORY.md`, not here.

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
