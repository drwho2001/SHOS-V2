import React, { useState, useRef, useEffect, useCallback, useMemo, Suspense, lazy } from "react";
import { useReducedMotion } from "./calculations/useReducedMotion";
import { countSampleData } from "./repositories/clearSampleData";
import { resolveQuickExitPlan } from "./calculations/quickExit";
import { isUpdateNoticeDismissed, updateDismissValue } from "./calculations/updateNotice";
import { resolveDeepLinkRoute } from "./calculations/deepLinkRoutes";
import { syncAllWidgets } from "./calculations/syncAllWidgets";
import { useDarkModePreference } from "./calculations/darkModePreference";
import { FONT_FAMILY, NEUTRAL_DARK as DARK } from "./calculations/designTokens";
// ADDED — real architecture extraction, see each file's own header.
import HomeScreen from "./modules/SHOS_Home_Prototype";
import { exportBackup, inspectBackupFile, decryptBackupEnvelope, restoreFromParsedBackup } from "./storage/backupService";
import { clearAllDrafts } from "./storage/draftStorage";
// ADDED — real architecture extraction, see that file's own header.
import TourOverlay from "./modules/InteractiveTour";
import { PrivacySettingsRepository } from "./repositories/privacySettingsRepository";
import { checkBiometryAvailable, authenticateWithBiometrics } from "./storage/biometricAuthService";
import { setScreenshotsAllowed } from "./storage/screenSecurityService";
// ADDED — Phase 4 (Sep 2026): the real vault-unlock entry points — see
// cryptoService.js's own header for the full design. bootUnlock() is
// this file's own new cold-boot gate (replacing shouldRelock() there —
// shouldRelock() still runs fine for the resume-from-background relock
// check further down, since the vault is already unlocked by then).
import { bootUnlock, unlockWithPin, unlockWithBiometric, isDuressPin, hasBiometricSlot, isMigrationNeeded, runMigrationIfNeeded, isVaultUnlocked, unlockAndResetPinWithRecoveryCode, hasRecoveryString, setVaultError, hasPinSlot } from "./storage/cryptoService";
// ADDED — Phase 4 (Sep 2026): real, pre-existing bug found while
// verifying this boot gate live — these three used to be self-invoking
// IIFEs at module load, which ran (and tried to storage.save()) BEFORE
// this file's own bootReady gate could ever resolve, failing every
// single cold boot once App Lock is on. See each file's own comment.
import { runKinkExpansionMigration } from "./registries/kinkRegistry";
import { runSampleTypeMigration } from "./repositories/customOptionListsRepository";
import { runSeedIdMigration } from "./storage/seedIdMigration";
import { runVaginalHealthMigration } from "./repositories/vaginalHealthMigration";
import { runPregnancyTestOwnershipMigration } from "./repositories/pregnancyTestOwnershipMigration";
import { syncDarkModePreferenceFromStorage } from "./calculations/darkModePreference";
import { AppPreferencesRepository } from "./repositories/appPreferencesRepository";
// ADDED 3 Sep 2026 — real ask: "clear notification awareness" — a
// static top-level import (unlike the existing dynamic ones inside the
// notification-action effect below) since these are now also called
// directly from the in-app due-meds banner's own button clicks, not
// just from a background listener. medicationReminderSync.js is a
// small, dependency-light pure-logic module — negligible bundle cost
// for a feature visible on every screen, every day.
import { getDailyMedsState, handleTakeAll, handleSkipToday, handleSnooze, syncMedicationReminders } from "./calculations/medicationReminderSync";
import { syncDoxyPepAlert } from "./calculations/doxyPepSync";
// ADDED — real ask: "Build the Testing/Refill/Clinic-visit reminder
// parity" — same static-import reasoning as medicationReminderSync
// above: these are now also called directly from in-app due-state
// banner buttons, not just background listeners.
import { getRefillDueMedications, getRefillAwaitingCollection, handleUndoRefillRequest, handleMarkRefillRequested, handleMarkRefillCollected, handleCancelRefill, handleSnoozeRefill, syncRefillReminder } from "./calculations/refillReminderSync";
import { getTestingDueState, handleSnoozeTesting, syncTestingReminder } from "./calculations/testingReminderSync";
import { getVaccinationDueState, handleSnoozeVaccination, syncVaccinationReminders } from "./calculations/vaccinationReminderSync";
import { getClinicVisitDueState, handleSnoozeClinicVisit, syncClinicVisitReminders } from "./calculations/clinicVisitReminderSync";
// ADDED — real ask: "standardise UI/appearance." Shared design tokens,
// the actual foundation — see designTokens.js for full reasoning and
// honest scope (this is a start, not a finished migration).
import { NEUTRAL, ACCENTS, ACTION, ACCENT_SOLID_FILL, RADIUS, TYPE, resolveDarkAccent, applyRealAccentOverrides } from "./calculations/designTokens";
// ADDED 28 Sep 2026 (Phase 2b) — the pure "what does back do" / "should the
// search-return affordance show" decisions, split out of this file precisely so
// they can be unit-tested. See backNavigation.js's own header.
import { decideBackAction, shouldOfferSearchReturn, buildSearchReturn, BACK_ACTION } from "./calculations/backNavigation";
import { handleOverlayBack } from "./calculations/overlayBackStack";
// ADDED 28 Sep 2026 (Phase 3 fix) - the acknowledge sheet was a role="dialog"
// with no Escape handling, which re-created the keyboard-trap defect the
// previous session removed from 46 other components. Wired here rather than
// inline so the hook can actually own the lifecycle. See AcknowledgeSheet.
import { useEscapeToClose } from "./components/useEscapeToClose";
import { SkeletonList } from "./components/Skeleton";
import { useOverlayBackHandler } from "./components/useOverlayBackHandler";
// ADDED 28 Sep 2026 (Phase 3) — banner suppression. Pure, so it can be
// unit-tested; see reminderSuppression.js's own header for the design.
import {
  REMINDER_KIND,
  ACK_SCOPE,
  buildMedsSignature,
  buildRefillSignature,
  buildRefillAwaitingSignature,
  buildTestingSignature,
  buildVaccinationSignature,
  buildClinicVisitSignature,
  isBannerVisible,
  hasOutstandingAcknowledged,
  shouldSuppressDeviceNotification,
  pruneSpentAcknowledgements,
  appendSignature,
  upsertAcknowledgement,
  normaliseAcknowledgements,
} from "./calculations/reminderSuppression";
import { ModuleColorRepository } from "./repositories/moduleColorRepository";
import { useIsDesktopWidth } from "./calculations/responsive";
import { useLocalDayChange } from "./calculations/useLocalDayChange";
// ADDED — real ask: Home's title should read "[Name]'s dashboard".
import { HouseIcon as Home, UsersIcon as Users, PulseIcon as Activity, PillIcon as Pill, HospitalIcon as Hospital, WarningIcon as AlertTriangle, EyeIcon as Eye, TestTubeIcon as TestTube, SyringeIcon as Syringe, FingerprintIcon as Fingerprint, LockIcon as Lock, XIcon as X, CaretLeftIcon as ChevronLeft, ClockIcon as Clock } from "@phosphor-icons/react";
// CHANGED — real Tier 1 decision: Phosphor, replacing lucide-react.
// Every icon aliased directly in ONE import statement, back to its
// original lucide name — deliberately one consistent pattern (not
// mixed with a separate const-reassignment block, which got messy on
// a first attempt and was corrected before shipping) so every actual
// icon *usage* below is completely unchanged, only the import source
// changed. Real, flagged uncertainty at the time: ClipboardCheck/
// ClipboardList needed different real Phosphor names to avoid a
// genuine naming collision (both were used in this same file then) —
// used the closest real equivalents. Both have since been removed
// again as their last call sites went, so the collision is moot.

// Module-scoped, so it survives an App remount within one process but resets
// on a genuine cold start. Capacitor's getLaunchUrl() on this device keeps
// returning the FIRST custom-scheme URL after it has been delivered, so without
// this one-shot guard every later cold start replays an old widget/shortcut
// screen (measured 3 Dec 2026).
let lastHandledLaunchUrl = null;

// Lazy-loaded modules for route-based code splitting
const ContactsModule = lazy(() => import("./modules/SHOS_Contacts_Prototype"));
const EncountersModule = lazy(() => import("./modules/SHOS_Encounters_Prototype"));
const MedicationDashboard = lazy(() => import("./modules/SHOS_Medication_Dashboard_Prototype"));
const HealthcareScreen = lazy(() => import("./modules/SHOS_Healthcare_Prototype"));
const SettingsScreen = lazy(() => import("./modules/SHOS_Settings_Prototype"));
const MyProfileModule = lazy(() => import("./modules/SHOS_MyProfile_Prototype"));
const GlobalSearchScreen = lazy(() => import("./modules/SHOS_GlobalSearch_Prototype"));

// CHANGED 18 Aug 2026 — real persistent bottom nav, replacing the old
// top switcher. Per Doc 1 (Master Navigation Map v1.0): five tabs —
// Home · Contacts · Activity · Medication · Healthcare. Healthcare
// doesn't exist as a real screen yet (needs Testing/Vaccination/Clinic
// Visits, none built), shown but disabled rather than omitted or
// faked. Home is now real (see HomeScreen below, added 19 Aug 2026) —
// a genuine summary + quick-add screen, not a placeholder.
//
// My Profile is deliberately NOT a tab here — Doc 1 places it under
// Settings, not primary nav. Reached from Contacts for now (see the
// header icon in SHOS_Contacts_Prototype.jsx) until a real Settings
// screen exists to give it a permanent home.
// CHANGED 19 Aug 2026 — Healthcare is now real, starting with Testing.
// Doc 1 groups Testing/Clinic Visits/Vaccinations/Symptoms Tracker
// under one Healthcare tab; only Testing exists so far (Clinic Visits/
// Vaccinations/Symptoms Tracker deliberately not started this session
// — see testingRepository.js's header for the scope-cut reasoning).
// Healthcare's own component is Testing directly for now; if/when the
// others exist, this tab gets its own internal sub-nav rather than
// staying single-purpose.
// ADDED 19 Aug 2026 — Healthcare now has two real modules (Testing,
// Clinic Visits), so it needs its own internal sub-nav rather than
// pointing straight at one module. A simple segmented control, not a
// second bottom nav — Doc 1 only specifies one bottom nav bar.
// Quick-add always lands on Testing's sub-tab specifically, matching
// Home's existing "Log test" button; Clinic Visits' own quick-add
// (added this round) switches to that sub-tab instead.
// FIXED 26 Aug 2026 — this used to be a known scope limit: tapping a
// linked test from a Clinic Visit's detail view only switched to the
// Testing sub-tab's list, not a true deep-link to that specific
// test's detail screen. Turned out not to need the bigger
// "every module accepts an open-this-record prop" infrastructure
// this comment originally called for — that mechanism (openRecordId/
// onConsumedRecordOpen) already existed for the app-wide Global
// Search flow, and VisitDetail was ALREADY passing the specific test
// id (onOpenTest?.(t.id)) — Healthcare's own wiring was just
// discarding it. Real fix in SHOS_Healthcare_Prototype.jsx: a local
// pendingTestId state, merged with the global openRecordId when
// rendering TestingModule.

// CHANGED 19 Aug 2026 — reordered per the user's ask: Contacts, Activity,
// Home (centred), Medication, Healthcare. Each tab now carries its own
// accent color, matching that module's own established theme (Contacts
// teal, Activity pink, Medication blue, Healthcare blue) — the nav
// icons themselves stayed one flat color before, inconsistent with
// every module's own color identity. Home gets its own distinctive
// treatment (dark, circular, raised) rather than a flat accent, since
// it isn't tied to one domain color the way the other four are — see
// the nav bar's own render logic below for the raised-circle styling.
// CHANGED 20 Aug 2026 — real bug found in the design-unification pass:
// Medication's nav accent (#3B82F6) didn't actually match Medication
// Dashboard's own accent (medsBlue, #3D63C9/ACCENTS.medication) despite
// this comment block's own stated intent above — the nav tab and home
// quick-add button were a visibly different, lighter blue than the
// screen they represent. Now reads from ACCENTS directly (same as the
// other three domain tabs, already imported in this file) so this
// can't silently drift from the module's own color again.
// ADDED — real ask: "opening back to last page" — the grace window for
// resuming on the last tab instead of Home, in minutes. A guide value
// per the user's own framing, not exposed as a configurable setting —
// mirrors App Lock's own appLockGraceMinutes in spirit, just a fixed
// constant rather than a second user-facing dial for a low-stakes
// navigation convenience.
const RESUME_GRACE_MINUTES = 10;

// ADDED 20 Oct 2026 (t123) — the app's own refresh counter.
//
// WHY IT EXISTS. Five smoke-suite assertions check that a DISMISSED reminder
// banner does not come back on the next due-state refresh. They were
// vacuous, and measurably so: dispatching a visibilitychange produced ZERO
// DOM mutations, because the app is idle and React does not re-render when
// no state changed. A negative assertion on a state that is SUPPOSED to be
// unchanged passes identically whether the refresh ran and correctly kept
// the banner hidden, or whether the refresh never ran at all. The suite
// could not tell the two apart, and so could not fail.
//
// WHAT IT IS. One DOM attribute on <body>, incremented by the refresh
// handler when it has actually finished its work. It is deliberately NOT
// React state: a state change here would re-render the whole app tree (no
// React.memo in this codebase) every 60 seconds, for a value no user can
// see, which is exactly the cost the repo's own useLocalDayChange hook
// header warns about. It carries no user data - a count is not health data
// - and it is invisible to the user.
//
// WHERE THE COUNT LIVES. In the DOM attribute itself, rather than in a
// module-level variable, so the thing the test reads and the thing the app
// writes cannot drift apart, and so a page reload resets both.
//
// WHEN IT IS INCREMENTED. At the END of checkDueMeds, after the due state
// has actually been computed - not at the start. A counter that ticked on
// entry would claim "the refresh ran" for a refresh that bailed out on a
// locked vault and did no work at all, which is the same vacuous assertion
// wearing a different hat.
const markRefreshCompleted = () => {
  try {
    const el = document?.body;
    if (!el) return;
    const next = Number(el.dataset.shosRefreshCount || "0") + 1;
    el.dataset.shosRefreshCount = String(next);
  } catch {
    // No document (unit-test environment) - the counter is diagnostic only,
    // and a missing counter must never break a refresh.
  }
};

const TABS = [
  { key: "contacts", label: "Contacts", icon: Users, component: ContactsModule, accent: ACCENTS.contacts },
  { key: "activity", label: "Encounter", icon: Activity, component: EncountersModule, accent: ACCENTS.encounters },
  { key: "home", label: "Home", icon: Home, component: null, accent: ACCENTS.home },
  { key: "medication", label: "Medication", icon: Pill, component: MedicationDashboard, accent: ACCENTS.medication },
  { key: "healthcare", label: "Healthcare", icon: Hospital, component: HealthcareScreen, accent: ACCENTS.healthcare },
];

// ADDED 9 Sep 2026 — real ask: the "tab reorder" part of the Settings/
// Management ask (see AppPreferencesRepository's own tabOrder comment
// for the full context). Home always stays in the centre position
// (index 2 of 5) — its own raised-circle rendering below is written
// specifically for that position, and it's the one tab this app's own
// design deliberately never treats as equal to the other four (see the
// bottom nav's own comment on why Home gets different treatment). Only
// the other 4 tabs' own left-to-right order is ever affected by
// tabOrder. Falls back to TABS' own built-in order whenever tabOrder
// is null (never set) OR isn't a real permutation of the expected 4
// keys (a stale/corrupt stored value, or a future TABS change adding/
// removing a tab) — same defensive validation already applied to
// lastActiveTab elsewhere in this file.
function getOrderedTabs(tabOrder) {
  const nonHome = TABS.filter((t) => t.key !== "home");
  const home = TABS.find((t) => t.key === "home");
  let ordered = nonHome;
  if (Array.isArray(tabOrder) && tabOrder.length === nonHome.length && nonHome.every((t) => tabOrder.includes(t.key))) {
    ordered = tabOrder.map((key) => nonHome.find((t) => t.key === key));
  }
  const mid = Math.ceil(ordered.length / 2);
  return [...ordered.slice(0, mid), home, ...ordered.slice(mid)];
}

// ADDED — real ask: "if in same module surely should be same colour" —
// the bottom nav's active-tab fill used tab.accent (the raw, light-
// mode ACCENTS value) directly, with no dark-mode resolution at all,
// so in dark mode it could show a visibly different shade than that
// SAME module's own screen (which does resolve for dark mode, with
// its own hand-picked companion where one exists — Encounters/
// Medication/Healthcare each chose theirs specifically so white text
// stays legible on it, same reasoning as designTokens.js's own
// comment on Healthcare's companion). TABS itself stays a plain
// module-level array — it's also used by the always-light restore-
// preview screen above, which must NOT resolve for dark mode — so
// this resolves per-tab at actual render time instead, using the
// EXACT SAME override key + companion each module's own screen
// already uses, not a second set of colours to keep in sync by hand.
const TAB_DARK_COMPANIONS = { activity: ["encounters", "#D370C7"], medication: ["medication", "#5B85F5"], healthcare: ["healthcare", ACCENTS.healthcare] };
function resolveTabAccent(tab, darkMode) {
  if (!darkMode) return tab.accent;
  const [overrideKey, companion] = TAB_DARK_COMPANIONS[tab.key] || [tab.key, undefined];
  return resolveDarkAccent(overrideKey, tab.accent, companion);
}

// ADDED 19 Aug 2026 — real Home screen: a genuine summary of recent
// activity across the three built modules, plus quick-add buttons that
// actually jump straight into each module's real add flow (not just
// switch tabs and leave you to find the button yourself — see
// onQuickAdd below and the matching openAddOnMount prop each module
// now accepts). Reads directly from each repository on mount; this is
// a summary screen, not something that needs to stay live-reactive to
// changes happening on OTHER tabs while you're looking at Home.

// (Settings screen and its whole sub-tree — Export, Developer Tools,
// Registries, Privacy, Preferences — now live in
// modules/SHOS_Settings_Prototype.jsx. Real extraction, not deleted;
// see that file's own header for the reasoning.)

// ADDED — Phase 2 encryption groundwork, real loading-gate batch
// (Sep 2026). Shown for the brief window between mount and
// PrivacySettingsRepository.shouldRelock()/AppPreferencesRepository.
// getPreferences() actually resolving — see `bootReady` in App()
// itself for why this has to exist at all now that both repositories
// are async. Deliberately says nothing and asks nothing: it can't yet
// know whether App Lock is on, so it must look equally correct to
// someone about to see the lock screen and someone about to see their
// real dashboard. In practice this resolves in well under a video
// frame on-device (storageAdapter itself is still fully synchronous —
// this is a microtask-scale delay, not a real disk/network wait), so
// this is much more a correctness guarantee than a visible splash.
// CHANGED 30 Oct 2026 — can now show a real failure instead of spinning
// for ever. A vault that will not open is the one situation where
// carrying on is actively harmful: every collection would fall back to
// its sample data and look like a normal, if empty, app. Saying so is
// the only honest outcome.
function AppBootScreen({ error = null, onRetry = null }) {
  const [darkMode] = useDarkModePreference();
  if (error) {
    return (
      <div style={{ position: "fixed", inset: 0, background: darkMode ? DARK.bg : "#1B1B1F", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, padding: 32, textAlign: "center", zIndex: 999 }}>
        <div style={{ color: "#FFFFFF", fontSize: 17, fontWeight: 600 }}>Your data didn't open</div>
        <div style={{ color: "rgba(255,255,255,0.75)", fontSize: 14, maxWidth: 420, lineHeight: 1.5 }}>
          Nothing has been deleted or changed. The app could not unlock the key that reads your saved records, so it has stopped here rather than show you made-up sample data.
        </div>
        <div style={{ color: "rgba(255,255,255,0.5)", fontSize: 12, maxWidth: 420, wordBreak: "break-word" }}>{error.message || String(error)}</div>
        {onRetry && (
          <button type="button" onClick={onRetry} style={{ marginTop: 8, padding: "10px 20px", borderRadius: 10, border: "none", background: "#FFFFFF", color: "#1B1B1F", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>
            Try again
          </button>
        )}
      </div>
    );
  }
  return (
    <div style={{ position: "fixed", inset: 0, background: darkMode ? DARK.bg : "#1B1B1F", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 999 }}>
      <Activity size={32} color="#FFFFFF" style={{ opacity: 0.5 }} />
    </div>
  );
}

// ADDED 19 Aug 2026 — App Lock's own lock screen, real ask. Shown
// instead of the normal app whenever appLockEnabled is on — gates
// opening the app itself, distinct from Anonymise mode (which stays
// active independently once you're past this). Never on by default;
// reuses the same PIN as Anonymise mode's revert, per
// privacySettingsRepository.js's own reasoning.
// CHANGED — real ask: biometric unlock, layered on top of the PIN
// that already gates this screen — never a replacement. The PIN
// field below is always usable regardless of biometric state; a
// cancelled/failed/unavailable biometric attempt just leaves you here
// with the PIN field, same as before this existed.
function AppLockScreen({ onUnlock, onUnlockDecoy }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricAttempting, setBiometricAttempting] = useState(false);
  // PIN rate limiting: track failed attempts and lockout time
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);
  // ADDED 9 Sep 2026 — real ask: PIN-recovery/alternate-access, per
  // CLAUDE.md's own scoped design. Genuinely a real path, not a "reset
  // my whole app" nuclear option — the recovery string unlocks the SAME
  // real data, then a new PIN is set in this same step (collected
  // before the unlock even runs, see cryptoService.js's own
  // unlockAndResetPinWithRecoveryCode() for why this has to be one
  // combined call, not "unlock, then separately reset").
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryString, setRecoveryString] = useState("");
  const [recoveryNewPin, setRecoveryNewPin] = useState("");
  const [recoveryNewPinConfirm, setRecoveryNewPinConfirm] = useState("");
  const [recoveryError, setRecoveryError] = useState("");
  const [recoveryBusy, setRecoveryBusy] = useState(false);

  // CHANGED — Phase 4 (Sep 2026): a real, if plain, circular-dependency
  // problem — see cryptoService.js's own header for the full story —
  // meant this could no longer ask PrivacySettingsRepository which PIN
  // was typed (its own data is encrypted by the vault this screen
  // exists to unlock). The duress PIN is checked directly against
  // cryptoService's own pre-unlock-safe mirror (`isDuressPin()`) —
  // checked FIRST and returns early, so a duress-PIN entry never
  // attempts (and never fails) a real vault unlock. Anything else is
  // handed straight to cryptoService.unlockWithPin() — a wrong PIN
  // fails there for real (AES-GCM's own authentication tag), not via a
  // separate classification step.
  // CHANGED 20 Oct 2026 (t126): the duress PIN is no longer a STRING held in
  // the vault's unencrypted metadata - it is a PBKDF2 verifier, and this
  // compares a derived value against it. The check is still FIRST and still
  // returns early, so a duress-PIN entry never attempts (and never fails) a
  // real vault unlock.
  const attempt = async () => {
    const now = Date.now();
    if (now < lockedUntil) {
      const waitSec = Math.ceil((lockedUntil - now) / 1000);
      setError(`Too many attempts. Try again in ${waitSec}s.`);
      return;
    }
    if (pin && (await isDuressPin(pin))) {
      onUnlockDecoy();
      return;
    }
    try {
      await unlockWithPin(pin);
      setFailedAttempts(0);
      setLockedUntil(0);
    } catch {
      const newAttempts = failedAttempts + 1;
      setFailedAttempts(newAttempts);
      if (newAttempts >= 5) {
        const lockoutMs = Math.min(30000 * Math.pow(2, newAttempts - 5), 3600000);
        setLockedUntil(Date.now() + lockoutMs);
        setError(`Too many attempts. Locked for ${Math.ceil(lockoutMs / 60000)}min.`);
      } else {
        setError("Incorrect PIN.");
      }
      setPin("");
      return;
    }
    onUnlock();
  };

  // Both the new-PIN and its confirmation are collected here, BEFORE
  // unlockAndResetPinWithRecoveryCode() is ever called — see that
  // function's own comment for why setting the new PIN can't happen as
  // a separate step after a plain unlock. A wrong recovery string and a
  // mismatched PIN confirmation are both real, distinct user mistakes,
  // but shown with one shared message — no reason to tell an attacker
  // WHICH part was wrong.
  const attemptRecovery = async () => {
    setRecoveryError("");
    const trimmedPin = recoveryNewPin.trim();
    if (trimmedPin.length < 4) { setRecoveryError("New PIN should be at least 4 digits."); return; }
    if (trimmedPin !== recoveryNewPinConfirm.trim()) { setRecoveryError("New PINs don't match — check both and try again."); return; }
    setRecoveryBusy(true);
    try {
      await unlockAndResetPinWithRecoveryCode(recoveryString, trimmedPin);
      // REAL BUG found live verifying this: the vault's own PIN slot
      // (cryptoService.js) and PrivacySettingsRepository's own
      // `anonymisePin` field are two separate copies of "the current
      // PIN" — Settings' savePin() always writes both together (see
      // that function's own comment), but this recovery path only went
      // through cryptoService directly. Left unsynced, Settings' own
      // toggleAppLock()/changePin() calls (which pass the REPOSITORY's
      // stale `anonymisePin`, not the vault's real one) would silently
      // fail the moment someone tried to turn App Lock off or change
      // the PIN again after a real recovery reset. The vault is already
      // unlocked at this point (unlockAndResetPinWithRecoveryCode()
      // just succeeded), so this write reaches real, now-decryptable
      // storage correctly.
      await PrivacySettingsRepository.update({ anonymisePin: trimmedPin });
    } catch {
      setRecoveryError("That recovery string wasn't right.");
      setRecoveryBusy(false);
      return;
    }
    onUnlock();
  };

  // CHANGED — Phase 4: biometric success used to jump straight to
  // onUnlock() without ever actually recovering the Data Key — the
  // vault would have stayed locked, and the very next repository read
  // would have thrown "Vault is not unlocked." Real fix: the native
  // biometric prompt is still just a yes/no gate, but a successful
  // prompt now has to actually unwrap the DEK via its own device-
  // protected `biometric` slot (see cryptoService.js's own section on
  // it) before this screen calls onUnlock(). A missing/corrupted slot
  // fails closed — the PIN field right below is always still there.
  const tryBiometric = async () => {
    setBiometricAttempting(true);
    const ok = await authenticateWithBiometrics("Unlock SHOS");
    setBiometricAttempting(false);
    if (!ok) return;
    try {
      await unlockWithBiometric();
    } catch (err) {
      console.error("[AppLockScreen] Biometric-gated vault unlock failed — use the PIN instead:", err);
      return;
    }
    onUnlock();
  };

  // Checked fresh on every mount (device biometry can change while the
  // app is backgrounded — enrollment added/removed, etc.), not just
  // trusted from the stored preference. Auto-prompts once, the moment
  // the lock screen appears, same convenience as most apps with
  // biometric unlock — cancelling it is completely harmless, the PIN
  // field is right there.
  // FIXED 1 Sep 2026 — real ask: "Biometrics not correctly working.
  // Sometimes does." This screen mounts synchronously the instant
  // App.jsx's own appStateChange listener sees isActive:true — i.e.
  // right as Android's Activity.onResume() begins, not once the window
  // has actually regained focus. Firing the native BiometricPrompt
  // that early races the OS's own resume sequence: it only shows
  // reliably once the window is genuinely focused, so whether it
  // worked came down to how much incidental delay checkBiometryAvailable's
  // own promise chain happened to add — "sometimes" by pure timing
  // luck. A short, deliberate delay before the prompt (a documented
  // workaround for this exact class of bug in Capacitor biometric
  // plugins) gives the window time to settle first.
  // CHANGED — Phase 4: this used to await
  // PrivacySettingsRepository.getSettings().biometricUnlockEnabled —
  // reads encrypted data this screen can't decrypt yet (see this
  // component's own header comment). hasBiometricSlot() is
  // cryptoService's own sync, pre-unlock-safe check instead: the
  // `biometric` slot's mere existence IS the real fact now, no
  // separate mirrored boolean needed.
  useEffect(() => {
    let cancelled = false;
    let timer = null;
    if (hasBiometricSlot()) {
      timer = setTimeout(() => {
        checkBiometryAvailable().then((result) => {
          if (cancelled) return;
          setBiometricAvailable(result.available);
          if (result.available) tryBiometric();
        });
      }, 350);
    }
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (recoveryMode) {
    return (
      <div style={{ position: "fixed", inset: 0, paddingTop: "env(safe-area-inset-top)", background: "#1B1B1F", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "0 28px", zIndex: 999, fontFamily: FONT_FAMILY }}>
        <Eye size={32} color="#FFFFFF" style={{ marginBottom: 16, opacity: 0.6 }} />
        <div style={{ ...TYPE.subScreenTitle, color: "#FFFFFF", marginBottom: 6, textAlign: "center" }}>Unlock with your recovery string</div>
        <div style={{ fontSize: 12, color: "rgba(255,255,255,0.65)", marginBottom: 18, textAlign: "center", lineHeight: 1.5 }}>
          This also sets a new PIN, since it proves you don't have the old one anymore.
        </div>
        <input value={recoveryString} onChange={(e) => { setRecoveryString(e.target.value); setRecoveryError(""); }} type="password" autoFocus placeholder="Recovery string"
          style={{ width: 260, padding: "12px 16px", borderRadius: 8, border: "none", fontSize: 15, marginBottom: 10, boxSizing: "border-box" }} />
        <input value={recoveryNewPin} onChange={(e) => { setRecoveryNewPin(e.target.value); setRecoveryError(""); }} type="password" inputMode="numeric" placeholder="New PIN"
          style={{ width: 260, padding: "12px 16px", borderRadius: 8, border: "none", fontSize: 15, textAlign: "center", marginBottom: 10, boxSizing: "border-box" }} />
        <input value={recoveryNewPinConfirm} onChange={(e) => { setRecoveryNewPinConfirm(e.target.value); setRecoveryError(""); }} type="password" inputMode="numeric" placeholder="Confirm new PIN"
          onKeyDown={(e) => { if (e.key === "Enter") attemptRecovery(); }}
          style={{ width: 260, padding: "12px 16px", borderRadius: 8, border: "none", fontSize: 15, textAlign: "center", marginBottom: 12, boxSizing: "border-box" }} />
        {recoveryError && <div style={{ fontSize: 12, color: ACTION.red, marginBottom: 12, textAlign: "center" }}>{recoveryError}</div>}
        <button onClick={attemptRecovery} disabled={recoveryBusy} style={{ padding: "10px 24px", borderRadius: 999, border: "none", background: ACCENTS.healthcare, color: "#FFFFFF", fontWeight: 700, cursor: recoveryBusy ? "default" : "pointer", opacity: recoveryBusy ? 0.6 : 1, marginBottom: 14 }}>
          {recoveryBusy ? "Unlocking…" : "Unlock and set new PIN"}
        </button>
        <div onClick={() => { setRecoveryMode(false); setRecoveryString(""); setRecoveryNewPin(""); setRecoveryNewPinConfirm(""); setRecoveryError(""); }} role="button" tabIndex={0} aria-label="Back to PIN entry" onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setRecoveryMode(false); setRecoveryString(""); setRecoveryNewPin(""); setRecoveryNewPinConfirm(""); setRecoveryError(""); } }} style={{ fontSize: 12, color: "rgba(255,255,255,0.6)", cursor: "pointer", textDecoration: "underline" }}>
          Back to PIN entry
        </div>
      </div>
    );
  }

  return (
    <div style={{ position: "fixed", inset: 0, paddingTop: "env(safe-area-inset-top)", background: "#1B1B1F", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", zIndex: 999, fontFamily: FONT_FAMILY }}>
      <Eye size={32} color="#FFFFFF" style={{ marginBottom: 16, opacity: 0.6 }} />
      <div style={{ ...TYPE.subScreenTitle, color: "#FFFFFF", marginBottom: 16 }}>Enter PIN to unlock</div>
      {biometricAvailable && (
        <button onClick={tryBiometric} disabled={biometricAttempting}
          style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 20px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.4)", background: "transparent", color: "#FFFFFF", fontWeight: 600, fontSize: TYPE.control.fontSize, cursor: biometricAttempting ? "default" : "pointer", marginBottom: 16, opacity: biometricAttempting ? 0.6 : 1 }}>
          <Fingerprint size={16} /> {biometricAttempting ? "Checking…" : "Unlock with biometrics"}
        </button>
      )}
      <input value={pin} onChange={(e) => { setPin(e.target.value); setError(""); }} type="password" inputMode="numeric" autoFocus
        onKeyDown={(e) => { if (e.key === "Enter") attempt(); }}
        style={{ width: 200, padding: "12px 16px", borderRadius: 8, border: "none", fontSize: 16, textAlign: "center", marginBottom: 12, boxSizing: "border-box" }} />
      {error && <div style={{ fontSize: 12, color: ACTION.red, marginBottom: 12 }}>{error}</div>}
      {/* FIXED — real gap this round's darker healthcare green surfaced:
          this screen's background is always dark (#1B1B1F) regardless
          of the app's own light/dark preference, so it needs the
          dark-mode companion unconditionally, not the raw (now much
          darker) ACCENTS.healthcare — same value every Healthcare-tab
          screen uses in dark mode, see designTokens.js. That companion
          is deliberately chosen to stay dark enough for white text
          (not just bright enough to show against near-black) — same
          reasoning as every other Healthcare-tab button. */}
      <button onClick={attempt} style={{ padding: "10px 24px", borderRadius: 999, border: "none", background: ACCENTS.healthcare, color: "#FFFFFF", fontWeight: 700, cursor: "pointer", marginBottom: hasRecoveryString() ? 14 : 0 }}>
        Unlock
      </button>
      {/* ADDED 9 Sep 2026 — real ask: PIN-recovery. hasRecoveryString()
          is the same pre-unlock-safe vault-metadata read as
          hasBiometricSlot() above — only shown once a recovery string
          genuinely exists, never a dead-end link. */}
      {hasRecoveryString() && (
        <div onClick={() => setRecoveryMode(true)} role="button" tabIndex={0} aria-label="Forgot PIN" onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setRecoveryMode(true); } }} style={{ fontSize: 12, color: "rgba(255,255,255,0.6)", cursor: "pointer", textDecoration: "underline" }}>
          Forgot PIN?
        </div>
      )}
    </div>
  );
}

// ADDED 1 Sep 2026 — real ask: "dummy pin good idea." Entering the
// duress PIN on App Lock lands here instead of the real app —
// deliberately a self-contained fake, not a real screen fed real data:
// no repository is imported or called anywhere in this component, so
// there is zero risk of a real record ever leaking through a decoy
// session by accident. Mimics the real app's basic chrome (same tab
// bar, icons, labels, colours) closely enough to read as genuine at a
// glance.
// CHANGED 1 Sep 2026 — real ask: a hard-empty decoy is itself
// suspicious, since a genuinely fresh real install already ships with
// its own default demo data (see the seed data across
// contactRepository.js etc.) — an abuser who's seen the real app
// before, or simply expects a personal app to have SOME history in
// it, would read "PIN needed but nothing's here" as a tell that this
// isn't the real thing. Every tab below now shows plausible-looking
// static fake entries instead — hand-written strings baked directly
// into this component, NOT read from the real seed data or any
// repository (same zero-import invariant as before), so there is
// still no path for a real record to leak through here by accident.
// ADDED — manual relock (see HomeScreen's own onLockNow comment for
// the full reasoning): works the same way from inside a decoy session
// as it does in the real app — just returns to the PIN screen, never
// a path to real data.
const DECOY_CONTACTS = [
  { name: "Jamie", sub: "London · Last interaction 3 days ago" },
  { name: "Chris", sub: "Manchester · Last interaction 2 weeks ago" },
  { name: "Sam", sub: "London · Last interaction 1 month ago" },
];
const DECOY_ENCOUNTERS = [
  { title: "Drinks, then his place", sub: "6 days ago" },
  { title: "Coffee date", sub: "3 weeks ago" },
];
const DECOY_MEDS = [
  { name: "Vitamin D3", sub: "Daily · Last dose today" },
  { name: "Antihistamine (PRN)", sub: "As needed" },
];
const DECOY_HEALTH = [
  { title: "Routine screen", sub: "6 weeks ago · All clear" },
  { title: "Clinic visit — routine", sub: "6 weeks ago" },
];

function DecoyHome({ onLockNow, darkMode }) {
  const [tab, setTab] = useState("home");
  const N = darkMode ? DARK : NEUTRAL;

  const Row = ({ title, sub }) => (
    <div style={{ padding: "12px 14px", background: N.surface, border: `1px solid ${N.border}`, borderRadius: 12, marginBottom: 8 }}>
      <div style={{ fontSize: 14, fontWeight: 600, color: N.textPrimary }}>{title}</div>
      <div style={{ fontSize: 12, color: N.textDisabled, marginTop: 2 }}>{sub}</div>
    </div>
  );

  const tabContent = {
    home: (
      <>
        <div style={{ fontSize: TYPE.control.fontSize, fontWeight: 700, color: N.textDisabled, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>Recent activity</div>
        <Row title="Coffee date" sub="3 weeks ago" />
        <Row title="Vitamin D3 logged" sub="Today" />
      </>
    ),
    contacts: DECOY_CONTACTS.map((c) => <Row key={c.name} title={c.name} sub={c.sub} />),
    activity: DECOY_ENCOUNTERS.map((e) => <Row key={e.title} title={e.title} sub={e.sub} />),
    medication: DECOY_MEDS.map((m) => <Row key={m.name} title={m.name} sub={m.sub} />),
    healthcare: DECOY_HEALTH.map((h) => <Row key={h.title} title={h.title} sub={h.sub} />),
  };

  return (
    <div style={{ position: "fixed", inset: 0, paddingTop: "env(safe-area-inset-top)", background: N.bg, display: "flex", flexDirection: "column", fontFamily: FONT_FAMILY, zIndex: 999 }}>
      <div style={{ padding: "20px 20px 12px", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ ...TYPE.recordTitle, color: N.textPrimary }}>SHOS</div>
        {onLockNow && <Lock size={19} weight="bold" color={N.textPrimary} style={{ cursor: "pointer" }} onClick={onLockNow} title="Lock now" />}
      </div>
      <div tabIndex={0} style={{ flex: 1, overflowY: "auto", padding: "8px 16px 20px" }}>
        {tabContent[tab]}
      </div>
      {/* Same env(safe-area-inset-bottom) fix as the real app's own
          bottom nav (see App component's own comment on why) — a
          decoy screen that looks convincingly like the real app has
          to inherit this too, not just the one someone would actually
          look at.
          DELIBERATELY NOT honoring a real custom tabOrder — ADDED 9 Sep
          2026 alongside that preference: this decoy is fabricated data
          shown under duress, not a mirror of the owner's own real
          personalization, and always using the built-in default order
          here is one fewer thing to keep synced correctly under a
          real security feature — no real ask to match tab order here,
          same "don't guess past what was asked" restraint already
          applied elsewhere in this codebase. */}
      <div style={{ display: "flex", justifyContent: "space-around", alignItems: "center", padding: "10px 0 calc(10px + env(safe-area-inset-bottom))", borderTop: `1px solid ${N.border}`, background: N.surface, flexShrink: 0 }}>
        {TABS.map((t) => (
          <div key={t.key} onClick={() => setTab(t.key)} role="button" tabIndex={0} aria-label={t.label || t.key} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setTab(t.key); } }}
            style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, cursor: "pointer", color: tab === t.key ? t.accent : N.textDisabled }}>
            <t.icon size={22} weight={tab === t.key ? "fill" : "regular"} />
            <span style={{ fontSize: 10, fontWeight: 600 }}>{t.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ADDED 19 Aug 2026 — real ask: a setup prompt offering App Lock when
// it isn't already on, shown on launch and kept reappearing on future
// launches until "Don't ask again" is explicitly tapped — NOT the
// same as just closing it once (X/"Not now" only dismisses THIS
// instance, deliberately, so it can genuinely nudge again later
// rather than vanish for good the first time someone's in a hurry).
//
// CRITICAL, per the user's own explicit worry: this must NEVER block
// access to the rest of the app. Every dismissal path (X, "Not now",
// "Don't ask again") gets you straight into the real app immediately
// — there's no path through this component that traps you. Tapping
// "Set up App Lock" takes you to Settings to actually configure it,
// rather than trying to build a PIN-setup flow inline here too.
function AppLockPrompt({ onDismiss, onDismissForever, onOpenSettings }) {
  const [darkMode] = useDarkModePreference();
  // ADDED 21 Oct 2026 (t129) - the hardware back button and Escape now close
  // this prompt. It used to do neither: back switched the tab underneath it
  // and left the prompt on screen, and Escape did nothing at all.
  useEscapeToClose(onDismiss);
  useOverlayBackHandler(() => { onDismiss?.(); return true; });

  return (
    // ADDED — same region-landmark gap as SettingsScreen/GlobalSearch:
    // this renders as a direct sibling of App.jsx's own <main>, so its
    // content was never inside any landmark. A dialog role is more
    // accurate here than "region" — this is a transient, dismissible
    // prompt, not a distinct section of app content.
    <div role="dialog" aria-label="Want to lock the app with a PIN?" style={{ position: "fixed", inset: 0, paddingBottom: "env(safe-area-inset-bottom)", paddingTop: "env(safe-area-inset-top)", background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "flex-end", zIndex: 998 }} onClick={onDismiss}>
      <div style={{ background: darkMode ? DARK.surface : NEUTRAL.surface, width: "100%", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, fontFamily: FONT_FAMILY }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
          <Eye size={20} color={ACCENTS.home} />
          <span style={{ fontSize: 15, fontWeight: 700, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary }}>Want to lock the app with a PIN?</span>
        </div>
        <div style={{ fontSize: 12, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, marginBottom: 16, lineHeight: 1.5 }}>
          Optional, and off by default — this just means nobody can open the app on this device without your PIN. You can turn it on any time from Settings → Privacy instead, if you'd rather decide later.
        </div>
        {/* CHANGED 26 Aug 2026 — real ask: App Lock is a Home/global
            concern, not a Healthcare one — was wrongly using
            ACCENTS.healthcare (green), now correctly Home's teal. */}
        <button onClick={onOpenSettings} style={{ width: "100%", padding: 14, borderRadius: 999, border: "none", background: ACCENT_SOLID_FILL.home, color: "#FFFFFF", fontWeight: 700, cursor: "pointer", marginBottom: 8 }}>
          Set up App Lock
        </button>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={onDismiss} style={{ flex: 1, padding: 12, borderRadius: 999, border: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border), background: "transparent", color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, fontWeight: 600, cursor: "pointer" }}>
            Not now
          </button>
          <button onClick={onDismissForever} style={{ flex: 1, padding: 12, borderRadius: 999, border: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border), background: "transparent", color: darkMode ? DARK.textDisabled : NEUTRAL.textDisabled, fontWeight: 600, cursor: "pointer" }}>
            Don't ask again
          </button>
        </div>
      </div>
    </div>
  );
}

// ADDED 26 Aug 2026 — real ask: onboarding, deliberately built last —
// per the user's own ordering, a walkthrough is only worth building once
// there's something real to walk through, not before. Shown once,
// only when hasCompletedOnboarding is false (real single-user
// personal app — there's no concept of "a new user" beyond first
// launch on this device). Deliberately light — a handful of slides
// pointing at real features, not an interactive tutorial — matching
// this app's own "quick add" philosophy rather than forcing a long
// guided setup before letting the person actually use anything.
const ONBOARDING_SLIDES = [
  { title: "Welcome to SHOS", body: "Your own sexual health record — contacts, encounters, testing, medication, and clinic visits, all in one private place on this device. Health records stay here; network features are disclosed in Settings > Data & network." },
  // ADDED — real ask, from a competitive-research finding: onboarding
  // was purely informational slides with no path that actually
  // reconfigures anything, unlike comparable apps whose onboarding
  // asks a real question and immediately changes what surfaces
  // afterward. This is the smallest, safest version of that: one real
  // question wired to a preference that already exists and already
  // gates a real tab (menstrualTrackingEnabled, same toggle Settings'
  // own "Menstrual & contraception tracking" card uses) — not a new
  // preference invented just for onboarding, and not a cosmetic
  // question with no real effect behind it. Answering "Not for me"
  // is a true no-op (the toggle's own default is already off), so
  // skipping this slide entirely (the Skip button below) is exactly
  // equivalent to answering "Not for me" — this never becomes a
  // required gate.
  {
    type: "question",
    title: "Track menstrual & contraception health?",
    body: "Adds a Cycle/Contraception/Pregnancy tab under Healthcare. Off by default — you can turn this on or off any time from Settings either way, this is just a shortcut.",
    onAnswer: (yes) => (yes ? AppPreferencesRepository.update({ menstrualTrackingEnabled: true }) : Promise.resolve()),
  },
  { title: "Start with My Profile", body: "Settings → My Profile lets you record your own details, testing status, and preferences — it's also what gets shared if you ever export a profile to someone else." },
  // R10 — the promise of "real notifications" used to have no way to turn
  // them on from this slide. The app asks for permission when a reminder is
  // first set up, but saying so here avoids a user waiting for a prompt that
  // only appears later (and gives them an explicit Settings route).
  { title: "DoxyPEP & reminders", body: "If it's relevant to you, SHOS can track the 72-hour DoxyPEP window after a qualifying activity, and remind you about daily medication doses — both real notifications, not just in-app banners. You'll be asked to allow notifications when a reminder is first set up, or you can enable them any time in Settings → Notifications." },
  // FIXED 27 Sep 2026 — said "Settings → Design", but no screen by that name
  // has existed since the 16 Sep global-settings reorg: the row is
  // "Colour scheme". A new user's very first instructions sent them to a
  // Settings screen that isn't there, which is the exact failure onboarding
  // exists to prevent. Verified against the live row, not assumed.
  { title: "Make it yours", body: "Settings → Colour scheme lets you switch to dark mode and customise each module's colour. Long-press (or tap Select) on any list to archive, delete, or export several records at once." },
];


function OnboardingScreen({ onFinish }) {
  const [step, setStep] = useState(0);
  const isLast = step === ONBOARDING_SLIDES.length - 1;
  const slide = ONBOARDING_SLIDES[step];
  const isQuestion = slide.type === "question";
  // FIXED 9 Sep 2026 — real bug found live: answer()'s own write was
  // genuinely fire-and-forget (slide.onAnswer() didn't even return the
  // promise, so there was no handle to await even if this function had
  // tried), and advance()/isLast's own onFinish() call raced it the
  // same way. Harmless when this screen was first built (26 Aug,
  // before AppPreferencesRepository/storageAdapter went async this
  // same session) — every write finished before the next synchronous
  // line ran regardless. Once real crypto.subtle encryption landed
  // under storage.save(), that write genuinely takes a moment, and
  // onFinish (→ setShowOnboarding(false) → Home's own first real
  // mount) could fire before menstrualTrackingEnabled had actually
  // persisted — reproduced directly: answering "Yes, turn it on"
  // correctly wrote the preference (confirmed via a direct repository
  // read), but Home's Quick Add section never showed the promised Log
  // period/Log contraception shortcuts without a manual reload. Fixed
  // by awaiting the write before ever advancing.
  // CHANGED 9 Sep 2026 — real ask: auto-offer the interactive tour
  // right after onboarding finishes, but ONLY on a genuine completion
  // — someone who explicitly tapped Skip has already signalled "not
  // this right now," and immediately showing another walkthrough
  // overlay would go against that. `skipped` threads through to
  // App.jsx's own onFinish so it can tell the two paths apart.
  const advance = () => isLast ? onFinish(false) : setStep((s) => s + 1);
  const answer = async (yes) => { await slide.onAnswer(yes); advance(); };
  // ADDED — real audit finding (desktop full-width sweep): this
  // centered slide body had zero maxWidth, so its text wrapped
  // edge-to-edge on a wide desktop viewport, the first screen a
  // desktop user sees. Desktop-only cap, mobile untouched.
  const isDesktopWidth = useIsDesktopWidth();

  return (
    <div style={{ position: "fixed", inset: 0, paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)", background: ACCENTS.home, display: "flex", flexDirection: "column", zIndex: 999, fontFamily: FONT_FAMILY }}>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "0 32px", textAlign: "center", ...(isDesktopWidth ? { maxWidth: 560, margin: "0 auto" } : {}) }}>
        {/* CHANGED — real ask: use the actual app icon here too, not
            the hand-drawn PulseLogo SVG — same real image
            (public/pwa-512.png) the favicon/PWA/Android icons were all
            fixed to use, so this is genuinely the same brand mark
            everywhere, not a second approximation of it. Already has
            "SHOS" baked into the image itself, so no separate text
            label underneath — that would just repeat it (the same
            duplicate-text mistake already fixed in Contacts' own
            header). Only shown on the actual welcome slide (step 0),
            not on every slide, where a repeated logo would just be
            noise. */}
        {step === 0 && (
          <img src={`${import.meta.env.BASE_URL}pwa-512.png`} alt="SHOS"
            style={{ width: 150, height: 150, borderRadius: 32, boxShadow: "0 8px 24px rgba(0,0,0,.25)" }} />
        )}
        <h1 style={{ ...(step === 0 ? TYPE.subScreenTitle : TYPE.screenTitle), margin: 0, color: "#FFFFFF", marginTop: step === 0 ? 18 : 0, marginBottom: 14 }}>
          {step === 0 ? "Welcome" : slide.title}
        </h1>
        <div style={{ fontSize: 14, color: "rgba(255,255,255,0.85)", lineHeight: 1.6 }}>{slide.body}</div>
      </div>
      {/* R10 — give the dots their own space so they can't be squeezed into
          the slide text on a short viewport; role=group + label so a screen
          reader announces what they represent instead of four empty divs. */}
      <div role="group" aria-label="Onboarding progress" style={{ display: "flex", flexShrink: 0, justifyContent: "center", gap: 8, marginTop: 12, paddingBottom: 20 }}>
        {ONBOARDING_SLIDES.map((_, i) => (
          <div key={i} aria-current={i === step ? "step" : undefined} style={{ width: 6, height: 6, borderRadius: 999, background: i === step ? "#FFFFFF" : "rgba(255,255,255,0.35)" }} />
        ))}
      </div>
      {isQuestion ? (
        <div style={{ display: "flex", gap: 10, padding: "0 24px 32px" }}>
          <button onClick={() => answer(false)} style={{ flex: 1, padding: "14px 0", borderRadius: 999, border: "1px solid rgba(255,255,255,0.5)", background: "transparent", color: "#FFFFFF", fontWeight: 600, fontSize: 14, cursor: "pointer" }}>
            Not for me
          </button>
          <button onClick={() => answer(true)}
            style={{ flex: 1, padding: "14px 0", borderRadius: 999, border: "none", background: "#FFFFFF", color: ACCENTS.home, fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
            Yes, turn it on
          </button>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 10, padding: "0 24px 32px" }}>
          {!isLast && (
            <button onClick={() => onFinish(true)} style={{ flex: 1, padding: "14px 0", borderRadius: 999, border: "1px solid rgba(255,255,255,0.5)", background: "transparent", color: "#FFFFFF", fontWeight: 600, fontSize: 14, cursor: "pointer" }}>
              Skip
            </button>
          )}
          <button onClick={advance}
            style={{ flex: 1, padding: "14px 0", borderRadius: 999, border: "none", background: "#FFFFFF", color: ACCENTS.home, fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
            {isLast ? "Get started" : "Next"}
          </button>
        </div>
      )}
    </div>
  );
}

// Measures the reminder stack's rendered height via ResizeObserver on a
// callback ref (a plain useRef + useEffect is unreliable for a conditionally
// rendered node in this React version). One observer on the single wrapper
// that holds all cards — not one per card — so a card unmounting cannot leave
// a stale height behind and push the module banner down over its own search row.
function useMeasuredBannerHeight() {
  const [height, setHeight] = useState(0);
  const observerRef = useRef(null);
  const ref = useCallback((node) => {
    if (observerRef.current) {
      observerRef.current.disconnect();
      observerRef.current = null;
    }
    if (node) {
      // Measure the whole stack box, not each card's content box. Six
      // independently observed card heights can leave a stale value behind
      // when a conditionally-rendered banner goes away; one observer on the
      // wrapper that actually holds the cards cannot disagree with the layout.
      const observer = new ResizeObserver((entries) => {
        const box = entries[0].borderBoxSize?.[0];
        setHeight(box ? box.blockSize : entries[0].target.getBoundingClientRect().height);
      });
      observer.observe(node);
      observerRef.current = observer;
    } else {
      setHeight(0);
    }
  }, []);
  return [height, ref];
}

// ADDED 28 Sep 2026 (Phase 3) — the "don't remind me about this" sheet, as a
// real component rather than inline JSX, purely so it can participate in the
// two things every other dialog in this app does and this one did not.
//
// FIXED 1: no Escape handling. useEscapeToClose is wired into 46 other
// components precisely because this app's overlays were once all keyboard
// traps — focus went in and could not come out, on any desktop or web build.
// Adding a 47th dialog without it re-created the exact defect the previous
// session removed, and on the day I was fixing that class of bug. That is the
// real lesson: new code has to be checked for CONSISTENCY with existing
// conventions, not merely for whether it is correct in isolation.
//
// FIXED 2: no focus-on-open. The 21 Sep accessibility batch gave every
// full-screen sheet ref + tabIndex + focus-on-mount, so a keyboard user starts
// inside the dialog. Without it, focus stayed wherever it was — behind the
// overlay — and the first Tab walked the page behind a modal.
function AcknowledgeSheet({ darkMode, pending, scopeDefault, onConfirm, onClose }) {
  const dialogRef = useRef(null);
  // useCallback so the hook's effect does not re-register on every render.
  // Without it, closeStack is pushed and spliced on every single render.
  const handleClose = useCallback(() => { onClose?.(); }, [onClose]);
  useEscapeToClose(handleClose);
  // ADDED 21 Oct 2026 (t129) - the hardware back button closes it too. It
  // already closed on Escape; the back button used to switch the tab
  // UNDERNEATH it and leave the sheet on screen.
  useOverlayBackHandler(() => { handleClose(); return true; });
  useEffect(() => { dialogRef.current?.focus(); }, []);

  return (
    <div role="dialog" aria-label="Stop reminding me about this" onClick={handleClose}
      style={{ position: "fixed", inset: 0, paddingBottom: "env(safe-area-inset-bottom)", paddingTop: "env(safe-area-inset-top)", background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "flex-end", zIndex: 998 }}>
      <div ref={dialogRef} tabIndex={0} aria-describedby="acknowledge-scope-help"
        // ADDED 29 Sep 2026 — the sheet was a fixed overlay with
        // alignItems: flex-end, no maxHeight and no overflow, so on a short
        // viewport — a 375px-tall landscape phone, or any device with a large
        // system font scale — the content is taller than the screen, the top of
        // it is clipped by the viewport edge, and there is no way to scroll to
        // the title. The user saw a sheet with its heading and first option cut
        // off. The sheet is its own scroll container, bounded to the viewport.
        //
        // The bottom safe-area inset is the other half: this is a bottom sheet
        // with a full-width action button, and on a gesture-nav device that
        // button sat under the system bar. Same treatment the 24 Sep pass gave
        // every other fixed overlay in the app.
        style={{ background: darkMode ? DARK.surface : NEUTRAL.surface, width: "100%", maxHeight: "100%", overflowY: "auto", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: "calc(20px + env(safe-area-inset-bottom))", fontFamily: FONT_FAMILY }}
        onClick={(e) => e.stopPropagation()}>
        <div style={{ fontSize: 15, fontWeight: 700, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary, marginBottom: 8 }}>
          Stop reminding me about this
        </div>
        <div id="acknowledge-scope-help" style={{ fontSize: 12, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, marginBottom: 6, lineHeight: 1.5 }}>
          <strong>{pending.title}</strong> is still outstanding — this doesn't mark it as done. You'll stop
          being reminded while it stays the same, and it'll speak up again if it changes.
        </div>
        <div style={{ fontSize: 12, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, marginBottom: 16, lineHeight: 1.5 }}>
          Where should it stop reminding you?
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
          {[
            { scope: ACK_SCOPE.IN_APP, label: "In the app only", note: "No more banners. Phone notifications still fire." },
            { scope: ACK_SCOPE.BOTH, label: "In the app and on my device", note: "Also stops this reminder's scheduled phone notification while it stays the same." },
          ].map((option) => (
            <button key={option.scope} onClick={() => onConfirm(option.scope)} style={{ width: "100%", textAlign: "left", padding: 12, borderRadius: 12, border: `1px solid ${scopeDefault === option.scope ? (darkMode ? DARK.textPrimary : NEUTRAL.textPrimary) : (darkMode ? DARK.border : NEUTRAL.border)}`, background: scopeDefault === option.scope ? (darkMode ? DARK.surfaceVariant : NEUTRAL.surfaceVariant) : "transparent", color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary, cursor: "pointer" }}>
              <div style={{ fontSize: TYPE.control.fontSize, fontWeight: 700 }}>{option.label}{scopeDefault === option.scope ? " (your default)" : ""}</div>
              <div style={{ fontSize: 11, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, marginTop: 2 }}>{option.note}</div>
            </button>
          ))}
        </div>
        <button onClick={handleClose} style={{ width: "100%", padding: 12, borderRadius: 999, border: `1px solid ${darkMode ? DARK.border : NEUTRAL.border}`, background: "transparent", color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, fontWeight: 600, cursor: "pointer" }}>
          Keep reminding me
        </button>
        <div style={{ fontSize: 11, color: darkMode ? DARK.textDisabled : NEUTRAL.textDisabled, marginTop: 10, lineHeight: 1.5, textAlign: "center" }}>
          Your default is set in Settings → Notifications.
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [darkMode] = useDarkModePreference();
  const reducedMotion = useReducedMotion();

  // ADDED — real bug found in real device testing: the actual HTML
  // <body> behind the app never had its own background set (no CSS
  // file sets one), so it defaulted to plain white. Any gap in a dark
  // screen's own coverage — a safe-area inset, overscroll bounce, a
  // rounding gap at an edge — showed that white straight through,
  // reading as "a white outline/panel behind dark screens". Synced
  // here so the actual document background always matches the live
  // theme, not just whatever each screen's own container happens to
  // cover.
  useEffect(() => {
    document.body.style.background = darkMode ? DARK.bg : NEUTRAL.bg;
  }, [darkMode]);

  // ADDED 19 Aug 2026 — App Lock: checked once on load, held in state
  // for the session — matches how a lock screen actually behaves (you
  // don't want it demanding the PIN again every single re-render, only
  // on genuinely opening/reloading the app). Real ask, always optional
  // per the user's instruction — `locked` starts false immediately if
  // appLockEnabled is off, so nothing changes for anyone not using it.
  // CHANGED — real ask: "lock again after close/screen timeout by
  // default, but allow toggle to increase timer" — the initial check
  // now goes through shouldRelock() (which folds in the optional
  // grace window) instead of the raw appLockEnabled flag, so someone
  // who set a grace period and reopened within it isn't made to
  // re-verify on this very first mount either.
  // CHANGED — Phase 2 encryption groundwork (Sep 2026): PrivacySettingsRepository
  // went async, so `shouldRelock()` can no longer resolve synchronously
  // at the moment this lazy initializer runs. `locked` now starts at a
  // neutral `false` and is corrected by the `bootReady` gate's own
  // effect below, BEFORE anything renders based on it — see that
  // effect's comment for why a naive fail-open/fail-closed default
  // here isn't good enough on its own.
  const [locked, setLocked] = useState(false);
  // FIXED 28 Sep 2026 — drafts are wiped the moment the app locks, from ONE
  // place rather than from each of the four `setLocked(true)` call sites
  // (manual Lock now, the shouldRelock timeout, the double-press-home
  // shortcut, and leaving the decoy screen). Keyed on `locked` rather than
  // called inside a handler so a future lock path inherits it for free.
  //
  // The concrete disclosure this closes: a duress-PIN unlock renders the
  // decoy session in the SAME WebView, so a half-typed Contact form or an
  // Encounter's notes from the previous, legitimately-unlocked session were
  // still sitting in sessionStorage and would repopulate on the next unlock.
  useEffect(() => {
    if (locked) clearAllDrafts();
  }, [locked]);
  // ADDED 9 Sep 2026 — real ask (18 Aug 2026 — "tab reorder" part
  // of the original Settings/Management ask). Read once at boot
  // (finishBootAfterUnlock below), applied via getOrderedTabs() at
  // render time — same "loaded once into session state, changed via
  // Settings + a reload" pattern as ModuleColorRepository's own colour
  // overrides.
  const [tabOrder, setTabOrder] = useState(null);
  // ADDED 1 Sep 2026 — real ask: duress PIN. Session-only (not
  // persisted anywhere) — a decoy session never survives a real app
  // restart, by design; see DecoyHome's own comment on why there's
  // deliberately no way back to the real app from inside it.
  const [decoyActive, setDecoyActive] = useState(false);
  // ADDED 1 Sep 2026 — real ask: "long press home on in app nav bar"
  // for manual relock, the second of the two spots offered alongside
  // the dashboard icon already built. Same gate as that icon — only
  // live when App Lock is actually on, so it can never trap someone
  // with no PIN to unlock with.
  // CHANGED — Phase 4 (Sep 2026): real, pre-existing race found live
  // while verifying the bootReady gate — this, showOnboarding, and
  // showAppLockPrompt were all still independent useLoadedState hooks,
  // each firing its own PrivacySettingsRepository/AppPreferencesRepository
  // read the moment App() mounts, completely unguarded by bootReady.
  // That was harmless back when storageAdapter was synchronous (Phase 2)
  // and is STILL invisible on a genuinely fresh install (nothing to
  // decrypt yet — storage.load()'s own early "key doesn't exist" return
  // never touches crypto at all) — but for any EXISTING, already-
  // migrated install, this raced cryptoService's own vault unlock on
  // every single cold boot: sometimes winning, sometimes losing,
  // depending on real IndexedDB/crypto.subtle latency neither hook
  // could see. A lost race meant a permanently-stuck fallback value —
  // none of these ever retry — for the rest of that session. Fixed the
  // same way `locked`/`active` already were: plain neutral `useState`,
  // resolved for real inside finishBootAfterUnlock() below, alongside
  // everything else that can't run before a real unlock.
  const [appLockEnabled, setAppLockEnabled] = useState(false);
  // ADDED 26 Aug 2026 — real ask: onboarding, real single-user
  // personal app — resolved inside finishBootAfterUnlock() now, see
  // appLockEnabled's own comment just above for why.
  const [showOnboarding, setShowOnboarding] = useState(false);
  // ADDED 19 Aug 2026 — real ask: the setup prompt itself — shows
  // whenever App Lock isn't on AND the prompt hasn't been permanently
  // dismissed. Resolved inside finishBootAfterUnlock() now, see
  // appLockEnabled's own comment just above for why.
  const [showAppLockPrompt, setShowAppLockPrompt] = useState(false);
  // ADDED — real ask: "opening back to last page" — reopening within a
  // short grace window resumes on whatever tab was open when you left,
  // same shouldRelock()-style grace-window pattern App Lock's own
  // grace period already uses (see RESUME_GRACE_MINUTES below), rather
  // than a new mechanism. Past the window (or on a genuinely fresh
  // install/first launch, where lastActiveTab is still null), falls
  // back to Home — the 19 Aug default this replaces, not removes.
  // CHANGED — Phase 2 encryption groundwork, real loading-gate batch
  // (Sep 2026): `active` now starts at a plain "home" placeholder and
  // is corrected by the `bootReady` effect below, same as `locked`.
  // The EARLIER attempt at converting this (this session, before the
  // bootReady gate existed) tried a bare useLoadedState-style swap and
  // caught real stored-data corruption live: under StrictMode's mount
  // double-invoke, the write-back effect a few lines below fired with
  // the pre-load "home" fallback BEFORE the loader's own setActive()
  // had taken effect, clobbering a real distinctive stored value
  // ("medication") back to "home" before it was ever read. That's why
  // `active` was reverted to plain synchronous state at the time. The
  // real fix isn't a per-value workaround, it's the same one `locked`
  // needed: nothing that WRITES `active` back to storage should run
  // until the bootstrap load has actually resolved — see `bootReady`
  // and the guarded write-back effect below for how this is now
  // prevented structurally instead of by timing luck.
  const [active, setActive] = useState("home");
  // ADDED — Phase 2 encryption groundwork, real loading-gate batch
  // (Sep 2026): PrivacySettingsRepository/AppPreferencesRepository
  // both went async, which broke `locked`'s and `active`'s own lazy
  // useState initializers above (a Promise can't resolve synchronously
  // at the moment those run) — and both are load-bearing enough
  // (App Lock's own security gate; a real risk of clobbering stored
  // data, per `active`'s own history above) that neither could be
  // fixed with the ordinary "wrap in useLoadedState" swap used for
  // ~100 other sites earlier this session. This is the real fix: a
  // single boot-time gate. Nothing that depends on `locked` or
  // `active` — including the render logic below and the write-back
  // effect that persists `active` — is allowed to act until this
  // resolves to `true`. Until then, `AppBootScreen` (see its own
  // render branch further down) is the ONLY thing shown: not the real
  // app (would flash real content at an App-Lock user before locking
  // them out), and not the lock screen either (would flash a lock
  // screen at the ~majority of users who don't have App Lock on at
  // all). A blank/neutral screen is the only choice that's correct for
  // both cases at once.
  const [bootReady, setBootReady] = useState(false);
  // ADDED 30 Oct 2026 — set when the vault genuinely cannot be opened.
  // Rendered as a real, honest error instead of falling through to sample
  // data; see AppBootScreen's own comment.
  const [bootFailure, setBootFailure] = useState(null);
  // ADDED — Phase 4 (Sep 2026): guards the one-time parts of boot
  // finishing (tab-resume, colour overrides, migration) so they run
  // exactly once — on a genuine cold boot — and never again on a
  // later resume-from-background relock, which reuses this same
  // function via AppLockScreen's onUnlock prop below (see that prop's
  // own comment for why the two cases have to share one code path but
  // NOT share this part of it).
  const bootFinishedRef = useRef(false);
  // ADDED — Phase 4: the real "finish booting" work, now split out of
  // the mount effect below so AppLockScreen's own onUnlock callback can
  // call it too — a cold boot that needs a PIN can't run any of this
  // (colour overrides, tab-resume, the migration check) until AFTER a
  // real unlock succeeds, since all of it reads data the vault
  // protects. Runs the eager, verified one-time migration first (the
  // owner's own explicit choice — see cryptoService.js's own header) —
  // deliberately swallows a migration failure rather than blocking the
  // user out of their own app over it: runMigrationIfNeeded() already
  // restores original plaintext bytes for whatever key failed
  // verification before throwing, leaving a safe, working state that
  // retries cleanly on the next real launch.
  const finishBootAfterUnlock = async () => {
    if (isMigrationNeeded()) {
      try {
        await runMigrationIfNeeded();
      } catch (err) {
        console.error("[App] Phase 4 migration failed — will retry on next launch:", err);
      }
    }
    if (!bootFinishedRef.current) {
      bootFinishedRef.current = true;
      // ADDED — Phase 3 (Sep 2026): real colour-override resolution,
      // replacing designTokens.js's old getOverridesSync() bypass —
      // see ACCENTS' own comment there for the full reasoning.
      // ADDED — Phase 4: settings is fetched here too now, for
      // appLockEnabled/showOnboarding/showAppLockPrompt — see those
      // three states' own comment above for why they moved here.
      const [settings, prefs, colorOverrides] = await Promise.all([
        PrivacySettingsRepository.getSettings(),
        AppPreferencesRepository.getPreferences(),
        ModuleColorRepository.getOverrides(),
      ]);
      applyRealAccentOverrides(colorOverrides);
      await syncDarkModePreferenceFromStorage();
      // ADDED — real ask: an "allow screenshots" toggle. FLAG_SECURE is
      // always set again at every real app launch (MainActivity's own
      // onCreate, before this code ever runs), regardless of what was
      // saved last session — this is what re-applies a real, previously
      // saved "allowed" choice on top of that default, so the setting
      // doesn't silently reset itself on every cold start. A no-op on
      // web/most sessions (see screenSecurityService.js's own header) —
      // deliberately fire-and-forget, same as the other real device-
      // side effects in this boot step; nothing else here depends on
      // its completion timing. We AWAIT the call so any native failure
      // is logged, but we do NOT block boot on it.
      if (settings.allowScreenshots) {
        setScreenshotsAllowed(true).catch(err =>
          console.warn("[App] setScreenshotsAllowed on boot failed:", err)
        );
      }
      // FIXED 14 Nov 2026 — BACKLOG 112 (device audit: "App Lock toggle ON
      // but no PIN prompt on relaunch"). A stored appLockEnabled=true is
      // only honest if the vault actually has a PIN slot behind it: without
      // one, bootUnlock() already took its no-slot branch and opened the
      // app with no prompt, while Settings showed App Lock ON. The slot can
      // be missing on state that predates the restore-path demote (an old
      // build flipped the flag without creating the slot; a backup restored
      // before that fix). Reconciled here at boot — demoted in this
      // session's state AND persisted, so the Privacy screen shows App Lock
      // off until a PIN is set and the toggle re-enabled deliberately. A
      // vault that does have its slot is untouched.
      let effectiveAppLockEnabled = settings.appLockEnabled;
      if (effectiveAppLockEnabled && !hasPinSlot()) {
        console.warn("[App] appLockEnabled was ON with no vault PIN slot — demoting to OFF (protection without enforcement). Set a PIN and re-enable in Settings → Privacy.");
        effectiveAppLockEnabled = false;
        await PrivacySettingsRepository.update({ appLockEnabled: false, biometricUnlockEnabled: false });
      }
      setAppLockEnabled(effectiveAppLockEnabled);
      setTabOrder(prefs.tabOrder);
      setShowOnboarding(!prefs.hasCompletedOnboarding);
      setShowAppLockPrompt(!effectiveAppLockEnabled && !settings.appLockPromptDismissed);
      // ADDED — Phase 4: one-time, idempotent registry/option-list
      // migrations that used to run as module-load-time side effects —
      // see each one's own file for why that broke once storage.save()
      // needed an unlocked vault. Each caught independently so one
      // failing (or a corrupted flag) can't block the others or boot
      // itself — same "don't lock the user out of their own app over
      // this" reasoning as the eager-migration catch above.
      // 18 Nov 2026 — runProtectionPepMigration removed with PEP itself (no
      // real PEP entries existed, so nothing to migrate).
      for (const migration of [runKinkExpansionMigration, runSampleTypeMigration, runSeedIdMigration, runVaginalHealthMigration, runPregnancyTestOwnershipMigration]) {
        try {
          await migration();
        } catch (err) {
          console.error(`[App] One-time migration failed (${migration.name}):`, err);
        }
      }
      // CHANGED — critical fix: validate lastActiveTab is still a real
      // TABS key before trusting it — a stale/corrupt stored value here
      // was the likely trigger for a real device crash (see the
      // activeTab/.find() fix below for the full explanation).
      if (prefs.lastActiveTab && prefs.lastActiveAt && TABS.some((t) => t.key === prefs.lastActiveTab)) {
        const elapsedMs = Date.now() - new Date(prefs.lastActiveAt).getTime();
        if (elapsedMs <= RESUME_GRACE_MINUTES * 60000) setActive(prefs.lastActiveTab);
      }
    }
    setBootReady(true);
    // ADDED — Phase 4: checkDueMeds() now bails out early if the vault
    // isn't unlocked (see its own comment) — called again here, for
    // real, the moment it actually can succeed, so a genuinely due
    // medication shows up right after unlocking rather than waiting up
    // to 60s for the next scheduled poll. checkDueMeds is declared
    // later in this same component but already exists by the time this
    // function is ever actually called (never during the initial
    // render itself).
    checkDueMeds();
    // ADDED — T2 fix: re-trigger widget sync now that the vault is unlocked,
    // so widgets refresh after PIN unlock (not just on Home mount, which
    // fires before the vault is open and produces stale data).
    syncAllWidgets();
  };
  // CHANGED — Phase 4 (Sep 2026): this used to call
  // PrivacySettingsRepository.shouldRelock() directly — impossible now
  // at cold boot, since that reads encrypted data the vault hasn't
  // unlocked yet (see cryptoService.js's own header on the circular
  // dependency this created and how it's resolved). cryptoService's
  // own bootUnlock() is the real gate now: "device"/"temp-grace" mean
  // the vault is already unlocked (no PIN needed — App Lock is off, or
  // a valid grace window covered this exact restart), so boot finishes
  // immediately, same as before. "pin-needed" means AppLockScreen has
  // to render FIRST, with the vault still locked — bootReady is set
  // true right away so it actually renders (see the render gate below,
  // which checks bootReady before locked), but finishBootAfterUnlock()
  // itself is deferred until that screen's own onUnlock fires for
  // real.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const unlockResult = await bootUnlock();
        if (cancelled) return;
        if (unlockResult === "pin-needed") {
          setLocked(true);
          setBootReady(true);
          return;
        }
        await finishBootAfterUnlock();
      } catch (err) {
        // ADDED 30 Oct 2026 — never boot on sample data because the key
        // could not be read. See setVaultError()'s own comment.
        console.error("[App] Vault unlock failed - refusing to boot on sample data:", err);
        setVaultError(err);
        if (!cancelled) setBootFailure(err);
      }
    })();
    return () => { cancelled = true; };
    // Deliberately [] — this is the one-shot boot sequence, meant to run
    // exactly once. finishBootAfterUnlock is a fresh closure every
    // render by design (not memoized); including it would refire this
    // whole boot sequence on every render instead of once at mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [status, setStatus] = useState(null);
  // ADDED 19 Aug 2026 — Dashboard quick-add: set alongside switching
  // `active`, consumed (reset to false) by whichever module actually
  // mounts and uses it — see each module's own openAddOnMount effect.
  const [quickAdd, setQuickAdd] = useState(false);
  // ADDED 19 Aug 2026 — distinguishes which Healthcare sub-tab a
  // quick-add should land on (Testing vs. Clinic Visits) — undefined/
  // "testing" for every other tab's quick-add, which ignores this prop
  // entirely.
  const [quickAddTarget, setQuickAddTarget] = useState(null);
  // ADDED — real ask: Clinic Card's quick-add shortcuts ("TOC 2 week",
  // "Book appointment", "Treatment given") — same handleQuickAdd
  // mechanism Home's own buttons already use, extended to also carry
  // real starting values for the new record (a 2-weeks-out date, a
  // real reason, etc.) rather than always landing on a totally blank
  // add sheet.
  const [pendingPrefillData, setPendingPrefillData] = useState(null);
  // ADDED 19 Aug 2026 — real fix for "tapping a nav icon should return
  // to that module's default screen": switching `active` to a value
  // it's ALREADY at doesn't remount anything on its own (React sees no
  // state change), so re-tapping the tab you're already on used to do
  // nothing — you'd stay wherever you'd navigated to inside it.
  // Incrementing this on every single nav tap (even to the same tab)
  // and folding it into the module's `key` below forces a genuine
  // fresh mount every time, which is what actually resets each
  // module's own internal screen state back to its default.
  const [navResetCount, setNavResetCount] = useState(0);
  // ADDED 15 Sep 2026 — real report: pressing back after tapping a
  // record link FROM Clinic Card (e.g. a medication) landed on that
  // module's own default screen (the Medication Dashboard), not back
  // on Clinic Card. Root cause: navigateToRecord() switches `active` to
  // a different tab, and App.jsx's own tab render is a real ternary —
  // switching away fully unmounts whichever tab Clinic Card was open
  // inside (Home or Healthcare), taking Clinic Card down with it, with
  // nothing recording that it should come back. `clinicCardReturnTab`
  // records which tab to return to; markClinicCardReturn() is called
  // (via a wrapped onNavigateToRecord — see Home/Healthcare's own
  // <ClinicCardScreen> render) at the moment of tapping a record link,
  // capturing `active` BEFORE navigateToRecord changes it. Consumed
  // (cleared) by whichever tab actually reopens Clinic Card once it
  // remounts — see openClinicCardOnMount below — same "consumed once"
  // shape as pendingOpenRecordId/onConsumedRecordOpen.
  const [clinicCardReturnTab, setClinicCardReturnTab] = useState(null);
  const markClinicCardReturn = () => setClinicCardReturnTab(active);
  // settingsScreen: null = not showing, "settings" = Settings screen,
  // "myprofile" = My Profile screen. Settings and My Profile are now
  // separate screens (not overlays) so they get their own scroll,
  // back button, and recents/overview masking — fixing overlay close
  // not resetting background scroll (BACKLOG 54) and sticky save bar
  // overlapping tab controls (BACKLOG 53).
  const [settingsScreen, setSettingsScreen] = useState(null);
  // ADDED 26 Aug 2026 — real ask: compact calendar entry point on
  // Home, landing directly on Settings' Calendar screen rather than
  // just the main Settings menu.
  const [settingsInitialScreen, setSettingsInitialScreen] = useState(null);
  const openSettingsToCalendar = () => { setSettingsInitialScreen("calendar"); setSettingsScreen("settings"); };
  const openSettingsToPrivacy = () => { setSettingsInitialScreen("privacy"); setSettingsScreen("settings"); };
  // ADDED 2 Oct 2026 - the U=U note's "U=U" link opens the Glossary entry that
  // carries the sourced citations. Same shape as openSettingsToPrivacy above, so
  // the note can reach the evidence from any module without owning navigation.
  const openSettingsToGlossary = () => { setSettingsInitialScreen("glossary"); setSettingsScreen("settings"); };
  const [showSearch, setShowSearch] = useState(false);
  // ADDED 28 Sep 2026 (Phase 2b) — real ask: coming back from a search
  // result. `navigateToRecord` closes the search overlay and opens the
  // record, which meant the query was simply gone: to get back to the results
  // you had to reopen Search and retype it. There was NO mechanism for this
  // before — not a partial one, none.
  //
  // This holds the { query, sortMode } that produced the record now on
  // screen, and is set from exactly one place: navigateToRecord, when the
  // navigation is passed a search origin. Any other navigation records null
  // and clears it (see navigateTo's own comment), so the affordance can
  // never outlive the screen it refers to.
  //
  // Deliberately session state, never persisted. It is a UI affordance for a
  // navigation the user just made; restoring it after a relaunch would put a
  // "back to search results" button on a screen the user has no memory of
  // arriving at.
  const [searchReturn, setSearchReturn] = useState(null);
  // ADDED 9 Sep 2026 — the interactive tour, replayable from Settings >
  // Guide (settingsInitialScreen === "guide" doesn't exist as its own
  // screen key — GuideScreen is reached via Settings' own Content &
  // Lists section, see that screen's own "Take the interactive tour"
  // button, which just sets this true directly).
  const [showTour, setShowTour] = useState(false);
  // ADDED 9 Sep 2026 — real collision found live: the post-onboarding
  // App Lock setup prompt (showAppLockPrompt, zIndex 998, set by the
  // same boot-finishing step that runs before onboarding ever renders)
  // can legitimately be pending at the exact moment onboarding's own
  // onFinish wants to auto-offer the tour, since both are independent
  // "first thing after onboarding" overlays. Rather than stack them
  // (the App Lock prompt's higher z-index would silently eat every
  // click meant for the tour underneath it), defer the tour offer
  // until the App Lock prompt is actually dismissed — one overlay at a
  // time, same as this app's own established pattern of gating locked/
  // onboarding/AppLockScreen mutually exclusively.
  const [pendingTourOffer, setPendingTourOffer] = useState(false);
  // ADDED 16 Nov 2026 — the current tour step is published by TourOverlay so
  // Home can render a clearly-labelled DEMO session card for the live-session
  // spotlight. A real session card only exists while a session is active,
  // which on a fresh install is never — the old step spotlighted empty space.
  const [tourStep, setTourStep] = useState(null);
  const finishTour = async (reason) => {
    setShowTour(false);
    setTourStep(null);
    // FIXED 17 Nov 2026 — X / Escape / back means "get me out of this
    // overlay", NOT "take me back to Home". The settings steps explain a
    // real sub-screen; closing the guide there must leave that screen open.
    // Only a genuine "Done" (the closing step) resets navigation.
    if (reason !== "skipped") {
      setSettingsScreen(null);
      setSettingsInitialScreen(null);
      selectTab("home");
    }
    await AppPreferencesRepository.update({ hasCompletedTour: true });
  };
  // ADDED 26 Aug 2026 — dedicated visible toast for the back-button
  // exit warning below. The existing `status` state only renders
  // inside SettingsScreen, so it would've been invisible here.
  const [backExitToast, setBackExitToast] = useState(false);
  const reduceMotion = reducedMotion;

  // ADDED 3 Sep 2026 — real ask: "clear notification awareness" across
  // all three real app states — foreground, backgrounded (app open but
  // not on screen), and screen locked. Deliberately driven by the
  // app's own real data (is a daily medication actually due right now)
  // rather than by whether an OS notification happened to deliver —
  // the OS layer can silently fail for reasons entirely outside this
  // app's control (permission never granted, exact-alarm setting off,
  // an OEM's own battery-saver killing background alarms), and this
  // banner stays correct regardless, since it's just reading the same
  // real due/not-due state syncMedicationReminders() already computes.
  // Rendered above every screen (see the render below), not just Home,
  // so it's visible no matter which tab was open when a dose became
  // due.
  const [dueMeds, setDueMeds] = useState([]);
  const [hasSampleData, setHasSampleData] = useState(true);
  useEffect(() => { countSampleData().then((s) => setHasSampleData(s.total > 0)).catch(() => {}); }, []);
  // ADDED — real ask: "Build the Testing/Refill/Clinic-visit reminder
  // parity" — same in-app due-state awareness the medication banner
  // above already has, one state slot + measured banner height per
  // type (see useMeasuredBannerHeight above). refillDue is an array
  // (can be several medications at once, same as dueMeds); testingDue/
  // clinicVisitDue are each either null (not due) or a small object
  // carrying what the banner needs — no "due" boolean floating loose
  // alongside stale leftover data the way an empty-but-truthy object
  // would.
  const [refillDue, setRefillDue] = useState([]);
  // ADDED 29 Sep 2026 (t013) - refills already marked as requested but not
  // yet collected. Passive by design: it is shown, never nagged about.
  const [refillAwaiting, setRefillAwaiting] = useState([]);
  const [testingDue, setTestingDue] = useState(null);
  const [clinicVisitDue, setClinicVisitDue] = useState(null);
  // ADDED 16 Sep 2026 — real gap found auditing notifications end to
  // end: Vaccinations had no due-state awareness at all, unlike every
  // other real reminder type. Same shape as testingDue above.
  const [vaccinationDue, setVaccinationDue] = useState(null);
  // ADDED 3 Sep 2026 — real bug found live-testing this feature: the
  // banner is `position: fixed` at the very top, which meant it simply
  // OVERLAID whatever was already there — including Home's own header
  // (title, Search, Settings gear), making Settings genuinely
  // unreachable through its normal icon for as long as a dose stayed
  // due. Measured via ResizeObserver (its real rendered height varies
  // — one line for a single medication, a taller multi-item list for
  // several) and applied as extra top padding on the main content
  // wrapper below, so content shifts DOWN out from under the banner
  // instead of being covered by it.
  // CHANGED 30 Nov 2026 — one observer on the wrapper that actually holds
  // every reminder card replaces six independently observed card heights.
  // The old sum could keep a stale contribution when a card unmounted (the
  // banner then sat far below the stack and covered the search row on device).
  const [topBannerTotal, reminderStackCallbackRef] = useMeasuredBannerHeight();
  // ADDED 3 Sep 2026 — real ask: "any missing or unconsidered
  // notification... UI" — a real gap: nothing told a web/PWA user
  // their cached service worker was stale after a new deploy, so
  // they could be running old notification-relay logic (or any other
  // fix) indefinitely until they happened to reload on their own.
  // `controllerchange` fires exactly when a NEW service worker
  // actually takes over from a previous one — never on a genuinely
  // fresh install (no prior controller to change from), so this can't
  // misfire on first visit. sw.js's own install/activate handlers
  // already call skipWaiting()/clients.claim() as aggressively as
  // possible, so by the time this fires the new worker is already in
  // control — the one thing still stale is the currently-loaded page's
  // own JS, which a refresh picks up fresh. Deliberately a dismissible
  // prompt, not a forced silent reload — reloading out from under
  // someone mid-form would be a worse bug than the staleness itself.
  const [swUpdateAvailable, setSwUpdateAvailable] = useState(false);
  const showUpdateBanner = useCallback(() => {
    try { if (isUpdateNoticeDismissed(Date.now(), localStorage.getItem("shos-sw-update-dismissed"))) return; } catch { /* ignore */ }
    setSwUpdateAvailable(true);
  }, []);
  // Single dismiss path: write localStorage with an epoch-ms timestamp so all
  // four guards (which now share isUpdateNoticeDismissed) actually honour it.
  const dismissUpdateNotice = useCallback(() => {
    try { localStorage.setItem("shos-sw-update-dismissed", updateDismissValue(Date.now())); } catch { /* ignore */ }
    setSwUpdateAvailable(false);
  }, []);
  useEffect(() => {
    // Web/PWA only: Capacitor WebViews have no service worker to swap,
    // and the native app has its own update checker (updateCheckService)
    // that links to the latest release. Running this on native just
    // reloaded the same APK and confused users.
    (async () => {
      try {
        const { Capacitor } = await import("@capacitor/core");
        if (Capacitor.isNativePlatform()) return;
      } catch { /* web: fall through */ }
      // Dev-mode guard: never show the update banner during development.
      // In dev, HMR + SW interplay can spuriously trigger controllerchange.
      if (import.meta.env.DEV) return;
      if (!("serviceWorker" in navigator)) return;
      // If we just reloaded for an update, suppress the banner on this load.
      if (sessionStorage.getItem("shos-sw-reloaded") === "1") {
        sessionStorage.removeItem("shos-sw-reloaded");
        return;
      }
      const onControllerChange = () => { try { if (isUpdateNoticeDismissed(Date.now(), localStorage.getItem("shos-sw-update-dismissed"))) return; } catch { /* ignore */ } setSwUpdateAvailable(true); };
      // Delay registration so controllerchange during initial SW activation
      // doesn't immediately re-show the banner after a reload.
      const regTimer = setTimeout(() => {
        navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
        window.__shosSwCleanup = () => navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      }, 3000);
    })();
    return () => { if (window.__shosSwCleanup) { window.__shosSwCleanup(); delete window.__shosSwCleanup; } };
  }, []);
  // ADDED — streamlined update: silent background check against version.json.
  // Only stable releases trigger the banner; debug builds stay quiet.
  // Web-only: native uses updateCheckService (see above).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { Capacitor } = await import("@capacitor/core");
        if (Capacitor.isNativePlatform()) return;
      } catch { /* web: fall through */ }
      // Dev-mode guard: skip version.json check in development.
      if (import.meta.env.DEV) return;
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}version.json`, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        // t210 (Zeus): compare the release's buildSha against this build's own
        // baked-in SHA (the same identity the About screen shows) rather than a
        // hardcoded version string. The version field is stamped from
        // package.json in CI, so a hardcoded-version compare can never fire.
        const currentSha = typeof __BUILD_SHA__ !== "undefined" ? __BUILD_SHA__ : "dev";
        if (data?.channel === "stable" && data?.buildSha && currentSha && currentSha !== "dev" && data.buildSha !== currentSha) {
          try { if (isUpdateNoticeDismissed(Date.now(), localStorage.getItem("shos-sw-update-dismissed"))) return; } catch { /* ignore */ }
          setSwUpdateAvailable(true);
        }
      } catch {
        // offline or no version.json — ignore
      }
    })();
    return () => { cancelled = true; };
  }, []);
  // ADDED - 0c: GitHub releases check. Only show the "new version" banner
  // when the latest GitHub release tag is newer than this build's
  // __APP_VERSION__. Cooldown: at most one check per hour.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { Capacitor } = await import("@capacitor/core");
        if (Capacitor.isNativePlatform()) return;
      } catch { /* web: fall through */ }
      if (import.meta.env.DEV) return;
      try {
        const lastCheck = parseInt(localStorage.getItem("shos-gh-release-check") || "0", 10);
        if (Date.now() - lastCheck < 3600000) return;
        localStorage.setItem("shos-gh-release-check", String(Date.now()));
        const res = await fetch("https://api.github.com/repos/drwho2001/SHOS-V2/releases/latest", { headers: { Accept: "application/vnd.github+json" } });
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        const tag = String(data?.tag_name || "").replace(/^v/, "");
        const current = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "0";
        if (!tag || !current) return;
        // Simple semver-ish compare: split on dots, compare numerically.
        const a = tag.split(".").map((n) => parseInt(n, 10) || 0);
        const b = current.split(".").map((n) => parseInt(n, 10) || 0);
        let newer = false;
        for (let i = 0; i < Math.max(a.length, b.length); i++) {
          const x = a[i] || 0, y = b[i] || 0;
          if (x > y) { newer = true; break; }
          if (x < y) { newer = false; break; }
        }
        if (newer) {
          try { if (isUpdateNoticeDismissed(Date.now(), localStorage.getItem("shos-sw-update-dismissed"))) return; } catch { /* ignore */ }
          setSwUpdateAvailable(true);
        }
      } catch {
        // network/offline - ignore
      }
    })();
    return () => { cancelled = true; };
  }, []);
  // ADDED — real gap found via a total-app audit: storageAdapter.js's
  // save() has always returned true/false so a caller could notice a
  // failed write, but a full grep found every one of the ~31 real call
  // sites in the app fire-and-forgets it — a genuine quota-exceeded
  // failure would silently lose data with no visible sign anything
  // went wrong. storageAdapter.js now dispatches a real
  // "shos:storage-save-failed" event from its one save() chokepoint;
  // main.jsx's own listener durably logs it (same path as its other
  // two global error listeners) — this is the separate, user-visible
  // half: a real, persistent (not auto-dismissing — this is too
  // serious to risk someone missing it) banner. Deliberately does NOT
  // try to identify or re-run the specific failed write — by the time
  // this fires, the calling code's own fire-and-forget already moved
  // on, so the honest, safe action is telling the user their most
  // recent change may not be saved and to check their device's free
  // storage, not pretending to auto-recover something already lost.
  const [saveFailedBanner, setSaveFailedBanner] = useState(null);
  useEffect(() => {
    const onSaveFailed = (event) => setSaveFailedBanner(event.detail?.message || "Unknown error");
    window.addEventListener("shos:storage-save-failed", onSaveFailed);
    return () => window.removeEventListener("shos:storage-save-failed", onSaveFailed);
  }, []);
  // ADDED 30 Sep 2026 (audit) — the READ side of the same class, and the more
  // serious half. storageAdapter's load() used to collapse every failure into
  // "return the fallback", and for 16 of the 34 real call sites that fallback
  // is the fabricated seed array. A decrypt failure therefore handed the app
  // demo data, which the next persist() then wrote straight over the user's
  // real records. load() no longer does that, and it now refuses to save over
  // a key it could not read — but "your records exist and this app can't read
  // them" is not something to swallow, so it says so plainly and names the one
  // action that resolves it. Deliberately NOT auto-dismissing, same as the
  // save-failure banner above: a medical record being unreadable is not a
  // transient notice, and it must survive until the user has seen it.
  const [readFailedBanner, setReadFailedBanner] = useState(null);
  useEffect(() => {
    const onReadFailed = (event) => setReadFailedBanner(event.detail?.message || "Unknown error");
    window.addEventListener("shos:storage-read-failed", onReadFailed);
    return () => window.removeEventListener("shos:storage-read-failed", onReadFailed);
  }, []);
  const [notifToast, setNotifToast] = useState(null);
  const notifToastTimerRef = useRef(null);
  const showNotifToast = (message) => {
    clearTimeout(notifToastTimerRef.current);
    setNotifToast(message);
    notifToastTimerRef.current = setTimeout(() => setNotifToast(null), 4000);
  };
  // CHANGED 3 Sep 2026 — real ask: an app icon badge count (web only —
  // see notificationService.js's own comment on updateAppBadge() for
  // why native isn't covered here). Reflects the exact same due count
  // the in-app banner already shows, so the two can never disagree.
  // CHANGED — Phase 4 (Sep 2026): real, if harmless, noise found live —
  // this fires unconditionally on mount (see the effect just below),
  // which can land during the boot screen or the lock screen itself
  // (vault not unlocked yet). Every one of its 4 repository reads would
  // fail (caught internally by storageAdapter, so no crash — just a
  // real console.error each, and stale/empty due-state banners until
  // the next scheduled check). Bails out early instead; called again
  // explicitly from finishBootAfterUnlock() once a real unlock succeeds,
  // so a genuinely due medication doesn't wait up to 60s (the poll
  // interval below) to show up after unlocking.
  const checkDueMeds = async () => {
    if (!isVaultUnlocked()) return;
    const due = (await getDailyMedsState()).due;
    setDueMeds(due);
    // Schedule native notifications for due/upcoming meds — runs on every
    // checkDueMeds() pass (mount, visibilitychange, 60s poll) so reminders
    // are scheduled even when Home doesn't mount (user was on another tab
    // when the app was closed). Home's own mount effect also calls these
    // — duplicate calls are harmless since fixed-id scheduling replaces.
    await syncMedicationReminders();
    await syncRefillReminder();
    await syncTestingReminder();
    await syncVaccinationReminders();
    await syncClinicVisitReminders();
    await syncDoxyPepAlert();
    // ADDED — real ask: Refill/Testing/Clinic-visit parity. Same single
    // chokepoint (mount, visibilitychange, 60s poll, and every real
    // notification delivery all already call this one function) rather
    // than four separate near-identical effects.
    const refill = await getRefillDueMedications();
    setRefillDue(refill);
    // ADDED 29 Sep 2026 (t013) - the second stage, fetched alongside the first
    // so one storage read settles both. Marking a refill "requested" filters it
    // out of `refillDue` entirely, so without this an ordered-but-uncollected
    // item is invisible everywhere except one line on the medication card.
    setRefillAwaiting(await getRefillAwaitingCollection());
    const testing = await getTestingDueState();
    setTestingDue(testing.due ? testing : null);
    const clinicVisit = await getClinicVisitDueState();
    setClinicVisitDue(clinicVisit.due ? clinicVisit : null);
    const vaccination = await getVaccinationDueState();
    setVaccinationDue(vaccination.due ? vaccination : null);
    const totalDue = due.length + refill.length + (testing.due ? 1 : 0) + (clinicVisit.due ? 1 : 0) + (vaccination.due ? 1 : 0);
    const { updateAppBadge, getDeliveredNotifications } = await import("./storage/notificationService");
    updateAppBadge(totalDue);
    // ADDED — real bug found investigating "notification history screen
    // is blank": the live addNotificationReceivedListener effect below
    // structurally misses most real deliveries, since Android routinely
    // kills this app's process in the hours/days between scheduling a
    // reminder and it actually firing — see getDeliveredNotifications()'s
    // own comment in notificationService.js for the full trace. Reusing
    // this same mount/visibility/poll chokepoint to reconcile against
    // the OS's own notification tray on every real app open closes that
    // gap — a no-op on web/no-plugin (returns []).
    const delivered = await getDeliveredNotifications();
    if (delivered.length) {
      const { NotificationHistoryRepository } = await import("./repositories/notificationHistoryRepository");
      for (const n of delivered) {
        await NotificationHistoryRepository.recordIfNew({ id: n.id, title: n.title, body: n.body });
      }
    }
    // ADDED 28 Sep 2026 (Phase 3 fix) - marks the due state as genuinely
    // known, which is the guard the spent-acknowledgement prune below depends
    // on. Without it the prune would run once at boot, when every signature is
    // still the empty string because no due state has been computed yet, see
    // an "empty outstanding set", and conclude every acknowledgement the user
    // has ever made was spent - wiping them silently on the next app open.
    setDueStateReady(true);
    // ADDED 20 Oct 2026 (t123) - the refresh has now finished its work, so
    // stamp the counter. It goes LAST, and after the unlocked check, so it
    // means "a refresh really recomputed the due state" rather than "a
    // refresh was attempted". See markRefreshCompleted's own comment.
    markRefreshCompleted();
  };

  // Re-render this whole tree when the local calendar day rolls over, and on
  // resume after the device has slept. Called for its side effect only.
  //
  // This is the single place the app handles it, deliberately. "Today" /
  // "Yesterday" on a medication card, the cycle ring's day count, the 90-day
  // faded state on an old test - all of those are computed from `new Date()`
  // while a screen renders and none of them is stored, so they are only as
  // fresh as the last render. Nothing guaranteed that a render happened on the
  // day boundary: the poll above sets banner state only, and if that state is
  // unchanged React skips the re-render, leaving yesterday's numbers on screen.
  //
  // One hook covers every module because nothing here is wrapped in React.memo
  // and the active module is rendered as <ActiveModule /> from this file, so a
  // re-render of App re-renders whichever module is mounted. See the hook's own
  // header for why it costs nothing (it bails out unless the day really
  // changed) and why its timer targets local midnight rather than polling.
  useLocalDayChange();

  useEffect(() => {
    checkDueMeds();
    const onVisible = () => { if (document.visibilityState === "visible") checkDueMeds();
    // ADDED 5 Oct 2026 - measured root cause of "the widgets show stale data
    // and no bridge write has landed since 2 Oct".
    //
    // syncAllWidgets() lived in HomeScreen's own mount-once effect. That is the
    // wrong place: Home mounts BEFORE the vault is unlocked, so every pusher's
    // first repository read rejects, and each one is swallowed by a per-pusher
    // try/catch that logged at console.debug - invisible in a WebView. Proved on
    // the device by instrumenting the native side: the WidgetBridge plugin
    // registers, and NOT ONE bridge method is ever called, while the providers
    // themselves push perfectly on every placement - built from prefs frozen on
    // 2 Oct.
    //
    // Called here instead, beside checkDueMeds(), for exactly the same reason
    // that one is called twice: this is the first point at which encrypted data
    // is genuinely readable. Home is still free to call it on mount too - the
    // queue serialises, and a second call is harmless - which is what keeps a
    // Home visit refreshing the widgets without waiting for a restart.
    syncAllWidgets();
  };
    document.addEventListener("visibilitychange", onVisible);
    // Safety-net poll, deliberately independent of the OS notification
    // pipeline actually working — see this block's own comment above.
    // 60s is frequent enough that "clear awareness" holds even if a
    // real notification never fires at all, without being wasteful.
    const interval = setInterval(checkDueMeds, 60000);
    return () => { document.removeEventListener("visibilitychange", onVisible); clearInterval(interval); };
  }, []);

  // Live update the moment a reminder actually delivers (foreground OR
  // background OR locked — see addNotificationReceivedListener's own
  // comment in notificationService.js), rather than waiting for the
  // next poll/visibility change.
  useEffect(() => {
    let listenerHandle = null;
    (async () => {
      const { addNotificationReceivedListener, shouldRecheckOnDelivery } = await import("./storage/notificationService");
      const { NotificationHistoryRepository } = await import("./repositories/notificationHistoryRepository");
      listenerHandle = await addNotificationReceivedListener((notification) => {
        // FIXED 17 Nov 2026 — a WEB-local notification is one WE just showed
        // from a due-check. Re-running the whole due-check on that synthetic
        // "delivery" re-scheduled due-now reminders and looped every few
        // seconds (reported on the website). Still record it in history;
        // only the re-check is skipped. Real OS/native deliveries have no
        // origin and still refresh state immediately, unchanged.
        if (shouldRecheckOnDelivery(notification)) checkDueMeds();
        // ADDED 3 Sep 2026 — real ask: a notification history log —
        // same real delivery event already driving the banner's live
        // refresh above, now also recorded so Settings > Notifications
        // > History has a real answer to "did anything fire recently".
        NotificationHistoryRepository.record({ id: notification?.id, title: notification?.title, body: notification?.body });
      });
    })();
    return () => { listenerHandle?.remove(); };
  }, []);

  // ADDED 28 Sep 2026 (Phase 3, banner suppression) — see
  // calculations/reminderSuppression.js for the whole design and why every
  // record is keyed by a fingerprint of what was due rather than a flag.
  //
  // sessionDismissed is deliberately PLAIN in-memory state, never persisted.
  // That single choice is what gives the exact behaviour asked for with no
  // timer and no lifecycle plumbing: sending the app to the background does
  // not tear down a Capacitor WebView, so a dismissal survives a trip to the
  // launcher and a swipe-away-and-return, and is gone on a real close. On
  // web, a hidden tab is still alive and a closed tab is a hard close. The
  // earlier 30-minute dismissal was barely different from none; this is not.
  const [sessionDismissed, setSessionDismissed] = useState([]);
  // ADDED 28 Sep 2026 (Phase 3 fix) - has a real due state been computed yet?
  // See checkDueMeds's own comment: the spent-acknowledgement prune below is
  // actively dangerous before this is true, and would delete every
  // acknowledgement the user has ever made on the next app open.
  const [dueStateReady, setDueStateReady] = useState(false);
  // Acknowledgements ARE persisted, so "don't remind me about this" means it
  // across restarts too.
const [acknowledgedReminders, setAcknowledgedReminders] = useState([]);
    const [acknowledgeScopeDefault, setAcknowledgeScopeDefault] = useState("in-app");
    // ADDED 29 Sep 2026 (Phase 3, t016) - the master off-switch for the whole
    // suppression feature. Defaults to TRUE, because the feature shipped on:
    // a default of false would silently turn off something the user already
    // had working, and "the reminders stopped hiding" is not a change anyone
    // would expect from updating an app. Written `!== false` at every read so
    // an older backup with no field reads as enabled rather than disabled.
    const [reminderSuppressionEnabled, setReminderSuppressionEnabled] = useState(true);
  // Which acknowledgement the user is currently being asked about, or null.
  // A small sheet rather than a second icon on the banner: "don't remind me
  // about this" is a decision with a scope attached, and burying that in an
  // unlabelled icon is how it gets tapped by accident. See the sheet's own
  // render for the copy.
  const [pendingAcknowledge, setPendingAcknowledge] = useState(null);

  // ADDED 28 Sep 2026 (Phase 3) — load the persisted half once the vault is
  // available. Normalised on read rather than trusted: this is
  // restored-from-backup data and a backup can have been written by an older
  // build, so a malformed entry is dropped instead of being allowed to
  // suppress a reminder it cannot be identified against.
  useEffect(() => {
    if (!bootReady || !isVaultUnlocked()) return;
    (async () => {
      const prefs = await AppPreferencesRepository.getPreferences();
      setAcknowledgedReminders(normaliseAcknowledgements(prefs.acknowledgedReminders));
    setReminderSuppressionEnabled(prefs.reminderSuppressionEnabled !== false);
      setAcknowledgeScopeDefault(
        prefs.acknowledgeScopeDefault === ACK_SCOPE.BOTH ? ACK_SCOPE.BOTH : ACK_SCOPE.IN_APP
      );
    })();
  }, [bootReady]);

  // The current due-content fingerprint per reminder kind. Recomputed from the
  // live due state rather than remembered, which is what makes both the
  // suppression and the passive indicator self-correcting: take the dose and
  // the fingerprint changes, so any silence stops applying and the dot clears.
  const medsSignature = useMemo(
    () => buildMedsSignature(dueMeds),
    [dueMeds]
  );
  const refillSignature = useMemo(
    () => buildRefillSignature(refillDue),
    [refillDue]
  );
  const refillAwaitingSignature = useMemo(
    () => buildRefillAwaitingSignature(refillAwaiting),
    [refillAwaiting]
  );
  const refillAwaitingVisible = refillAwaiting.length > 0
    && !sessionDismissed.includes(refillAwaitingSignature);
  // ADDED 28 Sep 2026, fixed same day - D1. This used to read
  // `testingDue?.test`, but `getTestingDueState()` returns `{ due, dueDate }`
  // and has NO `test` property at all, so the expression was always undefined,
  // the signature was always the empty string, and because isBannerVisible
  // treats an empty signature as "nothing to show", the Testing due-reminder
  // banner never rendered. Silently, and in a shipped build.
  //
  // Confirmed by running the real function against the real seed data, not by
  // reading it: at a clock where testing IS due, `"test" in state` is false.
  // The due date is both the field that actually exists and the thing that
  // makes each occurrence distinct, so a suggested retest in six months is not
  // silenced by an acknowledgement of this one.
  // These four used to be inline expressions that existed ONLY here, while the
  // sync functions scheduling the OS notification had no copy of them at all -
  // which is how the Testing banner shipped never rendering (it read a
  // `.test` property `getTestingDueState()` has never had). The formula now
  // lives in reminderSuppression.js and the scheduler calls the same function,
  // so a banner and the notification it suppresses cannot disagree.
  const testingSignature = useMemo(
    () => buildTestingSignature(testingDue),
    [testingDue]
  );
  const vaccinationSignature = useMemo(
    () => buildVaccinationSignature(vaccinationDue),
    [vaccinationDue]
  );
  const clinicVisitSignature = useMemo(
    () => buildClinicVisitSignature(clinicVisitDue),
    [clinicVisitDue]
  );
  const suppressState = (kind, dueCount, signature) => ({
    dueCount,
    signature,
    kind,
    // THE MASTER OFF-SWITCH, threaded through the one helper all five banners
    // go through. Adding it here rather than at each call site is the whole
    // point: five places deciding the same thing is five places to forget, and
    // the one that gets forgotten is the one nobody tests.
    featureEnabled: reminderSuppressionEnabled,
    sessionDismissed,
    acknowledged: acknowledgedReminders.filter((a) => a.kind === kind).map((a) => a.signature),
  });

  // "Not now" — for the rest of this app run. Not time-based on purpose; see
  // sessionDismissed's own comment.
  const dismissReminder = (kind, signature, message) => {
    if (!signature) return;
    setSessionDismissed((prev) => appendSignature(prev, signature));
    // The wording has to keep saying the item is STILL outstanding. The
    // original 60s version's real defect was never the reappearing, it was
    // that the toast read like the dose had been dealt with when nothing had
    // been recorded - and that mistake would be far worse with a dismissal
    // that lasts all session.
    showNotifToast(message);
  };

  // "Don't remind me about this" — persisted, and leaving a quiet passive mark
  // behind rather than pretending the item is done.
  const confirmAcknowledge = async (scope) => {
    const pending = pendingAcknowledge;
    setPendingAcknowledge(null);
    if (!pending?.signature) return;
    const record = {
      kind: pending.kind,
      signature: pending.signature,
      scope: scope === ACK_SCOPE.BOTH ? ACK_SCOPE.BOTH : ACK_SCOPE.IN_APP,
      at: new Date().toISOString(),
    };
    const next = upsertAcknowledgement(acknowledgedReminders, record);
    setAcknowledgedReminders(next);
    await AppPreferencesRepository.update({ acknowledgedReminders: next });
    showNotifToast(
      record.scope === ACK_SCOPE.BOTH
        ? "Understood — this reminder won't interrupt you again while it stays the same"
        : "Understood — no more banners for this, while it stays the same"
    );
    // A device-scoped acknowledgement needs the pending notification
    // withdrawn, not just the banner hidden - see
    // shouldSuppressDeviceNotification's own comment for what that does and
    // does not cover.
    if (record.scope === ACK_SCOPE.BOTH) checkDueMeds();
  };

  // ADDED 28 Sep 2026 (Phase 3 fix) — spend an acknowledgement once the thing
  // it acknowledged is no longer outstanding, which is the owner's rule stated
  // as one line: "stop reminding me about this lasts until the refill is dealt
  // with." Tapping Requested, tapping Cancel, or logging the refill you
  // collected all remove it from the outstanding set, so the note is spent and
  // next time you are genuinely low it speaks up.
  //
  // This is the fix for the bug where acknowledging silenced that medication
  // FOREVER, because the signature keyed on the record id and an id is the same
  // in every later cycle. No new stored field and no migration: the
  // resolution actions already existed, so the acknowledgement simply stops
  // matching once the item is dealt with.
  //
  // The length check before writing is not an optimisation, it is the loop
  // guard: this effect depends on the value it writes, so without it the
  // effect would re-fire on its own write forever. Pruning only ever REMOVES,
  // so an unchanged length genuinely means nothing was spent.
  const outstandingSignatures = useMemo(
    () => [medsSignature, refillSignature, testingSignature, clinicVisitSignature, vaccinationSignature].filter(Boolean),
    [medsSignature, refillSignature, testingSignature, clinicVisitSignature, vaccinationSignature]
  );

  useEffect(() => {
    if (!dueStateReady) return;
    const kept = pruneSpentAcknowledgements(acknowledgedReminders, outstandingSignatures);
    if (kept.length === acknowledgedReminders.length) return;
    setAcknowledgedReminders(kept);
    AppPreferencesRepository.update({ acknowledgedReminders: kept });
  }, [dueStateReady, outstandingSignatures, acknowledgedReminders]);

  // ADDED 28 Sep 2026 (Phase 3 fix) — the passive warning. Derived from the live
  // due state and the acknowledgement records, never a remembered flag, so it
  // disappears the moment the dose is actually taken and cannot survive as a
  // stale dot on a tab.
  const outstandingAcknowledged = useMemo(() => {
    const kinds = [
      [REMINDER_KIND.MEDS, dueMeds.length, medsSignature, "medication"],
      [REMINDER_KIND.REFILL, refillDue.length, refillSignature, "medication"],
    // `? 1 : 0` on the STATE OBJECT counted any vaccination/visit/retest as
    // due, because the object is truthy even when it reports `due: false` - so
    // a booster due in six months showed a permanent banner. Counting the
    // `due` flag instead matches how meds and refill already work, because an
    // array LENGTH is 0 when nothing is due; these three return an object, so
    // they have to say so explicitly.
    [REMINDER_KIND.TESTING, testingDue?.due ? 1 : 0, testingSignature, "healthcare"],
    [REMINDER_KIND.CLINIC_VISIT, clinicVisitDue?.due ? 1 : 0, clinicVisitSignature, "healthcare"],
    [REMINDER_KIND.VACCINATION, vaccinationDue?.due ? 1 : 0, vaccinationSignature, "healthcare"],
    ];
    return kinds.filter(([kind, count, signature]) =>
      hasOutstandingAcknowledged({ dueCount: count, signature, kind, acknowledgements: acknowledgedReminders })
    ).map(([kind, , , tabKey]) => tabKey);
  }, [dueMeds, refillDue, testingDue, clinicVisitDue, vaccinationDue, medsSignature, refillSignature, testingSignature, clinicVisitSignature, vaccinationSignature, acknowledgedReminders]);

  // ADDED 28 Sep 2026 (Phase 3) — the one-time explanation of the passive
  // dot. Required by this project's own standing rule that icon-only UI must
  // not be unexplained, satisfied here without nesting an interactive inside
  // the tab (see the nav-bar render's own comment for why that isn't an
  // option). Once per app run, not once ever: a rule the user has seen once
  // and can no longer find is worse than one they see each session.
  const unackExplainedRef = useRef(false);
  useEffect(() => {
    if (!outstandingAcknowledged.length || unackExplainedRef.current) return;
    unackExplainedRef.current = true;
    showNotifToast("The dot on a tab means something is still outstanding that you've stopped being reminded about");
  }, [outstandingAcknowledged]);

  const onDueMedsTake = async () => {
    const result = await handleTakeAll();
    const timeStr = new Date().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    showNotifToast(result.medications.length ? `${result.medications.join(", ")} logged at ${timeStr}` : `Logged at ${timeStr}`);
    await checkDueMeds();
  };
  const onDueMedsTakeRef = useRef(onDueMedsTake);
  useEffect(() => { onDueMedsTakeRef.current = onDueMedsTake; });
  const onDueMedsSkip = async () => {
    await handleSkipToday();
    showNotifToast("Skipped until tomorrow");
    await checkDueMeds();
  };
  const onDueMedsSnooze = async () => {
    const result = await handleSnooze();
    showNotifToast(`Snoozed ${result.minutes} min`);
    await checkDueMeds();
  };

  // ADDED — real ask: "Build the Testing/Refill/Clinic-visit reminder
  // parity." Refill's "Requested" mirrors Medication Dashboard's own
  // existing markRequested() one-tap action — see
  // handleMarkRefillRequested's own comment in refillReminderSync.js.
  // CHANGED 30 Nov 2026 — real ask: the snooze set now includes 3 days
  // (Requested/Snooze 2h/Snooze 1 day/Snooze 3 days/Cancel), scoped to repeating
  // (daily/custom) medications only — a PRN medication due at the same
  // moment keeps the simpler original set (Requested/one Snooze). Both
  // handlers now take an optional `ids` subset (see
  // handleMarkRefillRequested's own comment) so the two groups never
  // act on each other.
  const onRefillRequested = async (ids) => {
    const result = await handleMarkRefillRequested(ids);
    showNotifToast(result.medications.length ? `${result.medications.join(", ")} marked as requested` : "Marked as requested");
    checkDueMeds();
  };
  const onRefillCancel = async (ids) => {
    const result = await handleCancelRefill(ids);
    showNotifToast(result.medications.length ? `${result.medications.join(", ")} — refill cancelled for now` : "Refill cancelled for now");
    checkDueMeds();
  };
  const onRefillSnooze = async (minutes = 4320, ids) => {
    const result = await handleSnoozeRefill(minutes, ids);
    const m = result.minutes;
    const label = m >= 1440 ? `${Math.round(m / 1440)} day${m >= 2880 ? "s" : ""}` : m >= 60 ? `${Math.round(m / 60)}h` : `${m} min`;
    showNotifToast(`Snoozed ${label}`);
    checkDueMeds();
  };
  // No one-tap "log a test" action — logging a real test needs a real
  // result form (organism/result choice), not a single tap. This opens
  // that real form directly, same handleQuickAdd Home's own "Log test"
  // shortcut already uses.
  const onTestingLogTest = () => {
    handleQuickAdd("healthcare", "testing");
  };
  const onTestingSnooze = async () => {
    const result = await handleSnoozeTesting();
    showNotifToast(`Snoozed ${result.minutes} min`);
    checkDueMeds();
  };
  // Same reasoning as testing above: nothing to confirm ahead of the
  // visit itself, so this opens the real appointment record instead of
  // offering a fake one-tap "done" action.
  const onClinicVisitView = () => {
    if (clinicVisitDue?.visit) navigateToRecord("healthcare", clinicVisitDue.visit.id, "clinicVisits");
  };
  const onClinicVisitSnooze = async () => {
    const result = await handleSnoozeClinicVisit();
    showNotifToast(`Snoozed ${result.minutes} min`);
    checkDueMeds();
  };
  // Same reasoning as clinic visit/testing above: logging a real
  // vaccination dose needs a real form, so this opens the actual
  // record instead of a fake one-tap "done" action.
  const onVaccinationView = () => {
    if (vaccinationDue?.vaccination) navigateToRecord("healthcare", vaccinationDue.vaccination.id, "vaccinations");
  };
  const onVaccinationSnooze = async () => {
    const result = await handleSnoozeVaccination();
    showNotifToast(`Snoozed ${result.minutes} min`);
    checkDueMeds();
  };

  // ADDED 26 Aug 2026 — real ask: the Android hardware back button was
  // closing the app instantly instead of behaving like in-app back
  // navigation. Handles what App.jsx can actually see: closes an open
  // overlay (Settings/Search) first, then returns to Home, then needs
  // a second press within 2s to actually exit — never closes silently
  // on the first press once already on Home.
  // HONEST LIMIT: this can't reach into a module's own internal screen
  // state (e.g. being on Testing's Edit form) — each module manages
  // that independently, and wiring a real per-module back stack up
  // through here is a bigger follow-up, not done in this pass. Right
  // now, pressing back while deep in a module's own flow jumps to
  // Home, not one step back within that module.
  // Gracefully no-ops if @capacitor/app isn't installed (browser
  // preview, or before Claude Code adds it) — same pattern as
  // notificationService.js.
  // ADDED 26 Aug 2026 — shared by the hardware back button below AND
  // the new swipe gesture — same "what does going back actually mean
  // here" logic, not duplicated.
  // UPDATED 26 Aug 2026, later same session — the comment here used
  // to say this had "the same honest limit as the back button: can't
  // reach into a module's own internal screen state." That limit was
  // real when this was written, but got fixed later in this same
  // session (see moduleBackHandlerRef below) — both the hardware back
  // button and this swipe gesture call the same goBackOneLevel(), so
  // both now correctly go back one step within whatever module is
  // active, not just at the App.jsx shell level. Leaving this note so
  // it's clear the fix applies here too, not just to the button.
  // ADDED 26 Aug 2026 — real ask: back should go one step within
  // whatever module is active (e.g. Testing's Edit screen back to its
  // Detail screen), not always jump straight to Home. App.jsx has no
  // visibility into a module's own internal screen state (list/
  // detail/edit are all managed locally inside each module) — this
  // ref is how the currently-mounted module can register its own
  // "can I go back one step, and if so do it" function, checked
  // FIRST, before any of the shell-level fallbacks below.
  // HONEST ROLLOUT STATE: most modules with real multi-screen
  // navigation have since registered their own handler (Testing was
  // the original reference implementation) — a module that hasn't
  // simply never calls this ref, so goBackOneLevel's existing
  // fallback logic runs exactly as it did before, unchanged.
  const moduleBackHandlerRef = useRef(null);
  const registerModuleBackHandler = (fn) => { moduleBackHandlerRef.current = fn; };

  // ADDED 28 Sep 2026 (Phase 2b) — reopen Global Search carrying the query
  // that produced the record now on screen, so going back to the results is
  // one tap instead of reopening Search and retyping from memory.
  //
  // The context is NOT cleared here. It is deliberately still set while the
  // search overlay is open, and is cleared by the very next navigation
  // instead (navigateTo's own default argument). That means dismissing the
  // restored search with its own X returns the user to the record they came
  // from, and the affordance is still there if they want to come back again
  // — rather than a single-use flag that leaves them stranded on the record
  // with no way to the results and no way back to where they were.
  //
  // Declared ABOVE goBackOneLevel, which calls it, on purpose. It is only ever
  // invoked from an event handler so the current ordering is not a live TDZ
  // bug — but this file has crashed five separate times on exactly this shape
  // (a `const` referenced above its own declaration), and leaving the next
  // reader to work that out for no benefit is the wrong trade.
  const returnToSearchResults = () => { setShowSearch(true); };

  const goBackOneLevel = () => {
    // The decision itself is pure and unit-tested in
    // calculations/backNavigation.js — the ordering is the substance of this
    // feature and the easiest thing here to get quietly wrong by hand.
    // What lives here is only the side effects that follow from it.
    //
    // ADDED 21 Oct 2026 (t129) - the NESTED-OVERLAY STACK is asked FIRST,
    // before the module's own handler. An overlay sitting on top of a screen
    // has to be closed before the screen underneath it: without this, the
    // Testing screen's "Scheduled retest already done" prompt closed the
    // DETAIL screen under it and left the prompt on screen with nothing
    // beneath it - which the smoke suite hit for real. The stack is a
    // module-level store (calculations/overlayBackStack.js) precisely so
    // that an overlay three levels down can register without the app
    // having to know it exists.
    if (handleOverlayBack()) return true;
    const action = decideBackAction({
      moduleHandled: !!(moduleBackHandlerRef.current && moduleBackHandlerRef.current()),
      settingsScreen,
      showSearch,
      // t038: the "Import backup" modal is a full-screen dialog at zIndex 998
      // that was not in this chain, so back fell through to HOME — switching tab
      // while the modal stayed up, still blocking the new tab. Verified by
      // reading the render, not from the 25 Sep note that flagged it.
      showImportDialog: showImportModeDialog,
      hasClinicCardReturn: !!clinicCardReturnTab,
      hasSearchReturn: !!searchReturn,
      active,
    });
    if (action === BACK_ACTION.MODULE) return true;
    if (action === BACK_ACTION.SETTINGS) { setSettingsScreen(null); return true; }
    if (action === BACK_ACTION.SEARCH) { setShowSearch(false); return true; }
    if (action === BACK_ACTION.IMPORT_DIALOG) { setShowImportModeDialog(false); return true; }
    // Real report fix (15 Sep 2026) — see clinicCardReturnTab's own
    // comment above: once the record you were navigated to from Clinic
    // Card has no further internal screen of its own left to pop
    // (moduleBackHandlerRef already returned false above), go back to
    // the tab Clinic Card was opened from instead of Home's default.
    if (action === BACK_ACTION.CLINIC_CARD) { selectTab(clinicCardReturnTab); return true; }
    if (action === BACK_ACTION.SEARCH_RETURN) { returnToSearchResults(); return true; }
    // selectTab rather than a bare setActive, so backing out to Home clears
    // the search-return context exactly as a nav-bar tap does. Left as a bare
    // setActive, the first version of this left a "back to search results"
    // button sitting on Home — the same stale-context bug the nav bar had.
    if (action === BACK_ACTION.HOME) { selectTab("home"); return true; }
    return false;
  };

  useEffect(() => {
    let lastBackPress = 0;
    let listenerHandle = null;
    (async () => {
      try {
        const { App: CapacitorApp } = await import("@capacitor/app");
        listenerHandle = await CapacitorApp.addListener("backButton", () => {
          if (goBackOneLevel()) return;
          const now = Date.now();
          if (now - lastBackPress < 2000) {
            CapacitorApp.exitApp();
          } else {
            lastBackPress = now;
            setBackExitToast(true);
            setTimeout(() => setBackExitToast(false), 2000);
          }
        });
      } catch {
        console.warn("[App] @capacitor/app not available — hardware back button uses default OS behaviour in this environment.");
      }
    })();
    return () => { listenerHandle?.remove(); };
    // goBackOneLevel deliberately omitted — every real state its own
    // logic reads (settingsScreen/showSearch/active) is already listed
    // here, so this effect already re-registers the listener with a
    // fresh closure whenever any of them change.
    //
    // FIXED 28 Sep 2026 (Phase 2b) — that list was INCOMPLETE, and was
    // already wrong before this change: goBackOneLevel also reads
    // `clinicCardReturnTab` and now `searchReturn`, and neither was
    // listed. It happened not to bite for the Clinic Card case only
    // because markClinicCardReturn() and navigateToRecord() batch into
    // one commit, so `active` changed in the same tick and the effect
    // re-registered anyway — correctness by coincidence, not by design,
    // and exactly the kind of thing that breaks the moment a second
    // write lands in a different tick. Both are listed now.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsScreen, showSearch, active, clinicCardReturnTab, searchReturn]);

  // ADDED — real ask: actually re-lock when the app comes back from
  // the background (screen timeout, switching away and back), not
  // just on a cold start — App Lock previously only ever checked once
  // on mount, so backgrounding briefly and returning left the app
  // sitting open with no PIN prompt at all. Uses @capacitor/app's own
  // appStateChange event (isActive: false→true is the real "resumed"
  // transition) — same lazy-import/graceful-degrade pattern as the
  // hardware back button above. Falls back to the plain web
  // visibilitychange event where the native plugin isn't available
  // (browser preview), since that's a reasonable proxy for the same
  // thing there. shouldRelock() itself is what makes the optional
  // grace-period toggle actually work — reopening within the window
  // just doesn't trip `locked` back to true.
  useEffect(() => {
    // CHANGED — Phase 4 (Sep 2026): real, if harmless, race found live
    // — a genuine backgrounding can happen while the app is still on
    // the boot screen or the lock screen itself (vault not unlocked
    // yet), and neither of these two functions checked for that before
    // reading/writing encrypted data. storageAdapter's own try/catch
    // already prevented a crash, but the write silently no-oped and
    // logged a real error every time. Both now bail out early via
    // isVaultUnlocked() — there's nothing meaningful to do yet either
    // way (no lock decision to make while the lock/boot screen is
    // already showing; no lastActiveAt worth persisting before a real
    // session has even started).
    // FIXED 16 Nov 2026 — real defect found live on device: entering the
    // correct PIN unlocked the app (Home rendered), then dismissing the
    // keyboard fired a stray appStateChange isActive:true — MIUI emits a
    // resume transition for IME/focus churn, not just real backgrounding —
    // and checkRelock(), which relocks on ANY isActive event whenever the
    // grace window is off, instantly relocked the app the moment it was
    // unlocked. The result on screen: unlock visibly succeeded and was
    // replaced by a fresh lock screen within a second, field cleared, no
    // error — indistinguishable from "the PIN didn't work". Fix: the
    // resume branch only relocks after THIS listener actually observed an
    // isActive:false while the vault was unlocked — the same "backgrounded
    // for real" gate recordBackgrounded() below already applies.
    // Backgrounding while LOCKED deliberately doesn't set the flag (the
    // lock screen was already up; there was nothing to protect), so the
    // unlock interaction itself and any IME churn around it can never trip
    // a relock, while a genuine backgrounding of an unlocked app still
    // relocks exactly per shouldRelock()'s grace-window logic. The
    // cold-boot lock decision never goes through this listener — see the
    // mount check's own comment.
    let backgroundedWhileUnlocked = false;
    const checkRelock = async () => {
      if (!backgroundedWhileUnlocked) return;
      backgroundedWhileUnlocked = false;
      if (!isVaultUnlocked()) return;
      if (await PrivacySettingsRepository.shouldRelock()) setLocked(true);
    };
    // ADDED — real ask: "opening back to last page" — refreshes
    // lastActiveAt at the actual moment of backgrounding, not just
    // whenever `active` last happened to change (which could've been
    // much earlier in a long single-tab session) — same isActive:false
    // transition this listener already watches, just the other branch
    // of the same event. lastActiveTab itself is kept current by the
    // effect just below, on every `active` change.
    const recordBackgrounded = () => {
      if (!isVaultUnlocked()) return;
      // Same fix as checkRelock() above: only a backgrounding of an
      // UNLOCKED app counts as one, arming the next resume's relock
      // check. Without this the flag and the preference write could
      // disagree about what counts as "backgrounded for real".
      backgroundedWhileUnlocked = true;
      AppPreferencesRepository.update({ lastActiveAt: new Date().toISOString() });
    };
    let listenerHandle = null;
    (async () => {
      try {
        const { App: CapacitorApp } = await import("@capacitor/app");
        listenerHandle = await CapacitorApp.addListener("appStateChange", ({ isActive }) => {
          if (isActive) checkRelock(); else recordBackgrounded();
        });
      } catch {
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") checkRelock();
          else recordBackgrounded();
        });
      }
    })();
    return () => { listenerHandle?.remove(); };
  }, []);

  // ADDED — real ask: "opening back to last page" — keeps lastActiveTab
  // in sync with every real tab change, regardless of which of the
  // many setActive() call sites in this file triggered it (nav taps,
  // quick-add routing, shortcuts, back-handlers) — one effect on the
  // single source of truth (`active`) instead of touching every call
  // site individually.
  useEffect(() => {
    // ADDED — Phase 2 loading-gate batch: must not persist `active`
    // before the boot effect has resolved it to a real value — a
    // pre-boot write here is exactly the "home" placeholder clobbering
    // a real stored lastActiveTab that got `active` reverted to plain
    // sync state in the first place (see `active`'s own comment
    // above). `bootReady` and `active` used to always be set together
    // in the same batched update, guaranteeing this — CHANGED — Phase 4
    // (Sep 2026): no longer true on its own. A pin-needed cold boot now
    // sets bootReady true immediately (so AppLockScreen can render)
    // WITHOUT yet resolving `active` — that only happens later, inside
    // finishBootAfterUnlock(). This effect still fires the moment
    // bootReady flips in that case, with `active` still at its "home"
    // placeholder — harmless in practice (the write below fails
    // outright since the vault isn't unlocked yet, so the placeholder
    // never actually lands), but real, avoidable noise and a fragile
    // thing to rely on. isVaultUnlocked() is the real, explicit guard
    // now — the same one recordBackgrounded()/checkRelock() just above
    // use for the identical reason.
    if (!bootReady || !isVaultUnlocked()) return;
    AppPreferencesRepository.update({ lastActiveTab: active, lastActiveAt: new Date().toISOString() });
    // Deliberately [active] only — see this effect's own comment above
    // for the full history: `active` itself was once converted to an
    // async-loaded value and reverted after a real StrictMode data-loss
    // bug (a stale "home" placeholder got persisted over real stored
    // data) — this effect's job is purely to persist real tab changes,
    // and the `if (!bootReady...) return;` guard above already handles
    // the boot-timing race correctly without bootReady needing to be a
    // dependency that re-triggers the effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // ADDED 26 Aug 2026 — real ask: custom medication reminder
  // notifications with real action buttons (Take all / Skip until
  // tomorrow / Remind in 30). Registered here, not in Medication or
  // Home, for the same reason as the hardware back button above: a
  // notification action can be tapped regardless of which screen is
  // currently open, so this genuinely is a shell-level concern, not a
  // module one — unlike DoxyPEP's sync logic earlier this session,
  // which WAS a mistake to put here and got moved to Home instead.
  // CHANGED — real ask: the DoxyPEP 72h alert now ALSO has real action
  // buttons (Take dose / Remind in 30) — same single listener, one
  // more pair of actionIds to dispatch, since both action groups fire
  // through this exact same native event regardless of which
  // notification they came from.
  // Cold-start fallback for notification "Take all" actions. CONFIRMED from
  // the installed plugin source (@capacitor/local-notifications v8.3.1):
  // a local notification has NO `url` field — `url` exists only on Attachment
  // (definitions.d.ts), and LocalNotificationManager.buildIntent() never sets
  // intent data. So a `url` in scheduleNotification() is silently ignored on
  // Android and getLaunchUrl()/appUrlOpen can never see a notification tap on
  // their own. MainActivity.onCreate() now tags the cold-start "Take all"
  // action intent with the com.shos.app://medication/take-all data URI before
  // the Bridge snapshots it, which is what makes this handler actually fire.
  // Both the original /take and the explicit /take-all are accepted so older
  // already-scheduled notifications and the in-app shortcut keep working.
  // The 5s dedup absorbs a double with the warm-start native action listener.
  const medicationTakeHandledAtRef = useRef(0);
  useEffect(() => {
    let handle = null;
    (async () => {
      try {
        const { App: CapacitorApp } = await import("@capacitor/app");
        const handleUrl = (url) => {
          if (typeof url !== "string") return;
          const isTakeAll = url.includes("com.shos.app://medication/take-all") || url.includes("com.shos.app://medication/take");
          if (!isTakeAll) return;
          if (Date.now() - medicationTakeHandledAtRef.current < 5000) return;
          medicationTakeHandledAtRef.current = Date.now();
          onDueMedsTakeRef.current?.().catch(() => {});
        };
        try {
          const launch = await CapacitorApp.getLaunchUrl();
          if (launch?.url) handleUrl(launch.url);
        } catch { /* no launch url */ }
        handle = await CapacitorApp.addListener("appUrlOpen", (data) => handleUrl(data?.url));
      } catch {
        // web or plugin unavailable — the action-button path still works
      }
    })();
    return () => { handle?.remove(); };
  }, []);

  useEffect(() => {
    let listenerHandle = null;
    (async () => {
      const { addNotificationActionListener, MEDICATION_ACTIONS, DOXYPEP_ACTIONS, REFILL_ACTIONS, TESTING_ACTIONS, CLINIC_VISIT_ACTIONS, VACCINATION_ACTIONS } = await import("./storage/notificationService");
      const { handleTakeDoxyDose, handleSnoozeDoxy } = await import("./calculations/doxyPepSync");
      // CHANGED 3 Sep 2026 — real ask: "clear notification awareness" —
      // tapping an action button used to silently change state with
      // zero visible confirmation anywhere in the app. Now shows the
      // same in-app toast the due-meds banner's own buttons show (see
      // onDueMedsTake/Skip/Snooze above), so acting from the
      // notification and acting from inside the app both give the same
      // real, visible acknowledgment.
      listenerHandle = await addNotificationActionListener(async (action) => {
        try {
          if (action.actionId === MEDICATION_ACTIONS.takeAll) {
            // Same 5s dedup as the cold-start URL path above: on a cold start
            // BOTH can fire (the tagged launch URL and the plugin's retained
            // localNotificationActionPerformed event). Without this guard the
            // two paths would log the due meds twice.
            if (Date.now() - medicationTakeHandledAtRef.current < 5000) return;
            medicationTakeHandledAtRef.current = Date.now();
            await onDueMedsTakeRef.current();
          }
          else if (action.actionId === MEDICATION_ACTIONS.skipToday) await onDueMedsSkip();
          else if (action.actionId === MEDICATION_ACTIONS.snooze) await onDueMedsSnooze();
          else if (action.actionId === DOXYPEP_ACTIONS.takeDose) {
            const result = await handleTakeDoxyDose();
            showNotifToast(result.medications.length ? `${result.medications.join(", ")} logged` : "Logged");
          } else if (action.actionId === DOXYPEP_ACTIONS.snooze) {
            const result = handleSnoozeDoxy();
            showNotifToast(`Snoozed ${result.minutes} min`);
          } else if (action.actionId === REFILL_ACTIONS.markRequested) onRefillRequested();
          else if (action.actionId === REFILL_ACTIONS.snooze) onRefillSnooze();
          else if (action.actionId === TESTING_ACTIONS.snooze) onTestingSnooze();
          else if (action.actionId === CLINIC_VISIT_ACTIONS.snooze) onClinicVisitSnooze();
          else if (action.actionId === VACCINATION_ACTIONS.snooze) onVaccinationSnooze();
        } catch (err) {
          showNotifToast("Couldn't complete that action - open the app to retry");
        }
      });
    })();
    return () => { listenerHandle?.remove(); };
    // Deliberately [] — registers the native listener once. Every
    // onX handler here (onDueMedsTake/Skip/Snooze, onRefillRequested/
    // Snooze, onTestingSnooze, onClinicVisitSnooze) is a thin dispatcher
    // that reads fresh data itself on every call (via its own
    // repository/sync-file call) rather than closing over local
    // component state — so capturing them once at mount carries no
    // real staleness risk, unlike a handler that reads a stale useState
    // value directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ADDED 26 Aug 2026 — real ask: swipe gesture navigation, explicitly
  // "nice to have, not essential like the back button" — so swipe only
  // ever goes back one level (reusing the exact same logic above),
  // never exits the app, unlike a second hardware back press. Plain
  // touch events, no native plugin needed (unlike the back button,
  // which needs @capacitor/app) — works in a browser preview too.
  // "Swipe forward" has no real equivalent in this app: navigation
  // here is tab-based, not a linear history stack, so there's nothing
  // meaningful to go "forward" to — only swipe-right-to-go-back is
  // implemented, deliberately, not a gap.
  useEffect(() => {
    let touchStartX = 0, touchStartY = 0;
    const onTouchStart = (e) => { touchStartX = e.touches[0].clientX; touchStartY = e.touches[0].clientY; };
    const onTouchEnd = (e) => {
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      // Real right-swipe: mostly horizontal, past a real threshold —
      // guards against catching an ordinary vertical scroll.
      if (dx > 80 && Math.abs(dy) < 60) goBackOneLevel();
    };
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
    };
    // Same reasoning as the hardware back-button effect above:
    // goBackOneLevel deliberately omitted, its real inputs
    // (settingsScreen/showSearch/active/clinicCardReturnTab/
    // searchReturn) already listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsScreen, showSearch, active, clinicCardReturnTab, searchReturn]);
  const fileInputRef = useRef(null);
  // ADDED 1 Sep 2026 — real ask: long-press Home to relock, see the
  // appLockEnabled state comment above for the full reasoning. Same
  // 750ms threshold every other long-press in this app already uses
  // (Contacts' card long-press, etc.) — one shared timer ref is fine
  // since there's only ever one Home tab.
  const homePressTimer = useRef(null);
  const startHomeLongPress = () => {
    if (!appLockEnabled) return;
    homePressTimer.current = setTimeout(() => setLocked(true), 750);
  };
  const cancelHomeLongPress = () => clearTimeout(homePressTimer.current);
  // CHANGED — critical fix: a real device crash (white/dark screen, no
  // recovery) traced to this exact line — if `active` ever holds a
  // value that isn't one of TABS' 5 real keys, .find() returns
  // undefined and `activeTab.component` throws synchronously during
  // render, which (with no error boundary above this existed until
  // this same fix) blanked the entire app with no way back in. The
  // most likely real trigger: "opening back to last page" trusting a
  // persisted lastActiveTab value without validating it's still one of
  // TABS' real keys first — now guarded here directly, at the one
  // place that actually matters, rather than only at the point it's
  // set.
  const activeTab = TABS.find((t) => t.key === active) || TABS.find((t) => t.key === "home");
  const ActiveModule = activeTab.component;

  // ADDED 28 Sep 2026 (Phase 2b) — a bottom-nav tab tap is a navigation that
  // did NOT come from a search, so it has to clear the search-return context
  // for exactly the same reason navigateTo does. This is its own helper
  // rather than a `setSearchReturn(null)` bolted onto each of the four nav
  // handlers, because that shape is what guarantees the fifth one is missed.
  //
  // The first version of this feature had exactly that bug: the nav bar calls
  // setActive directly rather than going through navigateTo, so a "back to
  // search results" button survived the user tapping another tab and kept
  // pointing at a query for a record they had left. The 18th smoke flow caught
  // it, and it is the half of the change the unit tests could not see.
  const selectTab = useCallback((tabKey) => {
    setActive(tabKey);
    setNavResetCount((c) => c + 1);
    setSearchReturn(null);
  }, []);

  // CHANGED 26 Aug 2026 — real bug fix: Clinic Card is reachable from
  // BOTH Home and from inside Healthcare itself. Using its quick-add
  // shortcuts a second time while already on the Healthcare tab made
  // setActive("healthcare") a no-op (already that value), so the
  // module never remounted — meaning Healthcare's own subTab state and
  // the target module's mount-only openAddOnMount effect both silently
  // ignored the new prefill data. Bottom nav taps and Global Search's
  // navigateTo() already increment navResetCount for exactly this
  // reason; quick-add just never did. Now it always forces a genuine
  // fresh mount, so prefilled quick-adds work every time, not just
  // when they happen to change tabs.
  const handleQuickAdd = (tabKey, target) => {
    // selectTab rather than a bare setActive + navResetCount, for the same
    // Phase 2b reason as the nav bar: a quick-add is a navigation that did not
    // come from a search, so it clears the search-return context too.
    selectTab(tabKey);
    setQuickAddTarget(target || null);
    setQuickAdd(true);
  };
  const handleQuickAddWithPrefill = (tabKey, target, prefillData) => {
    handleQuickAdd(tabKey, target);
    setPendingPrefillData(prefillData);
  };
  // Quick exit (t216): the panic control on Home's header (and the module
  // headers that render it) must actually leave. Previously `() => {}` shipped,
  // so the control focused, announced "Quick exit", and did nothing. Lock the
  // vault first when App Lock is on, then leave: native exitApp on Capacitor,
  // about:blank on web (no third-party request, reversible with Back).
  const handleQuickExit = useCallback(async () => {
    setSettingsScreen(null);
    setShowSearch(false);
    selectTab("home");
    let native = false;
    try {
      const { Capacitor } = await import("@capacitor/core");
      native = Capacitor.isNativePlatform();
    } catch {
      native = false;
    }
    const plan = resolveQuickExitPlan({ appLockEnabled, nativeApp: native });
    if (plan.lockVault) setLocked(true);
    if (plan.leave === "exit-app") {
      try {
        const { App: CapacitorApp } = await import("@capacitor/app");
        CapacitorApp.exitApp();
        return;
      } catch {
        // fall through to the web fallback
      }
    }
    window.location.replace("about:blank");
  }, [appLockEnabled, selectTab]);

  // ADDED — real ask: Android App Shortcuts (long-press the app icon
  // for "Log dose"/"Add encounter"). Each shortcut launches this same
  // Activity with a custom-scheme URL (see shortcuts.xml/
  // AndroidManifest.xml's own comments) — getLaunchUrl() catches a
  // COLD start via a shortcut, appUrlOpen catches one while the app's
  // already running (Android reuses the existing Activity instead of
  // starting a new one, since MainActivity is launchMode="singleTask").
  // Routes through the exact same handleQuickAdd() Home's own quick-
  // add buttons already use — no separate navigation path to keep in
  // sync. Silently no-ops in any environment without @capacitor/app
  // (browser preview) — shortcuts are an Android-only concept anyway.
  useEffect(() => {
// Routes widget taps + App Shortcuts via the pure mapping in
      // calculations/deepLinkRoutes.js (unit-tested there). Extended 24 Sep
      // 2026 audit: the old 2-branch version only knew medication/encounter,
      // so 8 of the 10 widget routes no-op'd even once taps actually delivered
      // a URL (they never did - providers set action-only intents, fixed
      // alongside this).
      //
      // CORRECTED 4 Oct 2026: the comment here used to say "clinic-card routes
      // resolve null on purpose (no App-level opener exists yet - documented
      // open, not silent)". That stopped being true on 24 Sep, when
      // deepLinkRoutes.js started returning
      // `{ type: "navigate", tab: "healthcare", subTab: "clinicCard" }`. A stale
      // comment that says a route is inert, sitting directly above the code that
      // routes it, is worse than no comment - it invites the next reader to
      // "fix" working code.
      //
      // FIXED 4 Oct 2026, and this is why the Clinic Card widget tap was landing on
      // the dashboard instead of the Clinic Card: every provider built its
      // PendingIntent with NEW_TASK|CLEAR_TOP and NO SINGLE_TOP. Per the Intent
      // contract, CLEAR_TOP without SINGLE_TOP destroys the existing Activity and
      // creates a new one, so onNewIntent never fires and this listener never sees
      // the URL. Providers now set SINGLE_TOP and FLAG_UPDATE_CURRENT with a
      // requestCode unique per widget instance. Pool task t062 recorded this as
      // "not reproducible from the code as written"; it is reproducible, by reading
      // the flags.
    // FIXED 30 Sep 2026 (audit) — this effect registered the native
    // `appUrlOpen` listener once on mount with an `[]` dependency list, while
    // the handler it registered calls `handleQuickAdd` and `navigateTo`. Both
    // are re-created on every render and close over current state, so the
    // listener was permanently holding STALE versions of both.
    //
    // That is a real bug, not just a lint warning, and the warning had been
    // sitting unfixed since 28 Aug because nothing ran lint as a blocking gate.
    // A widget tap or an App Shortcut arriving even a minute after boot would
    // route through a closure captured at mount — the exact "stale closure from
    // a missing effect dependency" class this file records repeatedly.
    //
    // The fix keeps the `[]` list, because re-registering a native listener on
    // every render would be worse: the ref always holds the CURRENT functions,
    // so the single long-lived listener routes correctly however old it is.
    const routeShortcutUrl = (urlString) => {
      const route = resolveDeepLinkRoute(urlString);
      if (!route) return;
      // Read through the ref rather than closing over the render's copies.
      if (route.type === "quickAdd") deepLinkHandlers.current.handleQuickAdd(route.tab, route.target);
      else if (route.type === "navigate") {
        // `clinic-card` is the one navigate route whose subTab is not a real
        // Healthcare sub-tab - it is the Clinic Card overlay. Handled here
        // rather than inside navigateTo so the flag fires for a widget tap and
        // nothing else; navigateTo's own contract stays "switch tab, optionally
        // pick a sub-tab".
        if (route.subTab === "clinicCard") setPendingOpenClinicCard(true);
        // t060 - a navigate route may name a SPECIFIC record. The Appointments
        // widget now emits `com.shos.app://clinic-visits?id=<id>` so the tap
        // opens the appointment the widget is showing, not the bare list.
        //
        // Reuses the existing `pendingOpenRecordId` plumbing rather than a new
        // one, because that path already reaches ClinicVisitsModule as
        // `openRecordId` (Global Search does exactly this today) and already
        // fires on a WARM app: navigateTo() increments navResetCount, which
        // changes the `key` on ActiveModule and remounts it, so the module's
        // mount-only effect re-runs. That is the same mechanism Global Search
        // relies on, and reusing it is why this is a small change.
        //
        // null on every route that names no record, which is the common case and
        // the only case a Redacted-tier Appointments widget can produce.
        if (route.recordId) setPendingOpenRecordId(route.recordId);
        deepLinkHandlers.current.navigateTo(route.tab, route.subTab);
      } else if (route.type === "action" && route.action === "revealClinicCard") {
        // Handled by ClinicCardWidgetProvider's reveal intent
      }
    };
    // One-shot wrapper for getLaunchUrl() ONLY. appUrlOpen is allowed to fire
    // repeatedly for the same URI (tapping the same Quick Add widget twice must
    // still open the sheet), so it calls routeShortcutUrl directly below.
    const routeLaunchUrl = (url) => {
      if (!url || url === lastHandledLaunchUrl) return;
      lastHandledLaunchUrl = url;
      routeShortcutUrl(url);
    };
    let listenerHandle = null;
    let stateListenerHandle = null;
    (async () => {
      try {
        const { App: CapacitorApp } = await import("@capacitor/app");
        const launch = await CapacitorApp.getLaunchUrl();
        if (launch?.url) routeLaunchUrl(launch.url);
        listenerHandle = await CapacitorApp.addListener("appUrlOpen", (event) => {
          // Remember a live intent so a later getLaunchUrl() replay of the
          // same URL is ignored, but do not suppress repeated taps.
          if (event?.url) lastHandledLaunchUrl = event.url;
          routeShortcutUrl(event?.url);
        });
        // ADDED 23 Oct 2026 (t062) — belt-and-suspenders for the warm path.
        // Capacitor's App plugin delivers onNewIntent as appUrlOpen, but on
        // this device the boot-time listener registered above never fires for
        // a warm intent, even though a listener registered later does. The
        // most likely cause is that the listener is registered inside an async
        // IIFE during the initial load, and onNewIntent events that arrive
        // during that window are delivered to a listener list that does not
        // yet include this one. The symptom is exactly the owner's report:
        // tapping a Quick Add widget while the app is open resumes the last
        // screen instead of opening the Add sheet.
        //
        // The fallback: when the app comes back to the foreground, re-read
        // the launch URL. Capacitor updates the Activity's intent on
        // onNewIntent, so getLaunchUrl() returns the warm-start URL even
        // when appUrlOpen was missed. This is the same mechanism Global
        // Search's navigation relies on, and it costs nothing when there is
        // no URL (the common case). Since 3 Dec it also goes through the
        // one-shot wrapper: a URL already handled is never replayed.
        stateListenerHandle = await CapacitorApp.addListener("appStateChange", async (state) => {
          if (!state || !state.isActive) return;
          try {
            const fresh = await CapacitorApp.getLaunchUrl();
            if (fresh?.url) routeLaunchUrl(fresh.url);
          } catch { /* not available in this environment */ }
        });
      } catch {
        // Not available in this environment — App Shortcuts only exist
        // on a real installed Android app anyway.
      }
    })();
    return () => { listenerHandle?.remove(); stateListenerHandle?.remove(); };
  }, []);

  // ADDED 19 Aug 2026 — Global Search's navigation handler. Deliberately
  // reuses the same active/quickAddTarget/navResetCount plumbing the nav
  // bar and quick-add already use, but with quickAdd left false — lands
  // on the right module (and right Healthcare sub-tab), doesn't open an
  // add flow. See GlobalSearchScreen's own comment for why this stops at
  // "right module" rather than a true deep-link to one record.
  // `searchReturn` is threaded through here rather than cleared inside
  // navigateTo and re-set afterwards by navigateToRecord, because two state
  // writes to the same key in one handler is a "last write wins" subtlety
  // that a future edit could silently reverse. This way there is exactly one
  // write per navigation, and the rule is legible at the call site: a
  // navigation that did not come from a search passes nothing, and therefore
  // clears the context.
  const navigateTo = (tabKey, subTab, searchReturn = null) => {
    setActive(tabKey);
    setQuickAddTarget(subTab || null);    setQuickAdd(false);
    setNavResetCount((c) => c + 1);
    setSearchReturn(searchReturn);
  };

  // FIXED 30 Sep 2026 (audit) — declared at COMPONENT level, not inside the
  // deep-link effect above. My first attempt put `useRef` inside the effect
  // body, and eslint was right to reject it: a useEffect callback is still a
  // callback, so a hook cannot be called inside one. It is here instead, next to
  // navigateTo, because that is where both values it holds are defined.
  //
  // The mount-once `appUrlOpen` listener is registered with an `[]` dependency
  // list while its handler calls handleQuickAdd and navigateTo — both re-created
  // every render and closing over current state. The ref always holds the
  // current pair, so the single long-lived listener routes correctly however old
  // it is, without re-registering a native listener on every render.
  const deepLinkHandlers = useRef({ handleQuickAdd, navigateTo });
  deepLinkHandlers.current = { handleQuickAdd, navigateTo };

  // ADDED — real ask: "linked encounter should be actually linked",
  // "attendees should link through to contact card", both directions.
  // Same prop-threading pattern already used for openAddOnMount/
  // quickAddTarget above — ActiveModule already receives props
  // uniformly regardless of which module is currently active, so this
  // reuses that same plumbing rather than building new per-module
  // wiring.
  const [pendingOpenRecordId, setPendingOpenRecordId] = useState(null);

  // ADDED 4 Oct 2026 - `com.shos.app://clinic-card` resolved to
  // navigateTo("healthcare", "clinicCard"), and NOTHING consumed that subTab.
  // Measured on a real device: the deep link resolved, the app switched to
  // Healthcare, and the Clinic Card never opened - so tapping the Clinic Card
  // widget looked identical to the old "every tap lands on the dashboard" bug
  // it was supposed to be fixed by.
  //
  // A separate signal rather than reusing `openClinicCardOnMount`, because that
  // prop is derived from `clinicCardReturnTab` and means "we are RETURNING to
  // the Clinic Card, remember where to go back to". Overloading it with "a deep
  // link asked for this" would conflate two unrelated meanings and could strand
  // a back-navigation target.
  //
  // Follows the existing openAddOnMount / onConsumedQuickAdd idiom exactly: a
  // pending flag the target module consumes on mount and clears, so it fires
  // once rather than on every render.
  const [pendingOpenClinicCard, setPendingOpenClinicCard] = useState(false);
  // CHANGED — real ask: Global Search results should open the actual
  // record, not just switch to its tab. Extended with an optional
  // subTab, reusing the exact same quickAddTarget mechanism already
  // built for quick-add — Healthcare already reads this correctly to
  // pick its initial sub-tab (Testing/Clinic Visits/Symptom Log/
  // Vaccinations), so a search result for e.g. a Vaccination just
  // needs to say so, not require new plumbing.
  // `searchReturn` (Phase 2b) is the query/sort that produced this record,
  // passed only by Global Search. Every other caller in the app omits it,
  // which records `null` and so clears any context left over from an earlier
  // search — that clearing is the load-bearing half. Without it, a
  // "back to search results" button would follow the user around the app for
  // the rest of the session, pointing at a query for a screen they left.
  const navigateToRecord = (tabKey, recordId, subTab, searchReturn = null) => {
    // FIXED 27 Sep 2026 - real navigation bug, found by auditing the app as a
    // new user. Tapping a record from inside a Settings sub-screen (Calendar
    // is the one that does this today) switched the underlying tab and opened
    // the record's detail correctly - but the Settings overlay stayed open on
    // top of it, so the user was left staring at the Settings main menu
    // having apparently done nothing. The navigation really happened; it was
    // just invisible. One more back press closed Settings and revealed it.
    //
    // Fixed at this shared chokepoint rather than in CalendarScreen, because
    // the bug is not Calendar's: `navigateTo` and `navigateToRecord` change
    // `active`, and the record renders in <main> - which is UNDERNEATH both
    // full-screen overlays. Any overlay that hands off to a record needs them
    // closed, so every present and future caller is fixed at once.
    //
    // `onClose` in CalendarScreen still runs and is still needed - it closes
    // the Calendar sub-screen itself, which this does not touch.
    setSettingsScreen(null);
    setSettingsInitialScreen(null);
    setShowSearch(false);
    navigateTo(tabKey, subTab, buildSearchReturn(searchReturn?.query, searchReturn?.sortMode));
    setPendingOpenRecordId(recordId);
  };

  // ADDED — real ask: import used to run with zero confirmation or
  // choice at all — picking a file immediately wiped every current
  // record with what was in it. Now asks Replace All vs. Merge first;
  // the actual file picker only opens once one's chosen. Real trade-off
  // stated plainly in backupService.js's own comment: Merge is a
  // straightforward "add both sets together" (each imported record
  // keeps its original id, so cross-references stay intact), not
  // conflict resolution — it won't notice the same real contact exists
  // in both places.
  const [showImportModeDialog, setShowImportModeDialog] = useState(false);
  const [importMode, setImportMode] = useState("replace");
  const handleImportClick = () => setShowImportModeDialog(true);
  const startImport = (mode) => {
    setImportMode(mode);
    setShowImportModeDialog(false);
    fileInputRef.current?.click();
  };
  const finishImport = async (parsed) => {
    await restoreFromParsedBackup(parsed, importMode);
    setStatus(importMode === "merge" ? "Backup merged in — reload the page to see it everywhere." : "Backup restored — reload the page to see it everywhere.");
    window.location.reload();
  };
  // ADDED — real ask: encrypted backup import. A picked file is
  // inspected first (read + parsed, nothing restored yet) so an
  // encrypted backup can be told apart from a plain one before
  // committing to either path — a plain backup restores immediately,
  // same as before; an encrypted one needs a password first, via this
  // small prompt.
  const [pendingEncryptedEnvelope, setPendingEncryptedEnvelope] = useState(null);
  const [decryptPassword, setDecryptPassword] = useState("");
  const [decryptError, setDecryptError] = useState("");
  // ADDED 21 Oct 2026 (t129) - the hardware back button closes the
  // "This backup is encrypted" prompt, and Escape does too. It used to do
  // neither: back switched the tab underneath it and left the prompt on
  // screen, and the only way out was the Cancel button.
  const dismissEncryptedPrompt = useCallback(() => {
    setPendingEncryptedEnvelope(null);
    setDecryptPassword("");
    setDecryptError("");
  }, []);
  useEscapeToClose(dismissEncryptedPrompt, !!pendingEncryptedEnvelope);
  useOverlayBackHandler(() => { dismissEncryptedPrompt(); return true; }, !!pendingEncryptedEnvelope);
  const handleFileChosen = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const result = await inspectBackupFile(file);
      if (result.encrypted) {
        setPendingEncryptedEnvelope(result.envelope);
      } else {
        await finishImport(result.parsed);
      }
    } catch (err) {
      setStatus(`Import failed: ${err.message}`);
    }
  };
  const attemptDecryptImport = async () => {
    try {
      const parsed = await decryptBackupEnvelope(pendingEncryptedEnvelope, decryptPassword);
      setPendingEncryptedEnvelope(null);
      setDecryptPassword("");
      setDecryptError("");
      await finishImport(parsed);
    } catch (err) {
      setDecryptError(err.message);
    }
  };

  // ADDED — Phase 2 encryption groundwork, real loading-gate batch
  // (Sep 2026): checked before EVERY other gate below, including
  // decoyActive/locked — see `bootReady`'s own declaration above for
  // why. Nothing else in this render path is allowed to run off
  // `locked`/`active` until this resolves.
  if (!bootReady) {
    return <AppBootScreen error={bootFailure} onRetry={() => window.location.reload()} />;
  }

  // ADDED 1 Sep 2026 — decoy session gate: checked before the App Lock
  // gate below (once decoyActive, there's no lock screen to show or
  // bypass — this is the entire rest of the session).
  if (decoyActive) {
    return <DecoyHome darkMode={darkMode} onLockNow={() => { setDecoyActive(false); setLocked(true); }} />;
  }

  // ADDED 19 Aug 2026 — App Lock gate: shown INSTEAD of everything
  // else while locked, real ask.
  // CHANGED — Phase 4 (Sep 2026): this one callback now covers TWO
  // real cases — a genuine cold boot that needed a PIN (bootReady was
  // already forced true above so this screen could render at all, but
  // finishBootAfterUnlock() itself was deferred until now), and an
  // ordinary resume-from-background relock (boot already finished long
  // ago). finishBootAfterUnlock()'s own bootFinishedRef guard is what
  // keeps the second case cheap and side-effect-free — it just
  // re-confirms bootReady (already true) rather than re-running
  // tab-resume/colour-override resolution against possibly-stale data.
  if (locked) {
    return <AppLockScreen
      onUnlock={async () => { await PrivacySettingsRepository.recordUnlock(); await finishBootAfterUnlock(); setLocked(false); }}
      onUnlockDecoy={() => setDecoyActive(true)}
    />;
  }

  // ADDED 26 Aug 2026 — real ask: onboarding gate, same pattern as App
  // Lock above — checked after it (a lock screen should gate before
  // onboarding content, not after), shown instead of everything else
  // until finished or skipped.
  if (showOnboarding) {
    return <OnboardingScreen onFinish={async (skipped) => {
      await AppPreferencesRepository.update({ hasCompletedOnboarding: true });
      setShowOnboarding(false);
      // ADDED 9 Sep 2026 — real ask: offer the interactive tour right
      // after onboarding, skippable. Deliberately NOT offered when the
      // user explicitly tapped Skip — that's already a clear "not this
      // right now" signal, and stacking a second walkthrough overlay
      // straight after would go against it. Only for a genuine
      // first-ever completion (also: an existing install replaying
      // onboarding — no real path to that today, but the right guard
      // regardless — shouldn't be re-offered a tour it may have
      // already taken or dismissed).
      if (skipped) return;
      const prefs = await AppPreferencesRepository.getPreferences();
      if (!prefs.hasCompletedTour) {
        if (showAppLockPrompt) setPendingTourOffer(true);
        else setShowTour(true);
      }
    }} />;
  }

  // 26 Nov (owner finding): when a due/refill banner is up, a module banner
  // cannot pull its background to the true screen edge any more — the
  // banner stack is already occupying that space. Keeping the negative
  // top margin and the env() top padding on the module banner in that
  // state stacked TWO safe-area insets, leaving a large empty band above
  // the title. Publish the whole banner treatment as root variables so
  // ModuleBanner can drop the inset when a banner is present and keep
  // it when the screen is bare.
  return (
    // CHANGED — real device finding: the due-reminder stack above is
    // `position: fixed`, so every module's own `position: sticky, top: 0`
    // header pinned at the literal top of the viewport and slid *under*
    // the banner once the list scrolled — the title, back button and
    // action icons all disappeared behind it. <main>'s paddingTop below
    // only reserves space in normal flow; it does nothing for sticky
    // offsets. Publishing the same measured height as a CSS variable on
    // the single app root lets those headers pin immediately below the
    // banner instead, without threading banner state through every
    // module. CHANGED 1 Dec 2026 — real device finding: page text bled
    // through the fixed strip above the blue card and the gap between the
    // card's bottom edge and the module banner. The old var held the card
    // stack's CONTENT height only (no safe-area), while the fixed wrapper
    // is `paddingTop: env` + that height — so sticky headers pinned one
    // inset too high and the wrapper's own top strip/gutters were bare.
    // CHANGED 3 Dec 2026 (browser audit A-1). --shos-top-banner-h is now
    // ALWAYS 0px. <main> below carries env + topBannerTotal as paddingTop,
    // which already puts every sticky header's normal position at the card's
    // bottom edge. Keeping the old banner height in `top` as well moved the
    // header down twice (measured 76px banner -> header y=152 instead of 76)
    // and left the page content behind it, covering the Contacts count and
    // search box at every viewport. The compound sticky bars still use
    // --shos-sticky-subheading-h (58px while a card is up, env + 58px when
    // it is not), so they sit below the module header in both states.
    <div style={{ height: "var(--shos-app-height, 100vh)", overflow: "hidden", background: darkMode ? DARK.bg : NEUTRAL.bg, display: "flex", flexDirection: "column",
      // CHANGED 3 Dec 2026 (browser audit finding A-1). <main> below already
      // adds env + topBannerTotal as paddingTop, so a sticky header's normal
      // position is already at the card bottom. Adding the same height again
      // via `top` double-shifted it (measured: banner 76px -> header y=152
      // instead of y=76) and the page content was left behind, covering the
      // Contacts count and search box. The sticky offset is therefore 0 in
      // both banner states; the compound subheading offset stays 58px.
      "--shos-top-banner-h": "0px",
      "--shos-sticky-subheading-h": topBannerTotal > 0 ? "58px" : "calc(env(safe-area-inset-top) + 58px)",
      "--shos-banner-top-margin": topBannerTotal > 0 ? "0px" : "calc(-1 * env(safe-area-inset-top))",
      "--shos-banner-bottom-margin": topBannerTotal > 0 ? "0px" : "env(safe-area-inset-top)",
      "--shos-banner-pad-top": topBannerTotal > 0 ? "8px" : "calc(8px + env(safe-area-inset-top))" }}>
      <input ref={fileInputRef} type="file" accept="application/json" onChange={handleFileChosen} style={{ display: "none" }} />

      {/* ADDED 3 Sep 2026 — real ask: "clear notification awareness"
          across foreground/background/locked-screen states — see this
          state's own declaration above for the full reasoning. Fixed
          at the very top, above every screen's own content (not tied
          to Home), so a due medication stays visible regardless of
          which tab was open when it became due.
          CHANGED 3 Sep 2026 — real bug found live-testing: at zIndex
          260 this sat ABOVE every module's own full-screen sheets
          (200-230 — Settings, Notifications, Measurement forms, etc.),
          covering THEIR header/back-chevron the exact same way it
          covered Home's — confirmed live: the Notification History
          sheet opened with this banner still painted over its own
          title bar. zIndex 100 instead: still above any screen's plain
          in-page content (a fixed element paints above normal flow
          regardless of its own z-index value, so Home's own header
          stays correctly covered-then-pushed-down via the padding fix
          above, not via z-index), but below every real modal/sheet
          (lowest confirmed real usage: 200) — an open sheet now
          correctly covers/replaces the banner instead of fighting it
          for the same strip of screen, which is reasonable UX on its
          own terms too: a sheet already has the user's full attention,
          and the banner reappears the moment they close it. */}
      {/* CHANGED — real ask: "Build the Testing/Refill/Clinic-visit
          reminder parity" — up to four due-state banners can now be
          visible at once, so this is now one shared fixed wrapper
          (safe-area padding + zIndex applied once, here) with each
          banner stacked inside as a plain flow child, rather than each
          banner independently `position: fixed`-ing itself at the very
          top (which is what the single medication banner did before —
          fine for exactly one banner, but four independently-fixed
          banners would all draw at the same top-0 spot and overlap
          rather than stack). Each banner's own ref now measures just
          its own content height (no baked-in safe-area padding), summed
          below for the main content wrapper's paddingTop. */}
      {/* ADDED — real gap found via a total-app audit: see
          saveFailedBanner's own declaration above for the full
          reasoning. Deliberately zIndex 150 — above the due-reminder
          banners (100, a routine daily cadence this is not) but below
          real modals/sheets (200+, same "the user's active work takes
          priority, the banner reappears once they close it" precedent
          already established there). Does NOT participate in the
          due-banner group's own height-offset system (topBannerTotal) —
          this is a rare, not-recurring event, not worth the
          real risk of touching that already-delicate shared
          measurement code for something that should essentially never
          fire in normal use. */}
      {saveFailedBanner && (
        <div role="alert" style={{ position: "fixed", top: "env(safe-area-inset-top)", left: 16, right: 16, marginTop: 10, display: "flex", alignItems: "flex-start", gap: 10, background: ACTION.red, color: "#FFFFFF", padding: "12px 14px", borderRadius: RADIUS.md, boxShadow: "0 8px 24px rgba(0,0,0,.25)", zIndex: 150, fontFamily: FONT_FAMILY }}>
          <AlertTriangle size={20} color="#FFFFFF" style={{ flexShrink: 0, marginTop: 1 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: TYPE.control.fontSize, fontWeight: 700 }}>Your last change may not have saved</div>
            <div style={{ fontSize: 12, marginTop: 2, color: "rgba(255,255,255,.9)" }}>Your device may be low on storage. Check the Storage section in Settings → Developer tools, and try freeing up space.</div>
          </div>
          <X size={18} color="rgba(255,255,255,.85)" style={{ cursor: "pointer", flexShrink: 0, alignSelf: "flex-start" }} onClick={() => setSaveFailedBanner(null)} aria-label="Dismiss storage save-failed banner" />
        </div>
      )}

      {/* ADDED 30 Sep 2026 (audit) — the read-failure counterpart. Deliberately
          a SEPARATE banner from the one above rather than sharing it: the two
          have different causes (device full vs. records that will not decrypt)
          and completely different remedies, and a user told to "free up
          storage" when their records are actually unreadable would be sent
          down the wrong path entirely. Same zIndex as the save banner above —
          both are rare, non-recurring, and must outrank the due-reminder
          banners without touching their height-offset measurement code. */}
      {readFailedBanner && (
        <div role="alert" style={{ position: "fixed", top: "env(safe-area-inset-top)", left: 16, right: 16, marginTop: 10, display: "flex", alignItems: "flex-start", gap: 10, background: "#8A2D2D", color: "#FFFFFF", padding: "12px 14px", borderRadius: RADIUS.md, boxShadow: "0 8px 24px rgba(0,0,0,.25)", zIndex: 150, fontFamily: FONT_FAMILY }}>
          <AlertTriangle size={20} color="#FFFFFF" style={{ flexShrink: 0, marginTop: 1 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: TYPE.control.fontSize, fontWeight: 700 }}>Some of your records could not be read</div>
            <div style={{ fontSize: 12, marginTop: 2, color: "rgba(255,255,255,.9)" }}>Your existing records have been left alone — nothing has been written over them. Saving new entries is paused until this is sorted, so check Settings → Developer tools → Error log for the detail before clearing sample data or resetting anything.</div>
          </div>
          <X size={18} color="rgba(255,255,255,.85)" style={{ cursor: "pointer", flexShrink: 0, alignSelf: "flex-start" }} onClick={() => setReadFailedBanner(null)} aria-label="Dismiss storage read-failed banner" />
        </div>
      )}

      {!hasSampleData && (dueMeds.length > 0 || refillDue.length > 0 || refillAwaitingVisible || testingDue || clinicVisitDue || vaccinationDue) && (
        // CHANGED 15 Sep 2026 — real report: this stack read as "too
        // blocky/harsh/clashy" sitting flush edge-to-edge against the
        // screen with square corners. Wrapped the whole stack (not
        // each banner individually — they still share flush borders
        // between each other, only the outer silhouette needed
        // softening) in one rounded, inset, shadowed card instead —
        // same real content/behavior, a gentler shape. The shared
        // boxShadow moved here from each individual banner div below
        // (was per-banner, now one shadow for the whole stack).
        // ADDED — real gap found via a follow-up axe-core scan: this
        // whole stack (and the SW-update banner below) render as direct
        // App.jsx-level overlays, the same "sits outside every landmark"
        // shape the earlier region-landmark pass fixed for Settings/
        // Global Search/the 3 small dialogs — just never checked here,
        // since that pass's own scan didn't happen to have a due
        // reminder or pending update active at the time. role="region"
        // (not "alert" — this persists across a session, not a one-shot
        // announcement) matches this project's own established pattern.
        // CHANGED 1 Dec 2026 — page text scrolled into view through this
        // wrapper's transparent status-bar strip and 10px side gutters (it
        // is `position: fixed` at zIndex 100, above every module banner).
        // It now paints an opaque app-bg fill behind the cards, from the
        // true screen edge to the card bottom, BUT only while a card is
        // actually rendered (topBannerTotal > 0). A suppressed/empty stack
        // leaves a transparent, zero-height wrapper so the coloured module
        // banner still reaches y=0 under the notch with no white band.
        <div role="region" aria-label="Due reminders" style={{ position: "fixed", top: 0, left: 0, right: 0, paddingTop: topBannerTotal > 0 ? "env(safe-area-inset-top)" : 0, background: topBannerTotal > 0 ? (darkMode ? DARK.bg : NEUTRAL.bg) : "transparent", zIndex: 100, fontFamily: FONT_FAMILY }}>
        <div ref={reminderStackCallbackRef} style={{ margin: "0 10px", borderRadius: RADIUS.md, overflow: "hidden", boxShadow: "0 4px 16px rgba(0,0,0,.2)" }}>
          {isBannerVisible(suppressState(REMINDER_KIND.MEDS, dueMeds.length, medsSignature)) && (
            <div style={{ background: ACCENTS.medication }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "12px 16px" }}>
                <Pill size={20} color="#FFFFFF" style={{ flexShrink: 0, marginTop: 1 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: TYPE.control.fontSize, fontWeight: 700, color: "#FFFFFF" }}>
                    {dueMeds.length === 1 ? `${dueMeds[0].name} — due now` : `${dueMeds.length} medications due now`}
                  </div>
                  {/* ADDED — real ask: "group if say daily meds all due,
                      list all meds that will be updated/logged" — a
                      comma-joined single line didn't make it clear exactly
                      which medications "Take" was actually about to log at
                      once. One name stays inline (no list needed for a
                      single item); two or more get a real itemized list. */}
                  {dueMeds.length > 1 && (
                    <ul style={{ margin: "4px 0 0", padding: "0 0 0 18px", fontSize: 12, fontWeight: 500, color: "rgba(255,255,255,.92)" }}>
                      {dueMeds.map((m) => <li key={m.id}>{m.name}</li>)}
                    </ul>
                  )}
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <button onClick={onDueMedsTake} style={{ padding: "6px 14px", borderRadius: 999, border: "none", background: "#FFFFFF", color: ACCENTS.medication, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Take</button>
                    <button onClick={onDueMedsSnooze} style={{ padding: "6px 14px", borderRadius: 999, border: "1px solid rgba(255,255,255,.6)", background: "transparent", color: "#FFFFFF", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Snooze 30 min</button>
                    <button onClick={onDueMedsSkip} style={{ padding: "6px 14px", borderRadius: 999, border: "1px solid rgba(255,255,255,.6)", background: "transparent", color: "#FFFFFF", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Cancel</button>
                  </div>
                </div>
                {/* Dismiss-only close — deliberately distinct from Take/
                    Snooze/Cancel above: those all change real medication
                    data, this just hides the banner for now without
                    touching anything, for "I saw it, I'll deal with it
                    myself later" without being forced to pick one of the
                    three real actions just to get it off screen. Reappears
                    on the next real check (visibilitychange, the 60s poll,
                    or a fresh notification) since it's not a persisted
                    dismissal, just local UI state.
                    CHANGED 15 Sep 2026 — real report: this gave zero
                    feedback, so tapping it could easily read as "I've
                    cancelled/handled this dose" when nothing was actually
                    recorded — it just silently comes back later with no
                    warning it was ever temporary. Added the same toast
                    confirmation Take/Snooze/Cancel already show, reusing
                    the exact wording pattern, so the "this isn't done,
                    just hidden" fact is stated plainly rather than left
                    to be inferred. Applied to all four due-state banners'
                    own X (medications/refill/testing/clinic visit) for
                    the same reason, not just this one. */}
                <X size={18} color="rgba(255,255,255,.85)" style={{ cursor: "pointer", flexShrink: 0, alignSelf: "flex-start" }} onClick={() => dismissReminder(REMINDER_KIND.MEDS, medsSignature, "Hidden for now — still due. It'll be back when you next open the app.")} aria-label="Dismiss due medications banner" />
                <button onClick={() => setPendingAcknowledge({ kind: REMINDER_KIND.MEDS, signature: medsSignature, title: dueMeds.length === 1 ? dueMeds[0].name : `${dueMeds.length} medications` })} style={{ padding: "4px 10px", borderRadius: 999, border: "1px solid rgba(255,255,255,.45)", background: "transparent", color: "#FFFFFF", fontSize: 11, fontWeight: 600, cursor: "pointer", flexShrink: 0, alignSelf: "flex-start" }} aria-label={`Stop reminding me about ${dueMeds.length === 1 ? dueMeds[0].name : `${dueMeds.length} medications`}`}>Don't remind</button>
              </div>
            </div>
          )}

          {/* ADDED — real ask: Refill parity. "Requested" mirrors
              Medication Dashboard's own existing one-tap markRequested()
              — see handleMarkRefillRequested's own comment.
              CHANGED 30 Nov 2026 — real ask: a fuller action set
              (Requested/Snooze 2h/Snooze 1 day/Snooze 3 days/Cancel) for repeating
              (daily/custom) medications, scoped via `ids` so it never
              touches a PRN medication due at the same time — which
              keeps the original, simpler set (Requested/one Snooze)
              instead. A mixed banner (both kinds due at once) shows
              both action rows, each acting only on its own group. */}

            {/* ADDED 29 Sep 2026 (t013) — the SECOND STAGE, and deliberately a
                separate, quieter line rather than another red banner. Marking a
                refill "requested" filters it out of `refillDue` entirely, so an
                ordered-but-uncollected item otherwise vanishes from Home
                completely. This shows, it does not nag: no notification is
                scheduled, and the line clears itself the moment a refill is
                logged. Re-adding a timer here would be the same unsourced
                constant the medication lockout fell into before the NHS figures
                were found. */}
            {refillAwaitingVisible && (
              <div style={{ background: ACCENTS.medication, borderTop: "1px solid rgba(255,255,255,.25)" }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "10px 16px" }}>
                <Clock size={18} color="rgba(255,255,255,.9)" style={{ flexShrink: 0, marginTop: 1 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,.95)" }}>
                    {refillAwaiting.length === 1
                      ? `${refillAwaiting[0].name} — refill requested, not collected yet`
                      : `${refillAwaiting.length} refills requested, not collected yet`}
                  </div>
                  <div style={{ display: "flex", gap: 8, marginTop: 4, flexWrap: "wrap" }}>
                    <button
                      onClick={async () => {
                        const r = await handleMarkRefillCollected(refillAwaiting.map((m) => m.id));
                        showNotifToast(r.medications.length === 1
                          ? `Marked ${r.medications[0]} as collected`
                          : `Marked ${r.medications.length} refills as collected`);
                        checkDueMeds();
                      }}
                      aria-label="Mark refill as collected"
                      style={{ background: "rgba(255,255,255,.18)", border: "1px solid rgba(255,255,255,.45)", color: "#FFFFFF", padding: "3px 10px", borderRadius: 999, fontSize: 11, fontWeight: 600, cursor: "pointer" }}
                    >
                      Mark collected
                    </button>
                    <button
                      onClick={async () => {
                        const r = await handleUndoRefillRequest(refillAwaiting.map((m) => m.id));
                        showNotifToast(r.medications.length === 1
                          ? `Reopened ${r.medications[0]} — it will remind you again`
                          : `Reopened ${r.medications.length} refills`);
                        checkDueMeds();
                      }}
                      aria-label="Undo: these refills were not ordered after all"
                      style={{ background: "none", border: "none", padding: "3px 0", color: "#FFFFFF", textDecoration: "underline", fontSize: 11, cursor: "pointer" }}
                    >
                      I didn&apos;t order these
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => dismissReminder(REMINDER_KIND.REFILL, refillAwaitingSignature, "Hidden for now — this refill is still requested, not collected. It'll show again when you next open the app.")}
                  aria-label="Dismiss requested refill status for now"
                  title="Hide for now"
                  style={{ display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, margin: -4, padding: 4, border: "none", background: "transparent", color: "rgba(255,255,255,.9)", cursor: "pointer" }}
                >
                  <X size={18} />
                </button>
              </div>
              </div>
            )}

          {isBannerVisible(suppressState(REMINDER_KIND.REFILL, refillDue.length, refillSignature)) && (() => {
            const repeatingRefillDue = refillDue.filter((m) => m.usagePattern !== "prn");
            const prnRefillDue = refillDue.filter((m) => m.usagePattern === "prn");
            return (
            <div style={{ background: ACCENTS.medication, borderTop: "1px solid rgba(255,255,255,.25)" }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "12px 16px" }}>
                <Pill size={20} color="#FFFFFF" style={{ flexShrink: 0, marginTop: 1 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: TYPE.control.fontSize, fontWeight: 700, color: "#FFFFFF" }}>
                    {refillDue.length === 1 ? `${refillDue[0].name} — refill needed` : `${refillDue.length} medications need a refill`}
                  </div>
                  {refillDue.length > 1 && (
                    <ul style={{ margin: "4px 0 0", padding: "0 0 0 18px", fontSize: 12, fontWeight: 500, color: "rgba(255,255,255,.92)" }}>
                      {refillDue.map((m) => <li key={m.id}>{m.name}</li>)}
                    </ul>
                  )}
                  {repeatingRefillDue.length > 0 && (
                    <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                      <button onClick={() => onRefillRequested(repeatingRefillDue.map((m) => m.id))} style={{ padding: "6px 14px", borderRadius: 999, border: "none", background: "#FFFFFF", color: ACCENTS.medication, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Requested</button>
                      <button onClick={() => onRefillSnooze(120, repeatingRefillDue.map((m) => m.id))} style={{ padding: "6px 14px", borderRadius: 999, border: "1px solid rgba(255,255,255,.6)", background: "transparent", color: "#FFFFFF", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Snooze 2h</button>
                      <button onClick={() => onRefillSnooze(1440, repeatingRefillDue.map((m) => m.id))} style={{ padding: "6px 14px", borderRadius: 999, border: "1px solid rgba(255,255,255,.6)", background: "transparent", color: "#FFFFFF", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Snooze 1 day</button>
                      <button onClick={() => onRefillSnooze(4320, repeatingRefillDue.map((m) => m.id))} style={{ padding: "6px 14px", borderRadius: 999, border: "1px solid rgba(255,255,255,.6)", background: "transparent", color: "#FFFFFF", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Snooze 3 days</button>
                      <button onClick={() => onRefillCancel(repeatingRefillDue.map((m) => m.id))} style={{ padding: "6px 14px", borderRadius: 999, border: "1px solid rgba(255,255,255,.6)", background: "transparent", color: "#FFFFFF", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Cancel</button>
                    </div>
                  )}
                  {prnRefillDue.length > 0 && (
                    <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                      <button onClick={() => onRefillRequested(prnRefillDue.map((m) => m.id))} style={{ padding: "6px 14px", borderRadius: 999, border: "none", background: "#FFFFFF", color: ACCENTS.medication, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Requested</button>
                      <button onClick={() => onRefillSnooze(4320, prnRefillDue.map((m) => m.id))} style={{ padding: "6px 14px", borderRadius: 999, border: "1px solid rgba(255,255,255,.6)", background: "transparent", color: "#FFFFFF", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Snooze 3 days</button>
                    </div>
                  )}
                </div>
                <X size={18} color="rgba(255,255,255,.85)" style={{ cursor: "pointer", flexShrink: 0, alignSelf: "flex-start" }} onClick={() => dismissReminder(REMINDER_KIND.REFILL, refillSignature, "Hidden for now — still needs a refill. It'll be back when you next open the app.")} aria-label="Dismiss refill banner" />
                <button onClick={() => setPendingAcknowledge({ kind: REMINDER_KIND.REFILL, signature: refillSignature, title: refillDue.length === 1 ? refillDue[0].name : `${refillDue.length} medications` })} style={{ padding: "4px 10px", borderRadius: 999, border: "1px solid rgba(255,255,255,.45)", background: "transparent", color: "#FFFFFF", fontSize: 11, fontWeight: 600, cursor: "pointer", flexShrink: 0, alignSelf: "flex-start" }} aria-label={`Stop reminding me about ${refillDue.length === 1 ? refillDue[0].name : `${refillDue.length} refill reminders`}`}>Don't remind</button>
              </div>
            </div>
            );
          })()}

          {/* ADDED — real ask: Testing parity. No one-tap "done" action
              — logging a real test needs a real result form, see
              onTestingLogTest's own comment above. */}
          {isBannerVisible(suppressState(REMINDER_KIND.TESTING, testingDue?.due ? 1 : 0, testingSignature)) && (
            <div style={{ background: ACCENTS.healthcare, borderTop: "1px solid rgba(255,255,255,.25)" }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "12px 16px" }}>
                <TestTube size={20} color="#FFFFFF" style={{ flexShrink: 0, marginTop: 1 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: TYPE.control.fontSize, fontWeight: 700, color: "#FFFFFF" }}>Testing due</div>
                  <div style={{ fontSize: 12, fontWeight: 500, color: "rgba(255,255,255,.92)", marginTop: 2 }}>Routine retest suggested around now</div>
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <button onClick={onTestingLogTest} style={{ padding: "6px 14px", borderRadius: 999, border: "none", background: "#FFFFFF", color: ACCENTS.healthcare, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Log a test</button>
                    <button onClick={onTestingSnooze} style={{ padding: "6px 14px", borderRadius: 999, border: "1px solid rgba(255,255,255,.6)", background: "transparent", color: "#FFFFFF", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Snooze 30 min</button>
                  </div>
                </div>
                <X size={18} color="rgba(255,255,255,.85)" style={{ cursor: "pointer", flexShrink: 0, alignSelf: "flex-start" }} onClick={() => dismissReminder(REMINDER_KIND.TESTING, testingSignature, "Hidden for now — still due. It'll be back when you next open the app.")} aria-label="Dismiss testing banner" />
                <button onClick={() => setPendingAcknowledge({ kind: REMINDER_KIND.TESTING, signature: testingSignature, title: "testing" })} style={{ padding: "4px 10px", borderRadius: 999, border: "1px solid rgba(255,255,255,.45)", background: "transparent", color: "#FFFFFF", fontSize: 11, fontWeight: 600, cursor: "pointer", flexShrink: 0, alignSelf: "flex-start" }} aria-label="Stop reminding me about testing">Don't remind</button>
              </div>
            </div>
          )}

          {/* ADDED — real ask: Clinic visit parity. No one-tap "done"
              action — nothing to confirm ahead of the visit itself, see
              onClinicVisitView's own comment above. */}
          {isBannerVisible(suppressState(REMINDER_KIND.CLINIC_VISIT, clinicVisitDue?.due ? 1 : 0, clinicVisitSignature)) && (
            <div style={{ background: ACCENTS.healthcare, borderTop: "1px solid rgba(255,255,255,.25)" }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "12px 16px" }}>
                <Hospital size={20} color="#FFFFFF" style={{ flexShrink: 0, marginTop: 1 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: TYPE.control.fontSize, fontWeight: 700, color: "#FFFFFF" }}>
                    {clinicVisitDue.visit?.title || "Appointment"} — coming up
                  </div>
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <button onClick={onClinicVisitView} style={{ padding: "6px 14px", borderRadius: 999, border: "none", background: "#FFFFFF", color: ACCENTS.healthcare, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>View appointment</button>
                    <button onClick={onClinicVisitSnooze} style={{ padding: "6px 14px", borderRadius: 999, border: "1px solid rgba(255,255,255,.6)", background: "transparent", color: "#FFFFFF", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Snooze 30 min</button>
                  </div>
                </div>
                <X size={18} color="rgba(255,255,255,.85)" style={{ cursor: "pointer", flexShrink: 0, alignSelf: "flex-start" }} onClick={() => dismissReminder(REMINDER_KIND.CLINIC_VISIT, clinicVisitSignature, "Hidden for now — still coming up. It'll be back when you next open the app.")} aria-label="Dismiss clinic visit banner" />
                <button onClick={() => setPendingAcknowledge({ kind: REMINDER_KIND.CLINIC_VISIT, signature: clinicVisitSignature, title: clinicVisitDue?.visit?.title || "your appointment" })} style={{ padding: "4px 10px", borderRadius: 999, border: "1px solid rgba(255,255,255,.45)", background: "transparent", color: "#FFFFFF", fontSize: 11, fontWeight: 600, cursor: "pointer", flexShrink: 0, alignSelf: "flex-start" }} aria-label={`Stop reminding me about ${clinicVisitDue?.visit?.title || "your appointment"}`}>Don't remind</button>
              </div>
            </div>
          )}

          {/* ADDED 16 Sep 2026 — real gap found auditing notifications:
              Vaccinations had no in-app due-state banner at all, unlike
              every other real reminder type. No one-tap "done" action
              — see onVaccinationView's own comment above. */}
          {isBannerVisible(suppressState(REMINDER_KIND.VACCINATION, vaccinationDue?.due ? 1 : 0, vaccinationSignature)) && (
            <div style={{ background: ACCENTS.healthcare, borderTop: "1px solid rgba(255,255,255,.25)" }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "12px 16px" }}>
                <Syringe size={20} color="#FFFFFF" style={{ flexShrink: 0, marginTop: 1 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: TYPE.control.fontSize, fontWeight: 700, color: "#FFFFFF" }}>
                    {vaccinationDue.vaccination?.vaccine || vaccinationDue.vaccination?.title || "Vaccination"} — due
                  </div>
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <button onClick={onVaccinationView} style={{ padding: "6px 14px", borderRadius: 999, border: "none", background: "#FFFFFF", color: ACCENTS.healthcare, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>View</button>
                    <button onClick={onVaccinationSnooze} style={{ padding: "6px 14px", borderRadius: 999, border: "1px solid rgba(255,255,255,.6)", background: "transparent", color: "#FFFFFF", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Snooze 30 min</button>
                  </div>
                </div>
                <X size={18} color="rgba(255,255,255,.85)" style={{ cursor: "pointer", flexShrink: 0, alignSelf: "flex-start" }} onClick={() => dismissReminder(REMINDER_KIND.VACCINATION, vaccinationSignature, "Hidden for now — still due. It'll be back when you next open the app.")} aria-label="Dismiss vaccination banner" />
                <button onClick={() => setPendingAcknowledge({ kind: REMINDER_KIND.VACCINATION, signature: vaccinationSignature, title: vaccinationDue?.vaccination?.title || vaccinationDue?.vaccination?.vaccine || "vaccination" })} style={{ padding: "4px 10px", borderRadius: 999, border: "1px solid rgba(255,255,255,.45)", background: "transparent", color: "#FFFFFF", fontSize: 11, fontWeight: 600, cursor: "pointer", flexShrink: 0, alignSelf: "flex-start" }} aria-label={`Stop reminding me about ${vaccinationDue?.vaccination?.title || vaccinationDue?.vaccination?.vaccine || "vaccination"}`}>Don't remind</button>
              </div>
            </div>
          )}
        </div>
        </div>
      )}

      {notifToast && (
        <div style={{ position: "fixed", bottom: "calc(90px + env(safe-area-inset-bottom))", left: "50%", transform: "translateX(-50%)", background: "#1B1B1F", color: "#FFFFFF", padding: "10px 18px", borderRadius: 999, fontSize: TYPE.control.fontSize, fontWeight: 600, boxShadow: "0 8px 24px rgba(0,0,0,.25)", zIndex: 300, whiteSpace: "nowrap", maxWidth: "90vw", overflow: "hidden", textOverflow: "ellipsis", fontFamily: FONT_FAMILY }}>
          {notifToast}
        </div>
      )}

      {/* ADDED 3 Sep 2026 — real ask: a service-worker update prompt —
          see swUpdateAvailable's own declaration above for the full
          reasoning. Bottom placement (not top, unlike the due-meds
          banner): this is a much lower-urgency, infrequent notice, and
          keeping it off the top avoids any stacking fight with that
          banner on the rare occasion both are true at once. Persistent
          until acted on or dismissed — unlike notifToast, this
          shouldn't silently vanish after a few seconds; missing it
          just means running stale code a while longer.
          CHANGED 3 Sep 2026 — real bug found live-testing: this shared
          the EXACT same bottom offset as notifToast (and the older
          backExitToast) below — sitting at literally the same position
          as either would fully overlap it if both happened to be
          visible at once (a genuine possibility: a notification action
          toast firing while an update is pending). Bumped 60px higher
          so the two stack instead of collide. */}
      {swUpdateAvailable && (
        // ADDED — same region-landmark gap as the due-reminders stack
        // above; role="status" (not "region") since notifToast right
        // above already uses that role for the same "persistent,
        // non-urgent notice" shape.
        // CHANGED 17 Nov 2026 — real bug (CI smoke flow 21 + beta finding M3):
        // at bottom:76px this banner's Backup/Refresh buttons (pointerEvents:auto)
        // sat directly ON TOP of every module's floating "+" FAB (FAB occupies
        // ~90-146px above the bottom), so taps/Playwright clicks on Add encounter
        // were intercepted and timed out. Raised to 150px so the banner clears
        // the FAB. Still above notifToast (90px) and the nav, so the three bottom
        // overlays stack rather than collide.
        <div role="status" style={{ position: "fixed", bottom: "calc(150px + env(safe-area-inset-bottom))", left: 16, right: 16, display: "flex", alignItems: "center", gap: 10, background: "#1B1B1F", color: "#FFFFFF", padding: "10px 14px", borderRadius: RADIUS.md, boxShadow: "0 8px 24px rgba(0,0,0,.25)", zIndex: 300, fontFamily: FONT_FAMILY, pointerEvents: "none" }}>
          <span style={{ fontSize: 12, fontWeight: 600, flex: 1 }}>A new version is ready. Back up your data first, then refresh.</span>
          {/* FIXED — real accessibility finding (10 Sep 2026, automated
              axe-core scan): ACCENTS.healthcare (#09582E, a dark green)
              on this banner's own #1B1B1F background gave a 2:1 contrast
              ratio, well under the 4.5:1 WCAG AA minimum for text this
              size — a real, user-facing legibility bug for everyone, not
              only screen-reader users, since the module-accent colour
              was picked without ever being checked against this specific
              dark banner. White (matching the banner's own body text,
              already proven legible at 17:1) plus an underline (the same
              text-link pattern already used for AppLockScreen's own
              "Back to PIN entry" link) distinguishes it as the tappable
              action without needing a new colour. */}
          <button onClick={() => setSettingsScreen("settings")} aria-label="Export backup" style={{ fontSize: 12, fontWeight: 700, color: "#FFFFFF", textDecoration: "underline", cursor: "pointer", flexShrink: 0, background: "transparent", border: "none", padding: "4px 6px", fontFamily: "inherit", pointerEvents: "auto" }}>Backup</button>
          <button onClick={() => { sessionStorage.setItem("shos-sw-reloaded", "1"); window.location.reload(); }} aria-label="Refresh page" style={{ fontSize: 12, fontWeight: 700, color: "#FFFFFF", textDecoration: "underline", cursor: "pointer", flexShrink: 0, background: "transparent", border: "none", padding: "4px 6px", fontFamily: "inherit", pointerEvents: "auto" }}>Refresh</button>
          {/* "Download APK" removed: this banner only ever renders on web/PWA
              (all three triggers return early on native), where the build
              auto-updates — an APK link is irrelevant here. */}
          <X size={20} color="rgba(255,255,255,.7)" style={{ cursor: "pointer", flexShrink: 0, padding: 4, pointerEvents: "auto" }} onClick={dismissUpdateNotice} aria-label="Dismiss update notice" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); dismissUpdateNotice(); } }} />
        </div>
      )}

      {/* ADDED — real device bug: every screen's own header (back
          chevron, title, menu) was rendering right at the very top of
          the viewport, which now genuinely sits behind the system
          status bar (clock/signal/battery) once the WebView draws
          edge-to-edge — same root cause as the nav bar's own fix
          above. env(safe-area-inset-top) is the live value the OS
          reports for that overlap (0 where there's none, so this is a
          no-op on any device/browser that isn't drawing edge-to-edge). */}
      {/* FIXED — real accessibility finding (10 Sep 2026, automated
          axe-core scan): "landmark-one-main" — the app's own real
          screen content had never been inside a <main> landmark
          anywhere, on any screen, making it harder for screen-reader
          users to jump straight to the actual content and skip the
          nav chrome around it. This is the one container that's
          genuinely always "the real screen" regardless of which tab
          is active, so it's the correct, single place for the
          landmark — no layout change, `<main>`'s own default display
          matches the `<div>` it replaces. */}
      <main style={{ flex: 1, overflowY: "auto", paddingTop: `calc(env(safe-area-inset-top) + ${topBannerTotal}px)`, paddingBottom: "env(safe-area-inset-bottom)" }}>
        {active === "home" ? (
          <HomeScreen demoSession={tourStep?.demoSession === true} onQuickAdd={handleQuickAdd} onOpenSettings={() => setSettingsScreen("settings")} onOpenSearch={() => setShowSearch(true)} onNavigateToRecord={navigateToRecord} onQuickAddWithPrefill={handleQuickAddWithPrefill} onOpenCalendar={openSettingsToCalendar} onOpenGlossary={openSettingsToGlossary} registerModuleBackHandler={registerModuleBackHandler} onLockNow={() => setLocked(true)} onQuickExit={handleQuickExit}
            markClinicCardReturn={markClinicCardReturn} openClinicCardOnMount={clinicCardReturnTab === "home"} onConsumedClinicCardReopen={() => setClinicCardReturnTab(null)} />
        ) : ActiveModule ? (
          <Suspense fallback={<SkeletonList T={{ surfaceVariant: darkMode ? DARK.surfaceVariant : NEUTRAL.surfaceVariant }} reducedMotion={reducedMotion} rows={6} />}>
            <ActiveModule key={`${active}-${navResetCount}`} openAddOnMount={quickAdd} onConsumedQuickAdd={() => { setQuickAdd(false); setQuickAddTarget(null); }} quickAddTarget={quickAddTarget}
              openRecordId={pendingOpenRecordId} onConsumedRecordOpen={() => setPendingOpenRecordId(null)} onNavigateToRecord={navigateToRecord}
              prefillData={pendingPrefillData} onConsumedPrefill={() => setPendingPrefillData(null)} onQuickAddWithPrefill={handleQuickAddWithPrefill}
              onOpenSettings={() => setSettingsScreen("settings")} onOpenPrivacySettings={openSettingsToPrivacy} onOpenGlossary={openSettingsToGlossary} onOpenCalendar={openSettingsToCalendar} registerModuleBackHandler={registerModuleBackHandler}
              onQuickExit={handleQuickExit}
              markClinicCardReturn={markClinicCardReturn} openClinicCardOnMount={clinicCardReturnTab === "healthcare"} onConsumedClinicCardReopen={() => setClinicCardReturnTab(null)}
              openClinicCardOnDeepLink={pendingOpenClinicCard} onConsumedClinicCardDeepLink={() => setPendingOpenClinicCard(false)} />
          </Suspense>
        ) : (
          <div style={{ padding: 40, textAlign: "center", color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, fontFamily: FONT_FAMILY }}>
            <activeTab.icon size={32} color={darkMode ? DARK.textDisabled : NEUTRAL.textDisabled} style={{ marginBottom: 12 }} />
            <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>{activeTab.label} isn't built yet</div>
            <div style={{ fontSize: TYPE.control.fontSize }}>Needs Testing, Vaccination, and Clinic Visits to exist first.</div>
          </div>
        )}
      </main>

      {/* FIXED — real device bug: the phone's own system nav bar
          (gesture bar / 3-button bar) started hovering over/covering
          this bar the moment index.html's viewport gained
          viewport-fit=cover (added for iOS PWA install support) — that
          meta tag opts the WebView into true edge-to-edge layout, so
          content now genuinely extends behind the system nav bar on
          Android too, not just under the status bar on iOS. This bar's
          own bottom padding was a fixed 14px with no allowance for
          that inset, so the system bar's real height landed on top of
          the last ~14-40px of it instead of below it. env(safe-area-
          inset-bottom) is the standard, live value the OS itself
          reports for exactly this gap (0 on a device/browser where the
          system nav bar doesn't overlay content at all, so this is a
          no-op there — not Android-only special-casing). */}
      {/* ADDED — real accessibility gap found via a screen-reader-quality
          pass (axe's own "region" rule flagged these 4 tab labels as
          outside any landmark; digging into why revealed a bigger issue
          — none of the 5 tabs, Home included, had a tabIndex or keydown
          handler at all, so the app's entire primary navigation was
          unreachable by keyboard/screen-reader alike, not just
          missing a landmark). role="navigation"+aria-label closes the
          landmark gap; each tab below gets tabIndex/onKeyDown/
          aria-current to actually be operable, not just labeled. */}
      <div role="navigation" aria-label="Main navigation" style={{ background: darkMode ? DARK.surface : NEUTRAL.surface, borderTop: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border), display: "flex", justifyContent: "space-around", alignItems: "flex-end", padding: "10px 0 calc(7px + env(safe-area-inset-bottom))", zIndex: 10, fontFamily: FONT_FAMILY, flexShrink: 0 }}>
        {getOrderedTabs(tabOrder).map((tab) => {
          const isActive = tab.key === active;
          const isBuilt = tab.component !== null || tab.key === "home";
          const Icon = tab.icon;
          // ADDED 28 Sep 2026 (Phase 3) — the passive "still outstanding"
          // dot for a reminder the user has acknowledged. Derived, never a
          // remembered flag, so taking the dose clears it - the only thing
          // that should.
          //
          // Deliberately NOT its own tap target. The standing rule here is
          // that icon-only UI gets a tap-to-reveal explanation, but this dot
          // sits INSIDE a tab that is already role="button", and a focusable
          // control nested inside another is the exact `nested-interactive`
          // violation already found and fixed on Contacts' card. So the dot
          // is aria-hidden and the information is carried by the tab's own
          // accessible name instead, with a one-time visible explanation
          // below - see the effect that announces it. That satisfies the rule's
          // intent (a dot must not be unexplained) without reintroducing the
          // violation.
          const unacknowledgedHere = outstandingAcknowledged.filter((k) => k === tab.key).length;
          // FIXED 28 Sep 2026 (Phase 3) - the dot's explanation used to be
          // BAKED INTO the tab's accessible name, which broke the smoke
          // suite's `nav()` helper: it matches tabs by exact name, and it
          // FAILS OPEN, so the moment a dot appeared every nav-based flow
          // silently stopped navigating and still reported green. That is the
          // same "a gate measured nothing and looked green" failure this
          // project has now hit four times, and I built the fourth.
          //
          // The fix is to use the name for what a name is for and put
          // supplementary status in `aria-describedby` - the standard way to
          // say more about a control without changing what it is called. The
          // accessible name is now unconditionally `tab.label`, so an exact
          // match holds whether or not a dot is showing.
          const unackDescId = `tab-unack-${tab.key}`;
          // The dot itself is aria-hidden, because the tab is already
          // role="button" and a focusable control inside one is the
          // `nested-interactive` violation already found and fixed once on
          // Contacts' card. The information is in the description instead.
          const UnackDot = unacknowledgedHere ? (
            <>
              <span aria-hidden="true" style={{ position: "absolute", top: -2, right: -4, width: 10, height: 10, borderRadius: 999, background: ACTION.gold, border: `2px solid ${darkMode ? DARK.surface : NEUTRAL.surface}` }} />
              {/* Visually hidden, but real content - the same pattern the
                  aria-live regions in this app already use. A dot with no
                  explanation anywhere is what the icon-only-UI rule exists to
                  prevent, and the rule's usual tap-to-reveal affordance is not
                  available inside a button. */}
              <span id={unackDescId} style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0,0,0,0)", whiteSpace: "nowrap" }}>
                {unacknowledgedHere} reminder{unacknowledgedHere > 1 ? "s" : ""} you've stopped being reminded about, still outstanding
              </span>
            </>
          ) : null;
          // ADDED 19 Aug 2026 — Home gets a raised, circular, always-
          // filled treatment (the user's ask: "circle/bump as centred"),
          // distinct from the other four flat tabs.
          if (tab.key === "home") {
            return (
              <div key={tab.key} data-tour="tab-home" role="button" aria-label={tab.label} aria-describedby={unacknowledgedHere ? unackDescId : undefined} aria-current={isActive ? "page" : undefined} tabIndex={0}
                onClick={() => { selectTab(tab.key); }}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectTab(tab.key); } }}
                onMouseDown={startHomeLongPress} onMouseUp={cancelHomeLongPress} onMouseLeave={cancelHomeLongPress}
                onTouchStart={startHomeLongPress} onTouchEnd={cancelHomeLongPress}
                style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, cursor: "pointer", marginTop: -18 }}>
                <div style={{ position: "relative", width: 48, height: 48, borderRadius: 999, background: resolveTabAccent(tab, darkMode), display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 3px 10px rgba(0,0,0,.25)", border: `3px solid ${darkMode ? DARK.surface : NEUTRAL.surface}` }}>
                  <Icon size={22} color="#FFFFFF" weight="bold" />
                  {UnackDot}
                </div>
              </div>
            );
          }
          {/* CHANGED 26 Aug 2026 — real ask: the whole tab block fills
              with the module's colour when active (icon+label together,
              white on top), not a circle/tint behind just the icon.
              Home is explicitly excluded — stays the raised circle
              treatment above, unchanged. */}
          return (
            <div key={tab.key} data-tour={`tab-${tab.key}`} role="button" aria-label={tab.label} aria-describedby={unacknowledgedHere ? unackDescId : undefined} aria-current={isActive ? "page" : undefined} tabIndex={0}
              onClick={() => { selectTab(tab.key); }}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectTab(tab.key); } }}
              style={{ display: "flex", flexDirection: "column", alignItems: "center", cursor: "pointer", opacity: isBuilt ? 1 : 0.45 }}>
              <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: 2, padding: "6px 14px", borderRadius: RADIUS.md, background: isActive ? resolveTabAccent(tab, darkMode) : "transparent" }}>
                {/* FIXED — real device bug: Phosphor's "fill" weight for
                    the Encounter tab's own Pulse icon isn't just a
                    bolder line like every other icon's fill weight —
                    it's a whole rounded-square badge shape with the
                    pulse line cut out of it (confirmed in the icon's
                    own SVG path data), stacking on top of this div's
                    own selected-state background and reading as a
                    second, slightly differently-sized box. Every other
                    tab's icon genuinely just gets bolder in fill
                    weight, so only this one tab is excluded — it stays
                    on "regular" (same glyph, same size/position as
                    deselected) even when active, just recoloured white
                    like the others. */}
                {/* CHANGED — real ask: the unselected icons now carry their
                    module's own key colour (Encounters pink, Contacts orange,
                    Healthcare green, Medication blue) instead of a shared
                    grey/white. Selecting a tab still fills its block with that
                    same colour and turns the icon white on top, so the colour
                    is a constant identity cue and the fill is the state cue.
                    Home is excluded above and keeps its raised circle. */}
                <Icon size={22} color={isActive ? "#FFFFFF" : resolveTabAccent(tab, darkMode)} weight={isActive && tab.key !== "activity" ? "fill" : "regular"} />
                {UnackDot}
                <span style={{ fontSize: 10, color: isActive ? "#FFFFFF" : (darkMode ? DARK.textDisabled : NEUTRAL.textDisabled), fontWeight: isActive ? 600 : 400 }}>{tab.label}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* ADDED 28 Sep 2026 (Phase 2b) — the "back to search results"
          affordance, and the PRIMARY way back rather than the hardware
          back button.

          It has to exist as its own visible control, not just as back-
          button behaviour, for one concrete reason: this app ships a web/
          PWA build as well as the APK, and on web there is no hardware back
          button and no right-swipe. Wiring search return into goBackOneLevel
          alone would make the feature invisible on one of the two platforms
          it ships to. It is also the only path that works while a module has
          an internal screen still open, since the module's own back handler
          (correctly) outranks the return in that chain.

          Rendered here, in App.jsx, rather than threaded into each module:
          a record can be opened from a search result in 11 different
          modules, and one fixed element covers all of them and cannot drift
          out of sync with a per-module copy. It is deliberately suppressed
          over any other overlay — see shouldOfferSearchReturn's own
          comment — because the record it refers to would be behind that
          overlay, so the button would offer a destination the user cannot
          see they are returning to.

          Left-aligned and pill-shaped rather than centred, so it cannot
          collide with the "press back again to exit" toast below, which
          occupies the same vertical band and is centred. They cannot both
          be showing in practice (a back press here is consumed by the
          return, never falling through to the exit toast), but overlapping
          chrome is worth designing out rather than reasoning about. */}
      {shouldOfferSearchReturn({
        searchReturn,
        showSearch,
        settingsScreen: settingsScreen !== null,
        showTour,
        showAppLockPrompt,
        showImportModeDialog,
        pendingEncryptedEnvelope,
      }) && (
        <div role="button" tabIndex={0}
          aria-label={`Back to search results for "${searchReturn.query}"`}
          onClick={returnToSearchResults}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); returnToSearchResults(); } }}
          style={{ position: "fixed", bottom: "calc(90px + env(safe-area-inset-bottom))", left: 16,
            maxWidth: "calc(100% - 32px)", display: "flex", alignItems: "center", gap: 8,
            background: darkMode ? DARK.surface : NEUTRAL.surface, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary,
            border: `1px solid ${darkMode ? DARK.border : NEUTRAL.border}`, borderRadius: 999,
            padding: "9px 16px", boxShadow: "0 4px 16px rgba(0,0,0,.14)", zIndex: 100,
            fontFamily: FONT_FAMILY, fontSize: TYPE.control.fontSize, fontWeight: 600, cursor: "pointer" }}>
          <ChevronLeft size={15} weight="bold" style={{ flexShrink: 0 }} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            Back to search results
          </span>
        </div>
      )}

      {/* ADDED 28 Sep 2026 (Phase 3) — the "don't remind me about this"
          sheet. A sheet rather than a second icon because this is a decision
          with a scope attached, and an unlabelled icon next to a plain X is
          exactly how someone silences a medication reminder by accident.

          The copy is doing real work here and is deliberately explicit about
          two things a user could otherwise get wrong: acknowledging does NOT
          mean the item is done, and the device option is not as absolute as it
          sounds. See ACK_SCOPE's own comment - this app schedules one
          notification per reminder type, so "on my device" means "stop
          re-scheduling this while it stays the same", not "never mention this
          medication again". Overstating that would be the dangerous kind of
          reassuring. */}
      {pendingAcknowledge && (
        <AcknowledgeSheet
          darkMode={darkMode}
          pending={pendingAcknowledge}
          scopeDefault={acknowledgeScopeDefault}
          onConfirm={confirmAcknowledge}
          onClose={() => setPendingAcknowledge(null)}
        />
      )}

      {backExitToast && (
        // ADDED — real screen-reader-quality gap found the same pass:
        // a sighted user sees this toast appear, but nothing announced
        // it to a screen reader at all. role="status" is a live region
        // (polite by default) — it gets announced without stealing
        // focus, the correct semantics for a transient toast.
        <div role="status" style={{ position: "fixed", bottom: "calc(90px + env(safe-area-inset-bottom))", left: "50%", transform: "translateX(-50%)", background: "#1B1B1F", color: "#FFFFFF", padding: "10px 18px", borderRadius: 999, fontSize: TYPE.control.fontSize, fontWeight: 600, boxShadow: "0 8px 24px rgba(0,0,0,.25)", zIndex: 300 }}>
          Press back again to exit
        </div>
      )}

      {/* Settings and My Profile are now separate screens (not overlays),
          so they get their own scroll, back button, and recents masking.
          Rendered as full-screen replacements for the active tab content.
          Lazy-loaded with Suspense so first-open chunk fetch doesn't
          throw React #426 (found live 24 Sep 2026). */}
      <Suspense fallback={<div style={{ position: "fixed", inset: 0, zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center", background: darkMode ? DARK.bg : NEUTRAL.bg, color: darkMode ? DARK.textDisabled : NEUTRAL.textDisabled, fontFamily: FONT_FAMILY, fontSize: TYPE.control.fontSize }}>Loading...</div>}>
      {settingsScreen === "settings" && (
        <SettingsScreen
          // ADDED 16 Nov 2026 — the tour opens several DIFFERENT settings
          // sub-screens in one session. SettingsScreen reads `initialScreen`
          // only in its useState initialisers, so without this key the second
          // and third steps would stay on whichever sub-screen opened first.
          key={settingsInitialScreen || "settings"}
          isScreen
          onClose={() => { setSettingsScreen(null); setSettingsInitialScreen(null); }}
          onExport={exportBackup}
          onImportClick={handleImportClick}
          status={status}
          onNavigateToRecord={navigateToRecord}
          initialScreen={settingsInitialScreen}
          registerModuleBackHandler={registerModuleBackHandler}
          onStartTour={() => {
            selectTab("home"); setSettingsScreen(null); setSettingsInitialScreen(null); setShowTour(true);
          }}
          onNavigateToMyProfile={() => { setSettingsScreen("myprofile"); setSettingsInitialScreen(null); }}
        />
      )}
      {settingsScreen === "myprofile" && (
        <MyProfileModule
          onClose={() => { setSettingsScreen(null); }}
          registerModuleBackHandler={registerModuleBackHandler}
          onOpenGlossary={() => { setSettingsScreen("settings"); setSettingsInitialScreen("glossary"); }}
        />
      )}
      {showTour && <TourOverlay onDone={finishTour} onNavigate={selectTab} onStepChange={setTourStep} onOpenSettings={(screen) => { selectTab("home"); setSettingsScreen("settings"); setSettingsInitialScreen(screen || null); }} onCloseSettings={() => { setSettingsScreen(null); setSettingsInitialScreen(null); }} darkMode={darkMode} />}
      {showSearch && (
        // initialQuery/initialSortMode are the Phase 2b back-navigation
        // restore. They are read as useState initialisers, which is only
        // correct because this component is conditionally rendered: closing
        // the overlay unmounts it, so every open is a genuine fresh mount
        // and therefore always sees the current props. That coupling is the
        // reason this is a comment and not a resync effect — if this ever
        // stops being conditionally rendered, these two props go stale
        // silently and the screen reopens empty.
        <GlobalSearchScreen onClose={() => setShowSearch(false)} onNavigate={navigateToRecord}
          initialQuery={searchReturn?.query || ""} initialSortMode={searchReturn?.sortMode} />
      )}
      </Suspense>
      {/* ADDED 19 Aug 2026 — real ask: App Lock setup prompt. Renders
          as an overlay ON TOP of the real, already-interactive app
          underneath — never a full-screen replacement the way the
          actual lock gate above is. Every dismissal path leads
          straight back into the real app, immediately. */}
      {showAppLockPrompt && (
        <AppLockPrompt
          onDismiss={() => { setShowAppLockPrompt(false); if (pendingTourOffer) { setPendingTourOffer(false); setShowTour(true); } }}
          onDismissForever={async () => { await PrivacySettingsRepository.update({ appLockPromptDismissed: true }); setShowAppLockPrompt(false); if (pendingTourOffer) { setPendingTourOffer(false); setShowTour(true); } }}
          onOpenSettings={() => { setShowAppLockPrompt(false); setPendingTourOffer(false); setSettingsScreen("settings"); }}
        />
      )}
      {showImportModeDialog && (
        <div role="dialog" aria-label="Import backup" style={{ position: "fixed", inset: 0, paddingBottom: "env(safe-area-inset-bottom)", paddingTop: "env(safe-area-inset-top)", background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "flex-end", zIndex: 998 }} onClick={() => setShowImportModeDialog(false)}>
          <div style={{ background: darkMode ? DARK.surface : NEUTRAL.surface, width: "100%", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, fontFamily: FONT_FAMILY }} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 15, fontWeight: 700, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary, marginBottom: 8 }}>
              Import backup
            </div>
            <div style={{ fontSize: 12, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, marginBottom: 16, lineHeight: 1.5 }}>
              Replace All wipes every current record and loads only what's in the file — the way to clear out placeholder or old data with a real backup. Merge adds the file's records alongside what's already here, without removing anything.
            </div>
            <button onClick={() => startImport("replace")} style={{ width: "100%", padding: 14, borderRadius: 999, border: "none", background: ACTION.red, color: "#FFFFFF", fontWeight: 700, cursor: "pointer", marginBottom: 8 }}>
              Replace all data
            </button>
            <button onClick={() => startImport("merge")} style={{ width: "100%", padding: 14, borderRadius: 999, border: "none", background: ACCENTS.home, color: "#FFFFFF", fontWeight: 700, cursor: "pointer", marginBottom: 8 }}>
              Merge into existing data
            </button>
            <button onClick={() => setShowImportModeDialog(false)} style={{ width: "100%", padding: 12, borderRadius: 999, border: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border), background: "transparent", color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, fontWeight: 600, cursor: "pointer" }}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {/* ADDED — real ask: encrypted backup import. Only appears once
          inspectBackupFile() (see handleFileChosen above) has already
          determined the picked file is genuinely encrypted — a plain
          backup never reaches this, it restores immediately instead. */}
      {pendingEncryptedEnvelope && (
        <div role="dialog" aria-label="This backup is encrypted" style={{ position: "fixed", inset: 0, paddingBottom: "env(safe-area-inset-bottom)", paddingTop: "env(safe-area-inset-top)", background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "flex-end", zIndex: 998 }} onClick={() => { setPendingEncryptedEnvelope(null); setDecryptPassword(""); setDecryptError(""); }}>
          <div style={{ background: darkMode ? DARK.surface : NEUTRAL.surface, width: "100%", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, fontFamily: FONT_FAMILY }} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 15, fontWeight: 700, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary, marginBottom: 8 }}>
              This backup is encrypted
            </div>
            <div style={{ fontSize: 12, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, marginBottom: 16, lineHeight: 1.5 }}>
              Enter the password it was encrypted with — {importMode === "merge" ? "its records will be merged into what's already here" : "it will replace all current data"}.
            </div>
            <input value={decryptPassword} onChange={(e) => { setDecryptPassword(e.target.value); setDecryptError(""); }} type="password" autoFocus placeholder="Password"
              onKeyDown={(e) => { if (e.key === "Enter") attemptDecryptImport(); }}
              style={{ width: "100%", padding: "12px 14px", borderRadius: 8, border: `1px solid ${darkMode ? DARK.border : NEUTRAL.border}`, fontSize: 14, marginBottom: 8, boxSizing: "border-box" }} />
            {decryptError && <div style={{ fontSize: 12, color: ACTION.red, marginBottom: 12 }}>{decryptError}</div>}
            <button onClick={attemptDecryptImport} disabled={!decryptPassword} style={{ width: "100%", padding: 14, borderRadius: 999, border: "none", background: decryptPassword ? ACCENTS.home : "#656568", color: "#FFFFFF", fontWeight: 700, cursor: decryptPassword ? "pointer" : "default", marginBottom: 8 }}>
              Decrypt and import
            </button>
            <button onClick={() => { setPendingEncryptedEnvelope(null); setDecryptPassword(""); setDecryptError(""); }} style={{ width: "100%", padding: 12, borderRadius: 999, border: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border), background: "transparent", color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, fontWeight: 600, cursor: "pointer" }}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
