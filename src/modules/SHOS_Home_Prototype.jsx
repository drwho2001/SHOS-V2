import { useDarkModePreference } from "../calculations/darkModePreference";
import { useTranslation } from "../i18n/index.js";
import { FONT_FAMILY, NEUTRAL_DARK as DARK } from "../calculations/designTokens";
import { useReducedMotion } from "../calculations/useReducedMotion";
// ADDED 9 Oct 2026 (t052) - tap-to-reveal explanation for "BASHH" on the
// testing ring. See JargonNote.jsx for why it is a bubble and not permanent
// text. Home has no per-module `T` object of its own (it resolves accents
// individually above), so the token pair JargonNote reads comes straight from
// the shared theme objects rather than a hand-built local literal that would
// go stale against designTokens.js.
import { JargonNote } from "../components/JargonNote";
import QuickExitButton from "../components/QuickExitButton";
import ClearSampleDataConfirm from "../components/ClearSampleDataConfirm";
// SHOS_Home_Prototype.jsx
//
// ADDED — real architecture extraction, same reasoning as the
// Settings and Healthcare extractions: this was the Home tab's actual
// screen content, living directly inside App.jsx. Pure code motion —
// every line of actual behavior below is unchanged from what was
// working in App.jsx; only the file it lives in has changed.
import React, { useState, useEffect, useRef } from "react";
import { NEUTRAL, ACCENTS, ACTION, ACCENT_TEXT_SAFE, RADIUS, TYPE, deriveLightAccent, resolveDarkAccent, deriveDarkAccent } from "../calculations/designTokens";
// CHANGED 2 Sep 2026 — real ask: "no hardcoded hexes" (medication blue
// specifically), then a follow-up real ask: "meds blue on recent
// activity looks awry — might match period colour." Root cause found:
// unlike EVERY other module file in this app (Contacts, Testing,
// Medication itself, Vaccinations, etc. — all wire their DARK theme
// object through resolveDarkAccent()), Home never applied any
// dark-mode brightening to its module colours at all — it read
// ACCENTS.medication/healthcare/home/ACTION.red/green completely raw,
// dark mode or not. On a near-black background, medication's own
// unbrightened navy (or its light-card derivation below, which is
// tuned for a WHITE card, not a dark one) reads muddy — exactly the
// "awry" complaint — and a muddy blue sitting next to a similarly
// under-brightened red is a real way for two different colours to
// start reading as "the same kind of dark", even though the hues
// themselves aren't close. Fixed by giving Home the same
// darkMode-aware color set every other module already has, computed
// inside the component (below, after darkMode is known) instead of
// at module scope — see medsBlue/healthcareColor/actionRedColor/
// actionGreenColor/homeColor just after the darkMode hook.
import { formatRelativeDate } from "../calculations/encounterCalculations";
import { unclearedPriorityInfectionsForEncounter } from "../calculations/exposureWindows";
import { storedDayKey, localDayKey, calendarDaysBetween, daysSinceStoredDay, nowAsStoredDateTime } from "../calculations/dateInputHelpers";
// ADDED — real ask: a "status at a glance" visual layer, the biggest
// opportunity surfaced by comparing SHOS against similar apps (Natural
// Cycles' day-status colour, XtrkR's adherence rings) — trading a
// couple of Recent Activity's text rows for something glanceable.
// Reuses the SAME calculations Settings' own Stats page already uses
// (getTestingFrequencyStats, getOverallAdherence) rather than
// inventing new logic — one source of truth for "days since last
// test"/"adherence rate", not two that could drift. Deliberately NOT
// a single blended "wellness/safety score" the way some comparable
// apps do that — Architecture Lock's own "no automated clinical
// decision-making" boundary (see testingCalculations.js's comment)
// means each ring stays a plain fact about one thing, not a computed
// judgment blending several into one number.
import { getTestingFrequencyStats, getOverallAdherence, getOverallContainerAdherence, BASHH_TESTING_INTERVAL_DAYS } from "../calculations/statsCalculations";
import { isCompletedTestRecord, isRoutineRetestEligible, suggestedRoutineRetestDate, ROUTINE_RETEST_PANEL } from "../calculations/testingCalculations";
import { ResultsRegistry } from "../registries/resultsRegistry";
import { computeAdherence } from "../calculations/medicationCalculations";
// 17 Nov 2026 — Home's three medication shortcuts must ask the SAME lockout
// question the Medication Dashboard asks; the shared helper is tested against
// it so the two cannot drift again.
import { isQuickActionLocked, quickActionLockoutMessage, dueRoutineMedications } from "../calculations/homeQuickAddEligibility";
import { getLastBackupInfo, runAutoExportIfDue } from "../storage/backupService";
import { countSampleData, listSampleData } from "../repositories/clearSampleData";
import { clearWithSnapshot, restoreDemoSnapshot, hasDemoSnapshot, describeDemoSnapshot } from "../repositories/demoRestore";
import { checkForUpdate, RELEASE_APK_URL } from "../storage/updateCheckService";
import {
  HouseIcon as Home, UsersIcon as Users, PulseIcon as Activity, PillIcon as Pill,
  ShieldIcon as Shield,
  CaretRightIcon as ChevronRight, GearIcon as SettingsIcon,
  UserIcon as User, MagnifyingGlassIcon as Search, DatabaseIcon as Database,
  TestTubeIcon as TestTube, StethoscopeIcon as Stethoscope,
  SyringeIcon as Syringe, ThermometerIcon as Thermometer, CalendarIcon as Calendar, StackIcon as Stack, DropIcon as Drop,
  IdentificationBadgeIcon as CreditCard, DownloadSimpleIcon as Download, LockIcon as Lock,
  BellIcon as Bell, XIcon as X, InfoIcon, ListChecksIcon as ListChecks,
} from "@phosphor-icons/react";
import { PrivacySettingsRepository } from "../repositories/privacySettingsRepository";
import { ContactRepository } from "../repositories/contactRepository";
import { EncounterRepository } from "../repositories/encounterRepository";
import { SessionRepository } from "../repositories/sessionRepository";
import { KinkRegistry } from "../registries/kinkRegistry";
import { sessionTally } from "../calculations/sessionTally";
import { MedicationRepository } from "../repositories/medicationRepository";
import { LogRepository } from "../repositories/logRepository";
import { findDoxyPepMedication } from "../calculations/doxyPepCalculations";
import { TestingRepository } from "../repositories/testingRepository";
import { ClinicVisitsRepository } from "../repositories/clinicVisitsRepository";
import { MyProfileRepository } from "../repositories/myProfileRepository";
// ADDED — real ask: Home shortcuts for Menstrual/Contraception, only
// when the feature is actually enabled (see appPreferencesRepository.js's
// own menstrualTrackingEnabled) — same "don't show it if it's off"
// treatment as everything else gated by a Settings toggle.
import { AppPreferencesRepository } from "../repositories/appPreferencesRepository";
import { MenstrualCycleRepository } from "../repositories/menstrualCycleRepository";
import { ContraceptionRepository } from "../repositories/contraceptionRepository";
import { formatDoxyPepCountdown, formatDoxyPepOverdueDuration, DOXYPEP_WINDOW_HOURS } from "../calculations/doxyPepCalculations";
import { syncDoxyPepAlert } from "../calculations/doxyPepSync";
import { requestNotificationPermission, checkNotificationPermission } from "../storage/notificationService";
import { NotificationPreferencesRepository } from "../repositories/notificationPreferencesRepository";
import { syncMedicationReminders } from "../calculations/medicationReminderSync";
import { syncTestingReminder } from "../calculations/testingReminderSync";
import { syncRefillReminder } from "../calculations/refillReminderSync";
import { syncClinicVisitReminders } from "../calculations/clinicVisitReminderSync";
import { syncAllWidgets } from "../calculations/syncAllWidgets";
import { syncVaccinationReminders } from "../calculations/vaccinationReminderSync";
import { syncClinicVisitsToCalendar, syncVaccinationsToCalendar, syncPlannedEventsToCalendar } from "../storage/calendarSyncService";
import { VaccinationRepository } from "../repositories/vaccinationRepository";
import MyProfileModule from "./SHOS_MyProfile_Prototype";
import ClinicCardScreen from "./SHOS_ClinicCard_Prototype";
import TimelineModule from "./SHOS_Timeline_Prototype";
import { useLoadedState, useLoadedMemo } from "../calculations/loadedRepositoryState";
import { useIsDesktopWidth } from "../calculations/responsive";
// FIXED 30 Sep 2026 (audit) — Home had NO reference to Anonymise mode at all,
// so the "Newest contact" row printed a real name while the feature was on.
// See the comment at that row for why that matters more on Home than anywhere
// else.
import { useAnonymiseMode, ANONYMISED } from "../calculations/anonymiseDisplay";

// ADDED 3 Sep 2026 — real ask: fix the Safari/iOS gesture-gated
// permission bug (see this file's own comment on notifPermStatus
// above) with a real pre-permission explainer, not just a silent
// direct request. Same dismissible-card pattern as the backup
// reminder just above it — shown only while `status === "prompt"`
// (genuinely never asked yet) and not permanently dismissed. The
// "Enable notifications" button's onClick IS the real user gesture
// this whole fix depends on — requestNotificationPermission() is
// called directly inside it, synchronously enough to satisfy Safari's
// own requirement, unlike the old auto-request on mount.
function NotificationPermissionNudge({ status, onStatusChange }) {
  const { t: tr } = useTranslation();
  const [darkMode] = useDarkModePreference();
  // CHANGED — Phase 2 encryption groundwork: NotificationPreferencesRepository
  // went async — the old loader chained `.permissionNudgeDismissed`
  // straight onto the (now-Promise) getPreferences() call, which would
  // silently resolve to undefined. Awaited properly instead.
  const [dismissed, setDismissed] = useLoadedState(async () => (await NotificationPreferencesRepository.getPreferences()).permissionNudgeDismissed, [], false);
  if (status !== "prompt" || dismissed) return null;

  const notNow = async () => {
    await NotificationPreferencesRepository.update({ permissionNudgeDismissed: true });
    setDismissed(true);
  };
  const enable = async () => {
    const r = await requestNotificationPermission();
    onStatusChange(r.status);
    if (r.status !== "prompt") {
      await NotificationPreferencesRepository.update({ permissionNudgeDismissed: true });
      setDismissed(true);
    }
  };

  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginTop: 8, padding: "12px 16px", borderRadius: RADIUS.md, border: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border), background: darkMode ? DARK.surface : NEUTRAL.surface }}>
      <Bell size={16} color={ACCENTS.healthcare} style={{ flexShrink: 0, marginTop: 2 }} />
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: TYPE.control.fontSize, fontWeight: 600, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary }}>{tr("home.getReminded", "Get reminded about medications and other due dates")}</div>
        <div style={{ fontSize: 11, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, marginTop: 2, marginBottom: 10 }}>
          SHOS can notify you when a dose or reminder is due. This asks your device once — you can change it any time in Settings.
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
          <button onClick={enable} style={{ padding: "7px 14px", borderRadius: 999, border: "none", background: ACCENTS.healthcare, color: "#FFFFFF", fontSize: TYPE.control.fontSize, fontWeight: 700, cursor: "pointer"}}>{tr("home.enableNotifications", "Enable notifications")}</button>
          <span role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={notNow} style={{ fontSize: 12, fontWeight: 600, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, cursor: "pointer" }}>{tr("home.notNow", "Not now")}</span>
        </div>
      </div>
    </div>
  );
}

// `useIsDesktopWidth()` (a real, live-updating `window.innerWidth >=
// 900` check — see that hook's own header for why, and the "Home
// shortcuts on desktop" entry in CLAUDE.md for the mobile-regression
// this exact pattern was built to avoid) moved to
// `../calculations/responsive.js` 16 Sep 2026, once Settings' Guide/
// Glossary screens needed the same check for #93 — relocating
// already-working code, no behavior change here.

function HomeScreen({ onQuickAdd, onOpenSettings, onOpenSearch, onNavigateToRecord, onQuickAddWithPrefill, onOpenCalendar, onOpenGlossary, registerModuleBackHandler, onLockNow, onQuickExit, markClinicCardReturn, openClinicCardOnMount, onConsumedClinicCardReopen, demoSession }) {
  const { t: tr } = useTranslation();
  const isDesktopWidth = useIsDesktopWidth();
  const reducedMotion = useReducedMotion();
  // ADDED 30 Sep 2026 (audit) — hooks must be called unconditionally at the top
  // of a component, which is why this sits here rather than next to the row it
  // serves. Calling it lower down, or inside the JSX, would be a rules-of-hooks
  // violation that renders conditionally - the same class of mistake this repo
  // has hit on a `.map()` callback before.
  const anonymise = useAnonymiseMode();
  const [darkMode] = useDarkModePreference();
  // Same convention as every other module's own DARK theme object —
  // reuses Medication's own hand-picked dark default ("#5B85F5") so
  // Home's meds-blue matches Medication's module exactly in dark mode
  // too, not just light mode.
  const medsBlue = darkMode ? resolveDarkAccent("medication", ACCENTS.medication, "#5B85F5") : deriveLightAccent(ACCENTS.medication);
  const healthcareColor = darkMode ? resolveDarkAccent("healthcare", ACCENTS.healthcare, "#0E8144") : ACCENTS.healthcare;
  const actionRedColor = darkMode ? resolveDarkAccent("actionRed", ACTION.red, "#FF7A7E") : ACTION.red;
  const actionGreenColor = darkMode ? resolveDarkAccent("actionGreen", ACTION.green, "#5FD9A4") : ACTION.green;
  const homeColor = darkMode ? resolveDarkAccent("home", ACCENTS.home, deriveDarkAccent(ACCENTS.home)) : ACCENTS.home;
  // ADDED 10 Sep 2026 — see Contacts.jsx's own comment: a darker
  // stand-in used only where homeColor is literal text sitting on its
  // own light self-tint background (the "Update available" link) — dark
  // mode's resolved value already has headroom, so it's untouched.
  const homeColorText = darkMode ? homeColor : ACCENT_TEXT_SAFE.home;
  // ADDED 2 Sep 2026 — real ask: Menstrual's own colour, not ACTION.red
  // borrowed for module identity — see designTokens.js's comment.
  const menstrualColor = darkMode ? resolveDarkAccent("menstrual", ACCENTS.menstrual) : ACCENTS.menstrual;
  // ADDED 28 Oct 2026 (Lily, t188) — the base menstrual accent is 3.56:1 on a
  // light surface: fine for the ring stroke and the quick-add icons, below the
  // 4.5:1 text threshold where the module colour is used for a label (the
  // "Last period" summary row). Text uses the darkened stand-in; graphics keep
  // the brighter neon.
  const menstrualColorText = darkMode ? menstrualColor : ACCENT_TEXT_SAFE.menstrual;
  const encountersColor = darkMode ? resolveDarkAccent("encounters", ACCENTS.encounters, "#D370C7") : ACCENTS.encounters;
  // ADDED 5 Nov 2026 — B3/B8: Contacts' accent was read raw at the two summary
  // rows below, so `#B36205` stayed byte-identical in dark mode and measured
  // 3.78:1 at 13 px/600 on `#1C1C1F` while every neighbouring row used a
  // resolved value. Contacts itself already resolves via deriveDarkAccent(); use
  // the same derivation here so Home and the Contacts module cannot diverge.
  const contactsColor = darkMode ? resolveDarkAccent("contacts", ACCENTS.contacts, deriveDarkAccent(ACCENTS.contacts)) : ACCENTS.contacts;

  // ADDED — real ask: title reads "[Name]'s dashboard" instead of a
  // bare "Home". My Profile only has `nickname`, no separate name
  // field — falls back to a generic label if it's never been filled
  // in, rather than showing "'s dashboard" with a blank in front.
  const [profileName] = useLoadedState(async () => (await MyProfileRepository.getProfile()).nickname, [], "");
  // CHANGED 1 Sep 2026 — real fix, found during a smoothness/efficiency
  // review: unlike every other repository read on this screen (all
  // read once via a lazy useState initializer or a mount-only
  // useEffect), this was calling PrivacySettingsRepository.getSettings()
  // directly in the render body — a real localStorage read + JSON.parse
  // on every single re-render of Home, not just once. Same lazy-
  // useState pattern as profileName just above.
  // FIXED 9 Sep 2026 — real bug found live: getSettings() is async, so
  // chaining .appLockEnabled directly onto its return value read a
  // property off a Promise — always undefined/falsy, meaning the
  // "Lock now" button below never showed for any real install with
  // App Lock on. Same bug class as menstrualTrackingEnabled/
  // inactiveThresholdDays found the same session.
  const [appLockEnabled] = useLoadedState(() => PrivacySettingsRepository.getSettings().then((s) => s.appLockEnabled), [], false);
  const [lastContact, setLastContact] = useState(null);
  const [lastEncounter, setLastEncounter] = useState(null);
  const [activeSession, setActiveSession] = useState(null);
  const [lastDose, setLastDose] = useState(null);
  const [lastTest, setLastTest] = useState(null);
  // ADDED 21 Oct 2026 (t128) - the suggested date for the "Schedule routine
  // retest" shortcut, computed on the app's own rule (see the effect below).
  const [retestSuggestionDay, setRetestSuggestionDay] = useState(null);
  // ADDED — status-ring data, computed from the same real repository
  // reads already happening in the mount effect below (tests/meds),
  // not a second separate fetch.
  const [testingStats, setTestingStats] = useState(null);
  const [adherence, setAdherence] = useState(null);
  // The third ring of the trio: the "this container" window. Null means no
  // medication has a logged refill, so there is nothing to measure a container
  // from - and this app shows no empty rings on a fresh install.
  const [containerAdherence, setContainerAdherence] = useState(null);
  const [encounterPostCount, setEncounterPostCount] = useState(0);
  const [encounterPreCount, setEncounterPreCount] = useState(0);
  const [encounterReference, setEncounterReference] = useState("");
  const [showEncounterRiskInfo, setShowEncounterRiskInfo] = useState(false);
  useEffect(() => {
    (async () => {
      try {
        const [all, tests, visits] = await Promise.all([
          EncounterRepository.getAll(),
          TestingRepository.getAll(),
          ClinicVisitsRepository.getAll(),
        ]);
        const hasTimeOfDay = (iso) => {
          const m = /T(\d{2}):(\d{2})/.exec(String(iso || ""));
          return Boolean(m) && (Number(m[1]) !== 0 || Number(m[2]) !== 0);
        };
        // The reference point is the newest test by sample date - the point the
        // negative result stops covering. (The stored `mostRecent` flag can lag
        // behind, so it is not used here.)
        const lastTest = tests
          .filter(t => !t.isArchived && t.date)
          .sort((a, b) => new Date(b.date) - new Date(a.date))[0];
        if (!lastTest) {
          setEncounterPreCount(0);
          setEncounterPostCount(0);
          setEncounterReference("");
          return;
        }
        // A Test stores a DATE, not a time. When it was taken at a clinic
        // visit, the visit holds the real time (the PrEP screen was 15:00 on
        // 23 Sep) - use that. Otherwise a same-day encounter gets ordered
        // against an arbitrary midnight and is miscounted as "after the test".
        const linkedVisit = (visits || []).find(v =>
          !v.isArchived && Array.isArray(v.linkedTestIds) && v.linkedTestIds.includes(lastTest.id)
        );
        const visitTimed = Boolean(linkedVisit) && hasTimeOfDay(linkedVisit.date);
        const testTimed = visitTimed || hasTimeOfDay(lastTest.date);
        const testMoment = visitTimed ? new Date(linkedVisit.date) : new Date(lastTest.date);
        const testDay = storedDayKey(lastTest.date);
        let pre = 0, post = 0;
        for (const e of all) {
          if (e.isArchived || !e.date) continue;
          const encounterDay = storedDayKey(e.date);
          if (!testDay || !encounterDay) continue;
          // Only order by clock time when BOTH records actually carry one.
          // A date-only encounter on the test day is "sometime that day", so
          // the safe reading is that this test cannot confidently clear it.
          const encounterTimed = e.isDateTime === true && hasTimeOfDay(e.date);
          const afterTest = testTimed && encounterTimed
            ? new Date(e.date).getTime() > testMoment.getTime()
            : encounterDay > testDay;
          if (afterTest) {
            post += 1;
          } else if (unclearedPriorityInfectionsForEncounter(lastTest, e).length > 0) {
            pre += 1;
          }
        }
        setEncounterPreCount(pre);
        setEncounterPostCount(post);
        const timeLabel = visitTimed ? ` at ${String(linkedVisit.date).slice(11, 16)}` : "";
        setEncounterReference(`${lastTest.title || "last test"} — ${testDay}${timeLabel}`);
      } catch {
        // Never invent a count. No data means no ring.
        setEncounterPreCount(0);
        setEncounterPostCount(0);
        setEncounterReference("");
      }
    })();
  }, []);
  const [showMyProfile, setShowMyProfile] = useState(false);
  const [showClinicCard, setShowClinicCard] = useState(false);
  // FIXED 17 Nov 2026 — doseFlash was SET by both medication quick actions
  // but NEVER RENDERED: the buttons silently did their write and gave no
  // feedback at all. It now carries a plain message and is shown as a toast.
  const [doseFlash, setDoseFlash] = useState(null); // { message: string }
  const flashTimerRef = useRef(null);
  const showDoseFlash = (message) => {
    setDoseFlash({ message });
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => { setDoseFlash(null); setLockOverrideId(null); }, 4000);
  };
  useEffect(() => () => { if (flashTimerRef.current) clearTimeout(flashTimerRef.current); }, []);
  // Pre-computed DoxyPEP/PrEP medications for quick-action buttons, plus the
  // eligibility flags that ghost them when a dose is locked out or nothing
  // is due. All read the shared Medication module rule (see helper above).
  const [doxyMed, setDoxyMed] = useState(null);
  const [prepMed, setPrepMed] = useState(null);
  const [doxyLocked, setDoxyLocked] = useState(false);
  const [prepLocked, setPrepLocked] = useState(false);
  const [routineDueCount, setRoutineDueCount] = useState(0);
  const [lockOverrideId, setLockOverrideId] = useState(null);
  const refreshQuickAddEligibility = async () => {
    const allMeds = await MedicationRepository.getAll();
    const doxy = findDoxyPepMedication(allMeds);
    const prep = (allMeds || []).find((m) => !m.isArchived && m.name.toLowerCase().includes("prep"));
    const logsByMed = {};
    for (const med of [doxy, prep, ...(allMeds || [])].filter(Boolean)) {
      if (logsByMed[med.id]) continue;
      logsByMed[med.id] = await LogRepository.getForMedication(med.id);
    }
    return { allMeds, doxy, prep, doxyLocked: isQuickActionLocked(doxy, logsByMed[doxy?.id]), prepLocked: isQuickActionLocked(prep, logsByMed[prep?.id]), dueCount: dueRoutineMedications(allMeds, logsByMed).length };
  };
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await refreshQuickAddEligibility();
      if (!cancelled) {
        setDoxyMed(result.doxy);
        setPrepMed(result.prep);
        setDoxyLocked(result.doxyLocked);
        setPrepLocked(result.prepLocked);
        setRoutineDueCount(result.dueCount);
      }
    })();
    return () => { cancelled = true; };
  }, []);
  // ADDED 15 Sep 2026 — real report: back-navigation-to-Clinic-Card fix,
  // see App.jsx's own clinicCardReturnTab comment for the full picture.
  // This mount-once effect is the "reopen" half — App.jsx tells this
  // screen (via a prop, since Home is a fresh mount every time `active`
  // switches back to it) that Clinic Card should come straight back up.
  useEffect(() => {
    if (openClinicCardOnMount) {
      setShowClinicCard(true);
      onConsumedClinicCardReopen?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // BACKLOG 137b: medication quick actions — log doses directly from Home.
  // FIXED 17 Nov 2026 — the same lockout rule as the Medication Dashboard,
  // with its tap-again override and its visible feedback. A locked button is
  // ghosted but stays tappable: first tap explains, second tap within the
  // window is the deliberate "accept the risk" confirmation.
  const logMedicationDose = async (med) => {
    if (!med) return false;
    const logs = await LogRepository.getForMedication(med.id);
    if (isQuickActionLocked(med, logs)) {
      if (lockOverrideId !== med.id) {
        setLockOverrideId(med.id);
        showDoseFlash(quickActionLockoutMessage(med, logs));
        return false;
      }
      setLockOverrideId(null);
    }
    await LogRepository.create({ medicationId: med.id, type: "dose", delta: -med.unitsPerDose, date: nowAsStoredDateTime() });
    syncDoxyPepAlert();
    syncMedicationReminders();
    syncRefillReminder();
    showDoseFlash(`Logged ${med.name}.`);
    const fresh = await refreshQuickAddEligibility();
    setDoxyLocked(fresh.doxyLocked);
    setPrepLocked(fresh.prepLocked);
    setRoutineDueCount(fresh.dueCount);
    return true;
  };
  const logAllDueDailyMeds = async () => {
    const allMeds = await MedicationRepository.getAll();
    const logsByMed = {};
    for (const m of allMeds || []) logsByMed[m.id] = await LogRepository.getForMedication(m.id);
    // The same helper that decides the button's ghosted state decides what
    // gets logged — no window where the UI says "none due" but the write
    // still finds one (or vice versa).
    const due = dueRoutineMedications(allMeds, logsByMed);
    if (due.length === 0) {
      showDoseFlash("All daily meds logged — nothing due right now.");
      return;
    }
    const timestamp = nowAsStoredDateTime();
    for (const m of due) await LogRepository.create({ medicationId: m.id, type: "dose", delta: -m.unitsPerDose, date: timestamp });
    syncDoxyPepAlert();
    syncMedicationReminders();
    syncRefillReminder();
    showDoseFlash(`Logged ${due.length} routine med${due.length === 1 ? "" : "s"}: ${due.map((m) => m.name).join(", ")}.`);
    const fresh = await refreshQuickAddEligibility();
    setDoxyLocked(fresh.doxyLocked);
    setPrepLocked(fresh.prepLocked);
    setRoutineDueCount(fresh.dueCount);
  };

  // The active Session is a local-only, user-controlled live view. It is
  // intentionally shown only while active; closed sessions remain in the
  // Encounters timeline rather than becoming a permanent dashboard metric.
  useEffect(() => {
    let cancelled = false;
    const refreshActiveSession = async () => {
      const [sessions, encounters, kinks] = await Promise.all([
        SessionRepository.getActive(),
        EncounterRepository.getAll(),
        KinkRegistry.getAll(),
      ]);
      const active = sessions[0] || null;
      if (!active || cancelled) {
        if (!cancelled) setActiveSession(null);
        return;
      }
      const items = encounters.filter((encounter) => encounter.sessionId === active.id && !encounter.isArchived);
      const tally = sessionTally(items, { fistingKinkIds: kinks.filter((kink) => /fist/i.test(kink.name || "")).map((kink) => kink.id) });
      setActiveSession({ ...active, ...tally });
    };
    refreshActiveSession();
    window.addEventListener("shos-session-changed", refreshActiveSession);
    document.addEventListener("visibilitychange", refreshActiveSession);
    return () => {
      cancelled = true;
      window.removeEventListener("shos-session-changed", refreshActiveSession);
      document.removeEventListener("visibilitychange", refreshActiveSession);
    };
  }, []);
  const [showTimeline, setShowTimeline] = useState(false);
  // No dialog ref/effect on this wrapper: TimelineModule's own root
  // (SHOS_Timeline_Prototype.jsx) is already the full-screen dialog for
  // Episodes and now owns the focus-on-open, so declaring a second
  // role="dialog" here produced nested dialogs. The wrapper keeps its
  // overflowY fix below and nothing else.
  // ADDED 19 Aug 2026 — next scheduled clinic visit, real data.
  const [nextVisit, setNextVisit] = useState(null);
  // ADDED — real ask: Menstrual/Contraception shortcuts + real results
  // on the dashboard, gated behind the same toggle the Healthcare
  // sub-tab itself is gated behind.
  // FIXED 9 Sep 2026 — real bug found live, not specific to onboarding:
  // AppPreferencesRepository.getPreferences() is async (converted this
  // same session's Phase 3), so chaining .menstrualTrackingEnabled
  // directly onto its return value read a property off a Promise —
  // always undefined, silently falsy, regardless of the real stored
  // value or any timing. This has been broken since that repository
  // went async, not something onboarding's own race introduced —
  // meaning the Quick Add Log period/Log contraception shortcuts (and
  // the Menstrual dashboard rows below) have likely never shown
  // correctly for any real install with the toggle on. Fixed with
  // .then(), the same correct pattern already used elsewhere in this
  // file (see dismissedWindowStart just below).
  const [menstrualTrackingEnabled] = useLoadedState(() => AppPreferencesRepository.getPreferences().then((p) => p.menstrualTrackingEnabled), [], false);
  const [lastPeriod, setLastPeriod] = useState(null);
  const [contraceptionDue, setContraceptionDue] = useState(null);
  // ADDED — real ask: a Status-at-a-glance ring for Cycle, matching
  // the existing Testing/Adherence rings' own "days elapsed / a real
  // interval" shape rather than a new pattern.
  const [avgCycleLength, setAvgCycleLength] = useState(null);
  // ADDED 19 Aug 2026 — real ask: a backup reminder. Read once on
  // mount, same pattern as everything else on Home — see
  // backupService.js's getLastBackupInfo() for how "due" is computed.
  const [backupInfo] = useLoadedState(() => getLastBackupInfo(), [], { lastAt: null, daysSince: null, dueForReminder: false });
  // ADDED 27 Sep 2026 - a first-run banner disclosing the sample data.
  //
  // On a fresh install every repository returns its seed array as the fallback
  // for an absent storage key, so a new user's first view of this app is ~93
  // fabricated records - 16 contacts, 18 encounters, and a POSITIVE gonorrhoea
  // result - with nothing anywhere in the UI saying so. The only mention of
  // "demo data" in the whole app was a code comment.
  //
  // The banner is deliberately an OFFER, not an automatic deletion. Auto-
  // clearing would destroy the sample data the owner relies on for exploring
  // the app and for the smoke suite, and it would also be destructive by
  // surprise on an install that is genuinely being used for a demo. So: say
  // what it is, show the real count, and make clearing one tap.
  //
  // `countSampleData` never throws (it catches per-repository), so a storage
  // hiccup cannot break boot - the banner simply does not appear.
  const [sampleData, setSampleData] = useLoadedState(() => countSampleData(), [], { total: 0, byCollection: [] });
  const [clearingSample, setClearingSample] = useState(false);
  const [sampleDataHidden, setSampleDataHidden] = useState(false);
  // ADDED 20 Oct 2026 (t064) - clearing the sample data is now CONFIRMED, and
  // the confirmation NAMES the records rather than counting them. A count
  // says how much; a list says WHAT, and "is any of this mine?" is the
  // question a person can actually answer. The list comes from
  // listSampleData(), which uses the same predicate as the count and the
  // clear, so it can never name a record that would survive.
  const [sampleList, setSampleList] = useState(null);
  const openSampleClearConfirm = async () => {
    const list = await listSampleData();
    setSampleList(list);
  };
  const closeSampleClearConfirm = () => setSampleList(null);
  const clearSample = async () => {
    setClearingSample(true);
    try {
      // 17 Nov 2026 — snapshot-on-clear so this is reversible (owner's #1 ask).
      await clearWithSnapshot();
      setSampleData({ total: 0, byCollection: [] });
      setSampleList(null);
      setHasSnapshot(true);
    } finally {
      setClearingSample(false);
    }
  };
  // Restore demo data (reversible clear). The snapshot holds the exact records
  // that were removed; restore merges them back by id and never overwrites real
  // data added since the clear.
  const [hasSnapshot, setHasSnapshot] = useLoadedState(() => hasDemoSnapshot(), [], false);
  const [restoringSample, setRestoringSample] = useState(false);
  const [snapshotInfo, setSnapshotInfo] = useState(null);
  const restoreSample = async () => {
    setRestoringSample(true);
    try {
      const result = await restoreDemoSnapshot();
      setSampleData(await countSampleData());
      setHasSnapshot(await hasDemoSnapshot());
      setSampleList(null);
      if (result.failed && result.failed.length) setRestoreError("Some records could not be restored — your snapshot is kept so you can try again.");
      else setSnapshotInfo(`Restored ${result.restored} demo record${result.restored === 1 ? "" : "s"}.`);
    } finally {
      setRestoringSample(false);
    }
  };
  const [restoreError, setRestoreError] = useState("");
  // ADDED — real ask: "scheduled auto-export" — self-gated inside
  // runAutoExportIfDue() on whether the preference is actually turned
  // on (Settings -> Preferences), safe to call unconditionally here,
  // same catch-up-on-mount reasoning as every other sync above. `ran`
  // only flips true on the one app-open where a real file was actually
  // written — the confirmation banner below is a one-off, not a
  // persistent nag, since the interval won't be due again for a while.
  const [autoExportRan, setAutoExportRan] = useState(false);
  useEffect(() => {
    runAutoExportIfDue().then((result) => { if (result.ran) setAutoExportRan(true); });
  }, []);
  // ADDED — real ask: "add a check for available updates / notify /
  // auto download?" Self-gated inside checkForUpdate() on being a real
  // native build with a real build identifier to compare (see that
  // file's own comment for the honest limit on "auto download" — a
  // genuinely silent install isn't something Android allows a
  // sideloaded app to do to itself; this gets you to the real download
  // in one tap instead, same catch-up-on-mount reasoning as every
  // other sync on this screen).
  const [updateInfo, setUpdateInfo] = useState({ updateAvailable: false });
  useEffect(() => {
    checkForUpdate().then(setUpdateInfo);
  }, []);
  // ADDED 26 Aug 2026 — real ask: DoxyPEP 72h alert. Calls
  // syncDoxyPepAlert() (not just a local computation) so this single
  // effect covers both the in-app banner below AND the real native
  // notification scheduling (see doxyPepSync.js) — deliberately kept
  // out of App.jsx: Home already mounts fresh on every app open
  // (`active` defaults to "home", nothing persists a different last-
  // open tab), so putting this here instead of the shell covers
  // exactly the same "app opened, resync" case without adding a new
  // concern to App.jsx, which was deliberately decluttered down to
  // routing/tab-config/App-Lock-gate only. Also re-synced right after
  // a qualifying Activity is saved (Encounters) or a DoxyPEP dose is
  // logged (Medication) — see those files' own comments.
  const [doxyStatus, setDoxyStatus] = useState({ active: false });
  // ADDED — real ask: dismiss option for the overdue banner, temporary
  // and/or permanent. Temporary is deliberately just local UI state,
  // same "reappears on next real check" pattern as the due-meds/
  // refill/testing/clinic-visit banners in App.jsx (there, dismissing
  // clears the same state a poll later overwrites; doxyStatus isn't a
  // list that can be emptied the same way, so this mirrors it
  // explicitly — reset every time recompute() actually runs, the same
  // 60s safety-net poll those banners share). Permanent is scoped to
  // one exposure window (see AppPreferencesRepository's own
  // doxyPepOverdueDismissedWindowStart comment for why) — read fresh
  // each recompute so a stale dismissal from a since-closed window
  // never suppresses a new one.
  const [doxyTempDismissed, setDoxyTempDismissed] = useState(false);
  useEffect(() => {
    const recompute = () => {
      syncDoxyPepAlert().then((status) => {
        setDoxyStatus(status);
        setDoxyTempDismissed(false);
      });
    };
    recompute();
    const interval = setInterval(recompute, 60000);
    return () => clearInterval(interval);
  }, []);
  // CHANGED — Phase 2 encryption groundwork: AppPreferencesRepository
  // went async, so the old plain "re-read fresh every render" call
  // (safe only while getPreferences() was synchronous) needed a real
  // dependency array instead — keyed on the same doxyTempDismissed
  // bump dismissDoxyForever already uses to force a recompute, plus
  // windowStart so a new exposure window is never mistaken for the
  // dismissed one.
  const dismissedWindowStart = useLoadedMemo(() => AppPreferencesRepository.getPreferences().then((p) => p.doxyPepOverdueDismissedWindowStart), [doxyTempDismissed], null);
  const doxyPermanentlyDismissed = doxyStatus.active && doxyStatus.overdue && dismissedWindowStart === doxyStatus.windowStart;
  const dismissDoxyForever = async () => {
    await AppPreferencesRepository.update({ doxyPepOverdueDismissedWindowStart: doxyStatus.windowStart });
    // Forces the useLoadedMemo above to recompute now that the write
    // has actually landed — same role this flag already plays for the
    // temporary-dismiss case.
    setDoxyTempDismissed(true);
  };
  const doxyBannerVisible = doxyStatus.active && !doxyTempDismissed && !doxyPermanentlyDismissed;

  // ADDED — lock body scroll when Timeline modal is open
  useEffect(() => {
    if (showTimeline) {
      const originalStyle = window.document.body.style.overflow;
      window.document.body.style.overflow = 'hidden';
      return () => { window.document.body.style.overflow = originalStyle; };
    }
  }, [showTimeline]);

  // CHANGED 3 Sep 2026 — real bug found auditing notification gaps:
  // this used to call requestNotificationPermission() directly, every
  // single app open, from inside a plain useEffect — no user gesture
  // anywhere in that call chain. Safari (desktop AND iOS 16.4+ PWA)
  // requires a notification permission request to be triggered
  // synchronously by a real click; a gesture-less call there simply
  // does nothing, silently, forever — Safari users could never have
  // been able to grant permission through this flow at all. It's also
  // exactly the pattern Chrome's own "abusive notification permission
  // request" heuristic targets (asking immediately on load, before any
  // interaction), which can quietly downgrade the real prompt to a
  // muted address-bar chip instead of showing it.
  // Fixed: only CHECK status here (read-only, no prompt, safe to call
  // anywhere). The actual request now only ever fires from a real
  // click — see NotificationPermissionNudge below, a dismissible card
  // (same pattern as the "never exported a backup" one on this same
  // screen) that explains WHY before asking, then requests permission
  // directly inside its own button's onClick — a genuine user gesture,
  // which is what makes this work on Safari at all, not just Chrome/
  // Android.
  const [notifPermStatus, setNotifPermStatus] = useState(null);
  useEffect(() => {
    checkNotificationPermission().then((r) => setNotifPermStatus(r.status));
  }, []);

  // ADDED 26 Aug 2026 — real ask: custom medication reminder
  // notifications. Same reasoning as DoxyPEP's own effect above for
  // why this lives in Home, not App.jsx — Home mounts fresh on every
  // app open, so this is where "catch up on current state" belongs.
  useEffect(() => {
    syncMedicationReminders();
  }, []);

  // ADDED — real ask: proactive "due for retest" notification. Same
  // "Home mounts fresh on every app open, so this is where catch-up
  // belongs" reasoning as DoxyPEP/medication reminders above — this
  // recomputes the due date from real Test records and (re)schedules
  // the native reminder if one's needed. Also re-synced right after a
  // test is saved — see SHOS_Testing_Prototype.jsx's own comment.
  useEffect(() => {
    syncTestingReminder();
  }, []);

  // ADDED — real ask: unified notifications, "when refill due" and
  // "reminder for clinic visit... 24 & 2h in advance". Same catch-up-
  // on-mount reasoning as every sync above. Also re-synced right after
  // the relevant save — see Medication's own logDose/logQuantity and
  // Clinic Visits' own save handler.
  useEffect(() => {
    syncRefillReminder();
    syncClinicVisitReminders();
  }, []);

  // ADDED 4 Oct 2026 - home-screen widgets are pushed from HERE, on mount,
  // rather than from inside the reminder syncs above.
  //
  // Every widget push used to sit on the happy path of a reminder function, which
  // meant a reminder that was correctly suppressed (disabled, acknowledged,
  // overdue, or a Positive result with no routine retest) also silently stopped
  // the widget updating. Found on a real device: the Clinic Card showed the
  // launcher's "Can't load widget" and Last Test showed "No tests logged" while
  // the dashboard showed a test from a week earlier.
  //
  // Deliberately independent of the reminder syncs rather than folded into them:
  // a widget must always reflect reality, while a reminder is conditional by
  // nature, and coupling them is what produced both bugs.
  useEffect(() => {
    syncAllWidgets();
  }, []);

  // ADDED 16 Sep 2026 — real gap found auditing notifications end to
  // end: Vaccinations had no reminder sync at all. Same catch-up-on-
  // mount reasoning as every sync above. Also re-synced right after a
  // vaccination is saved — see SHOS_Vaccinations_Prototype.jsx's own
  // comment.
  useEffect(() => {
    syncVaccinationReminders();
  }, []);

  // ADDED — real ask: calendar sync, "kept separate/private". Self-
  // gated inside syncClinicVisitsToCalendar() on whether the feature
  // is actually turned on (Settings -> Privacy) — safe to call
  // unconditionally here, same catch-up-on-mount reasoning as every
  // other sync above. Also re-synced right after Clinic Visits' own
  // save.
  useEffect(() => {
    (async () => syncClinicVisitsToCalendar(await ClinicVisitsRepository.getAll()))();
  }, []);

  // ADDED 20 Oct 2026 (t130) - the vaccination doses' own catch-up on
  // mount, for the same reason the appointments have one: a dose that was
  // added or edited while the app was closed would otherwise not reach the
  // phone's calendar until the next save. Self-gated inside the service on
  // BOTH preferences, so it does nothing unless the owner has asked for it.
  useEffect(() => {
    (async () => syncVaccinationsToCalendar(await VaccinationRepository.getAll()))();
  }, []);

  // ADDED 21 Oct 2026 (t139) - the planned events' own catch-up on mount, for
  // the same reason: a retest scheduled while the app was closed, or a dose
  // that became due, would otherwise not reach the phone's calendar until
  // the next save. Self-gated inside the service on BOTH preferences, so it
  // does nothing unless the owner has asked for it.
  useEffect(() => {
    (async () => syncPlannedEventsToCalendar())();
  }, []);

  useEffect(() => {
    // CHANGED — Phase 2 encryption groundwork: ContactRepository went
    // async — same "wrap just this one gated/isolated block" approach
    // as the menstrual/contraception block further down this same
    // effect, since nothing else here depends on `contacts`.
    (async () => {
      const contacts = (await ContactRepository.getAll()).filter((c) => !c.isArchived);
      const sortedContacts = [...contacts].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      setLastContact(sortedContacts[0] || null);
    })();

    // CHANGED — Phase 2 encryption groundwork: EncounterRepository went
    // async — same "wrap just this one gated/isolated block" approach
    // as the contacts block above.
    (async () => {
      const encounters = await EncounterRepository.getAll();
      const sortedEncounters = [...encounters].sort((a, b) => new Date(b.date) - new Date(a.date));
      setLastEncounter(sortedEncounters[0] || null);
    })();

    // CHANGED — Phase 2 encryption groundwork: MedicationRepository/
    // LogRepository went async — same "wrap just this one gated/
    // isolated block" approach as the contacts block above, since
    // nothing else here depends on adherence/lastDose.
    (async () => {
      const meds = await MedicationRepository.getAll();
      // FIXED — real bug caught in testing: computeAdherence() reads
      // med.logs directly (confirmed by reading SHOS_Medication_Dashboard_
      // Prototype.jsx's own loadMedications(), the only other caller) —
      // MedicationRepository.getAll() alone doesn't include it, logs live
      // in their own repository keyed by medicationId. Same enrichment
      // step that file already does before calling computeAdherence,
      // reused here rather than assumed.
      const medsWithLogs = await Promise.all(meds.map(async (med) => ({ ...med, logs: await LogRepository.getForMedication(med.id) })));
      setAdherence(getOverallAdherence(medsWithLogs, computeAdherence));
      setContainerAdherence(getOverallContainerAdherence(medsWithLogs, computeAdherence));
      const doseLogs = (await LogRepository.getAll()).filter((l) => l.type === "dose" && !l.voided);
      const sortedLogs = [...doseLogs].sort((a, b) => new Date(b.date) - new Date(a.date));
      const lastLog = sortedLogs[0];
      if (lastLog) {
        // CHANGED 26 Aug 2026 — real ask: was only ever showing the
        // single last log entry, so logging several meds together (e.g.
        // "Log all daily meds", or PrEP + something else close together)
        // only ever displayed one of them. Now groups every dose logged
        // within 10 minutes of the most recent one and shows all the
        // names together, same underlying data, no schema change.
        const TEN_MIN_MS = 10 * 60000;
        const lastLogTime = new Date(lastLog.date).getTime();
        const grouped = sortedLogs.filter((l) => lastLogTime - new Date(l.date).getTime() <= TEN_MIN_MS);
        const names = [...new Set(grouped.map((l) => meds.find((m) => m.id === l.medicationId)?.name).filter(Boolean))];
        setLastDose(names.length > 0 ? { name: names.join(", "), date: lastLog.date } : null);
      }
    })();

    // ADDED 19 Aug 2026 — Testing and Home are both fully built now, so
    // this is a real, appropriate interconnection (same "recent
    // activity" pattern already used for the other three modules) —
    // unlike Clinic Visits/Related symptoms, which stay stubbed in
    // testingRepository.js because those modules don't exist yet and
    // there's nothing real to connect to.
    // CHANGED 26 Aug 2026 — real bug fix: "Last test" had no date
    // filter at all, so a future-dated scheduled test could sort
    // ahead of the actual most recent completed one. Excludes
    // anything dated after today, same principle as nextVisit's own
    // upcoming-only filter just below (mirrored, not duplicated logic
    // — one excludes future, the other excludes past).
    // CHANGED — Phase 2 encryption groundwork: TestingRepository went
    // async — same "wrap just this one gated/isolated block" approach
    // used throughout this effect.
    (async () => {
      const tests = (await TestingRepository.getAll()).filter((t) => isCompletedTestRecord(t) && t.date && t.date.slice(0, 10) <= new Date().toISOString().slice(0, 10));
      const sortedTests = [...tests].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
      setLastTest(sortedTests[0] || null);
      setTestingStats(getTestingFrequencyStats(tests));
      // ADDED 21 Oct 2026 (t128) - the suggested retest date for the
      // Dashboard's "Schedule routine retest" shortcut, on the app's OWN
      // rule: three months after the most recent completed NEGATIVE
      // core-panel test. sortedTests is newest-first, so the first eligible
      // one IS the most recent. A starting value for the form, not a
      // decision - and null when there is nothing to suggest, in which case
      // the form opens with just the panel and no date.
      const resultNameById = new Map((await ResultsRegistry.getAll()).map((r) => [r.id, r.name]));
      const source = sortedTests.find((t) => isRoutineRetestEligible(t, resultNameById));
      setRetestSuggestionDay(source ? suggestedRoutineRetestDate(source, resultNameById) : null);
    })();

    // CHANGED — real bug from the user's own testing ("Next clinic visit
    // is displaying incorrect or incomplete data"): this used to filter
    // on `isFutureAppointment`, a manually-set toggle from when the
    // visit was created — nothing ever flips it back off once that
    // date actually passes, so a stale-flagged past visit could keep
    // showing as "next", while a genuinely future visit left un-toggled
    // wouldn't show at all. Derived from the real date instead — same
    // "store facts, derive state" principle already used for Contacts'
    // own inactive-flag logic, just not consistently applied here
    // before now.
    // CHANGED — Phase 2 encryption groundwork: ClinicVisitsRepository
    // went async — same "wrap just this one gated/isolated block"
    // approach used throughout this effect.
    (async () => {
      const today = new Date().toISOString().slice(0, 10);
      const visits = (await ClinicVisitsRepository.getAll()).filter((v) => !v.isArchived && v.date && v.date.slice(0, 10) > today);
      const sortedUpcoming = [...visits].sort((a, b) => new Date(a.date) - new Date(b.date));
      setNextVisit(sortedUpcoming[0] || null);
    })();
  }, []);

  // FIXED 10 Sep 2026 — real bug found by adding ESLint to the project
  // (exhaustive-deps flagged menstrualTrackingEnabled missing from the
  // big mount-once effect above, which is exactly right): this block
  // used to live inside that `[]`-deps effect, gated on
  // menstrualTrackingEnabled — but that preference itself loads
  // asynchronously (useLoadedState, starts false, resolves a tick
  // later). A `[]` effect only ever sees the value it captured at
  // mount, so a user with tracking genuinely ON would very likely have
  // this block skipped forever the instant this screen mounted (before
  // the real preference had a chance to resolve) — the Cycle/
  // Contraception dashboard summary would silently never populate for
  // the rest of that Home mount, only "fixing itself" on a full
  // reload that happened to race the load the other way. Split into
  // its own effect, correctly re-running once the real value resolves.
  useEffect(() => {
    // ADDED — real ask: Menstrual/Contraception real results on the
    // dashboard. Skipped entirely when the feature is off — no reason
    // to read either repository for a screen that won't show them.
    if (!menstrualTrackingEnabled) return;
    (async () => {
      const cycles = (await MenstrualCycleRepository.getAll()).filter((c) => !c.isArchived);
      const sortedCycles = [...cycles].sort((a, b) => new Date(b.startDate || 0) - new Date(a.startDate || 0));
      setLastPeriod(sortedCycles[0] || null);
      setAvgCycleLength(await MenstrualCycleRepository.getAverageCycleLengthDays());

      // "Contraception due" mirrors "Next clinic visit" exactly — the
      // soonest upcoming date across currently-active methods, not
      // just the most recently started one.
      const active = (await ContraceptionRepository.getActive()).filter((e) => e.nextDueDate);
      const sortedDue = [...active].sort((a, b) => new Date(a.nextDueDate) - new Date(b.nextDueDate));
      setContraceptionDue(sortedDue[0] || null);
    })();
  }, [menstrualTrackingEnabled]);

  // ADDED 19 Aug 2026 — real fix, the user's ask: explicit time, not just
  // a vague relative string. Within the last 24h: relative time-since
  // PLUS a 12-hour AM/PM clock time, no date needed. Older than 24h:
  // the actual date plus a 24-hour clock time — matches how the rest
  // of the app already distinguishes "recent" from "historical" data.
  // CHANGED 19 Aug 2026 — date formatting made explicit rather than
  // locale-dependent. `toLocaleDateString(undefined, ...)` defers to
  // whatever the device's locale happens to be set to — US devices
  // format month-first ("Aug 16"), UK devices day-first ("16 Aug").
  // Since this needs to read consistently regardless of device
  // settings, spelling it out explicitly rather than trusting that.
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  // CHANGED 26 Aug 2026 — Clinic Visits now has a real time field
  // (see DateTimeField in SHOS_ClinicVisits_Prototype.jsx), so this
  // can show the actual time instead of the date-only placeholder from
  // earlier today. Existing visits saved before this change stored
  // midnight — those will show 12:00 AM until re-saved with a real
  // time, which is expected, not a bug.
  function formatExactDate(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    // getUTCDate/getUTCMonth/getUTCFullYear + timeZone: "UTC" on the
    // time, not the local getters/toLocaleTimeString(): this app's
    // stored dates are a deliberate "Z"-suffixed lie (see
    // dateInputHelpers.js), not real UTC, so reading them with local
    // getters/plain toLocaleTimeString() shifts the displayed time by
    // the device's UTC offset (0 in GMT, 1h in BST) — the same bug
    // already fixed for Medication's dose times. Fixed 3 Sep 2026.
    return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} · ${d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", timeZone: "UTC" })}`;
  }
  // A date-only variant of the above — contraception's own nextDueDate
  // (and similar plain "YYYY-MM-DD" facts) has no real time component,
  // so reusing formatExactDate would show a misleading "12:00 AM".
  function formatDueDate(dateOnly) {
    if (!dateOnly) return "—";
    const d = new Date(dateOnly);
    return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  }

  function formatDoseTime(iso) {
    if (!iso) return "—";
    const then = new Date(iso);
    const now = new Date();
    const diffMs = now - then;
    const diffHours = diffMs / 3600000;
    if (diffHours >= 0 && diffHours < 24) {
      let h12 = then.getHours() % 12;
      if (h12 === 0) h12 = 12;
      const mm12 = String(then.getMinutes()).padStart(2, "0");
      const ampm = then.getHours() < 12 ? "AM" : "PM";
      const clock = `${h12}:${mm12} ${ampm}`;
      const wholeHours = Math.floor(diffHours);
      const mins = Math.floor((diffMs % 3600000) / 60000);
      const relative = wholeHours > 0 ? `${wholeHours}h ago` : mins > 0 ? `${mins}m ago` : "just now";
      return `${relative} (${clock})`;
    }
    const dateStr = `${then.getDate()} ${MONTHS[then.getMonth()]}`;
    const hh = String(then.getHours()).padStart(2, "0");
    const mm = String(then.getMinutes()).padStart(2, "0");
    return `${dateStr}, ${hh}:${mm}`;
  }

  // CHANGED 26 Aug 2026 — real ask: tapping a read-only Recent Activity
  // row should open that actual record, not just sit there. Optional
  // onClick — rows with nothing real to link to (e.g. "None yet") stay
  // exactly as before.
  // CHANGED 26 Aug 2026 — real ask: value should always be black
  // (was teal on clickable rows), label should be its own module's
  // colour (was flat gray for every row regardless of what it's about).
  // ADDED — real ask: a glanceable ring status, replacing raw numbers
  // with a visual proportion (see this file's own import comment for
  // why). `pct` is clamped to [0,100] — a testing gap well past the
  // 90-day benchmark still shows as a full ring, not an overflowing
  // one. Deliberately no built-in colour-by-goodness here: the caller
  // decides `color` (e.g. shifting to the app's own existing overdue-
  // red convention for testing, staying in the module's own identity
  // colour unconditionally for adherence) — this component itself
  // stays a plain, neutral rendering of a percentage.
  // Ring tiles keep a short summary visible for scanning and put each
  // calculation detail behind the same outlined, touch-friendly i
  // control so the four tiles stay consistent without long captions.
  // ADDED 16 Sep 2026 — real ask (#93, desktop empty-space): these
  // rings read as tiny/lost at wide desktop viewports. Desktop-only,
  // additive — mobile's own size/spacing is completely untouched
  // (isDesktopWidth is already computed once at the top of
  // HomeScreen, threaded down as a prop rather than a second hook
  // instance). See CLAUDE.md's #93 entry for the full design.
  const statusTileStyle = (accent) => ({
    background: "transparent",
    border: `1px solid color-mix(in srgb, ${accent} ${darkMode ? 55 : 48}%, ${darkMode ? DARK.border : NEUTRAL.border})`,
    borderRadius: RADIUS.sm,
    padding: isDesktopWidth ? "10px 9px" : "8px 7px",
  });
  // The i control is a separate inline element, so a long summary could
  // push it onto a line of its own. Grouping it with the final word means
  // the pair always wraps together - a lone dot never appears under the
  // copy, at any tile width.
  // Descriptions use the full text token in light mode, not
  // textSecondary: on a white tile the grey read as disabled rather than
  // as body copy next to the coloured title.
  const descTextColor = darkMode ? DARK.textSecondary : NEUTRAL.textPrimary;
  const RingSummary = ({ text, fontSize, children }) => {
    const words = text.trim().split(" ");
    const last = words.pop();
    return (
      <span style={{ fontSize, color: descTextColor, lineHeight: 1.32 }}>
        {words.join(" ")}{" "}
        <span style={{ whiteSpace: "nowrap" }}>{last}{children}</span>
      </span>
    );
  };
  const StatusRing = ({ pct, color, centerText, caption, info, summary, onClick }) => {
    const [showInfo, setShowInfo] = useState(false);
    const size = isDesktopWidth ? 96 : 64, stroke = isDesktopWidth ? 8 : 6, r = (size - stroke) / 2, c = 2 * Math.PI * r;
    const clamped = Math.max(0, Math.min(100, pct));
    const offset = c * (1 - clamped / 100);
    return (
      <div style={{ ...statusTileStyle(color), display: "flex", alignItems: "flex-start", gap: 8, flex: isDesktopWidth ? "1 1 220px" : "1 1 0", maxWidth: isDesktopWidth ? 340 : "none", minWidth: 0 }}>
        <div onClick={onClick} role={onClick ? "button" : undefined} tabIndex={onClick ? 0 : undefined} aria-label={onClick ? caption : undefined} onKeyDown={onClick ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } } : undefined} style={{ position: "relative", width: size, height: size, flexShrink: 0, cursor: onClick ? "pointer" : "default" }}>
          <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }} aria-hidden="true">
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={darkMode ? DARK.surfaceVariant : NEUTRAL.surfaceVariant} strokeWidth={stroke} />
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeDasharray={c} strokeDashoffset={offset} strokeLinecap="round" style={{ transition: reducedMotion ? "none" : "stroke-dashoffset 300ms ease" }} />
          </svg>
          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: isDesktopWidth ? 18 : 14, fontWeight: 700, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary }}>{centerText}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, flex: 1, paddingTop: 1 }}>
          <span style={{ fontSize: isDesktopWidth ? 13 : 11, fontWeight: 700, color: color, lineHeight: 1.2, letterSpacing: "-0.005em" }}>{caption}</span>
          {info && <>
            <RingSummary text={summary || info} fontSize={isDesktopWidth ? 13 : 10}>
              <button type="button" aria-label={`${caption} information`} aria-expanded={showInfo} onClick={(e) => { e.stopPropagation(); setShowInfo(value => !value); }} style={{ display: "inline-flex", alignItems: "center", verticalAlign: "-2px", padding: 4, margin: "-4px 0 -4px 1px", border: 0, borderRadius: 999, background: "transparent", cursor: "pointer" }}><InfoIcon size={isDesktopWidth ? 13 : 10} color={darkMode ? DARK.textDisabled : NEUTRAL.textDisabled} /></button>
            </RingSummary>
            {showInfo && <span style={{ fontSize: isDesktopWidth ? 12 : 8.5, color: descTextColor, lineHeight: 1.32 }}>{info}</span>}
          </>}
        </div>
      </div>
    );
  };

  // ADDED — real ask: Cycle/Contraception rings alongside Testing/
  // Adherence, same "days elapsed / a real interval" shape, gated on
  // real data existing (no ring on a fresh install or a method with no
  // logged interval). Cycle compares against the person's OWN average
  // (getAverageCycleLengthDays()) rather than a fixed external
  // benchmark — same "descriptive, not predictive" precedent as
  // testingTrend elsewhere in this app. Contraception's pct is
  // genuinely universal across method types (a 3-week patch and a
  // 12-week injection both correctly read as "% of the way from your
  // last dose to the next one due") since it's computed from the
  // record's OWN startDate→nextDueDate span, not a hardcoded interval
  // — this is exactly why methods with no real interval (a continuous
  // pill, a multi-year IUD) correctly get no ring at all rather than a
  // guessed one, same "not enough data" honesty as every other ring.
  // FIXED 29 Sep 2026 (t020) - three elapsed-milliseconds calculations against
  // STORED fake-UTC values, on the first screen the user sees. In New York a
  // "days since" was short by up to a day, and "days until due" long by one,
  // because a real instant and a stored wall-clock day were being subtracted
  // from each other directly.
  //
  // They now go through the canonical primitives, and - the part that actually
  // made them a bug worth fixing once - the three of them were three SEPARATE
  // hand-rolled versions of the same mistake, so there was no single place that
  // could be right.
  const cycleDaysSince = lastPeriod?.startDate ? daysSinceStoredDay(lastPeriod.startDate) : null;
  const cycleOverdue = avgCycleLength != null && cycleDaysSince != null && cycleDaysSince > avgCycleLength;
  const contraSpanDays = contraceptionDue?.startDate && contraceptionDue?.nextDueDate
    ? calendarDaysBetween(storedDayKey(contraceptionDue.startDate), storedDayKey(contraceptionDue.nextDueDate))
    : null;
  const contraDaysSince = contraceptionDue?.startDate ? daysSinceStoredDay(contraceptionDue.startDate) : null;
  const contraDaysUntilDue = contraceptionDue?.nextDueDate
    ? calendarDaysBetween(localDayKey(), storedDayKey(contraceptionDue.nextDueDate))
    : null;
  const contraOverdue = contraDaysUntilDue != null && contraDaysUntilDue < 0;

  const SummaryRow = ({ label, value, onClick, moduleColor }) => (
    <div onClick={onClick} role={onClick ? "button" : undefined} tabIndex={onClick ? 0 : undefined} aria-label={onClick ? label : undefined} onKeyDown={onClick ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } } : undefined} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border), cursor: onClick ? "pointer" : "default" }}>
      <span style={{ fontSize: TYPE.control.fontSize, color: moduleColor || (darkMode ? DARK.textSecondary : NEUTRAL.textSecondary), fontWeight: 600, flexShrink: 0, whiteSpace: "nowrap", paddingRight: 12 }}>{label}</span>
      <span style={{ fontSize: TYPE.control.fontSize, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary, fontWeight: 600, textAlign: "right", minWidth: 0, overflowWrap: "anywhere" }}>{value}</span>
    </div>
  );

  // CHANGED — real ask: "bigger... button colour change to module
  // theme" — same treatment just applied to Clinic Card/Timeline.
  // CHANGED 26 Aug 2026 — real ask: white background, module-colour
  // outline, module-colour icon — was a tinted colour background
  // before.
  // CHANGED 5 Nov 2026 — real ask: "consider accent borders around these
  // instead of infill to make easier at a glance on white as little module
  // colour present per button otherwise". The rows are still grouped under
  // one heading each, but each row now carries its own module-coloured
  // outline on a plain surface fill, so the colour reads at a glance without
  // tinting the whole button. The group itself is layout only (no card fill
  // or border): a bordered card wrapping bordered rows would double every
  // edge on screen.
  // `muted` is VISUAL ONLY — it fades a shortcut whose action is not currently
  // available (locked out dose, nothing due). It deliberately stays tappable:
  // the tap is what explains WHY, and for locked doses is the tap-again
  // override, exactly as the Medication Dashboard does it.
  const QuickAddButton = ({ icon: Icon, label, color, onClick, size = "compact", muted = false }) => {
    const sizeMap = {
      standard: { padding: "14px 16px", minHeight: 44, iconSize: 22, fontSize: 15 },
      compact: { padding: "8px 8px", minHeight: 36, iconSize: 20, fontSize: 14 },
      compactPlus: { padding: "6px 6px", minHeight: 32, iconSize: 18, fontSize: TYPE.control.fontSize },
    }
    const s = sizeMap[size] || sizeMap.compact
    return (
      <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={onClick}
        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: s.padding, minHeight: s.minHeight, borderRadius: RADIUS.sm, border: `1px solid ${muted ? (darkMode ? DARK.border : NEUTRAL.border) : color}`, borderStyle: muted ? "dashed" : "solid", background: darkMode ? DARK.surface : NEUTRAL.surface, color: muted ? (darkMode ? DARK.textDisabled : NEUTRAL.textDisabled) : undefined, opacity: muted ? 0.55 : 1, cursor: "pointer" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Icon size={s.iconSize} color={color} />
          <span style={{ fontSize: s.fontSize, fontWeight: 700, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary }}>{label}</span>
        </div>
        <ChevronRight size={18} color={darkMode ? DARK.textDisabled : NEUTRAL.textDisabled} />
      </div>
    )
  }
  // C16 (option D): one heading per group. The group is the shared structure;
  // the rows keep their own accents (see above), so grouping is conveyed by
  // the heading and the spacing rather than by a nested card.
  const QuickAddGroup = ({ children }) => {
    const rows = React.Children.toArray(children).filter(Boolean);
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 16 }}>
        {rows}
      </div>
    );
  };

  return (
    <div style={{ background: darkMode ? DARK.bg : NEUTRAL.bg, minHeight: "calc(100dvh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))", display: "flex", justifyContent: "center" }}>
      {/* ADDED — real report: same thin-border desktop-width-cap
          treatment already applied to Contacts/My Profile/Medication
          Dashboard, rolled out here for consistency. */}
      <div style={{ width: "100%", padding: "20px 16px", fontFamily: FONT_FAMILY, boxSizing: "border-box" }}>
      <h1 style={{ ...TYPE.screenTitle, margin: 0, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary, marginBottom: 4, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        {/* CHANGED 18 Nov 2026 (owner, A3) — on a wide screen there is room
            for a personalised title, so use the profile nickname already
            loaded above ("[name]'s Home"). On a phone keep the bare
            translated "Home" — "Alex's Home" crowds the four header
            icons on a narrow bar. Falls back to "Home" when no nickname
            has been set, so it never reads "'s Home". */}
        <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{isDesktopWidth && profileName ? `${profileName}'s Home` : tr("home.title", "Home")}</span>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
          {/* ADDED 1 Sep 2026 — real ask: "no way to leave duress mode,
              which points to no manual relock button... also for real
              workspace not fake pin." Only shown when App Lock is
              actually on — locking with no PIN set would trap someone
              with no way back in. Tapping it just returns to the PIN
              screen (App.jsx's setLocked(true)) — not a backdoor into
              anything, the same neutral gate either PIN already goes
              through. DecoyHome gets its own copy of this, wired to
              the same handler, so it works from inside a duress
              session too. */}
          {/* CHANGED — real audit finding (exhaustive screen-reader
              audit): these 4 header icons — Home's own primary entry
              points to Lock/Search/My Profile/Settings — were 100%
              unreachable via keyboard (confirmed via a real Tab-key
              trace), unlike the bottom nav's own tabs, which already
              got this exact treatment. Added role="button"/tabIndex/
              onKeyDown/a real aria-label to all 4, matching that
              precedent. */}
          {onLockNow && appLockEnabled && (
            <Lock size={24} weight="bold" color={darkMode ? DARK.textPrimary : NEUTRAL.textPrimary} role="button" tabIndex={0} style={{ cursor: "pointer", padding: 10, margin: "-10px 0" }} onClick={onLockNow} title="Lock now" aria-label="Lock now"
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onLockNow(); } }} />
          )}
          {/* ADDED 19 Aug 2026 — Global Search, canonical Home placement
              per Doc 1, same treatment as the Settings gear icon right
              next to it. */}
          <Search data-tour="search-icon" size={24} weight="bold" color={darkMode ? DARK.textPrimary : NEUTRAL.textPrimary} role="button" tabIndex={0} style={{ cursor: "pointer", padding: 10, margin: "-10px 0" }} onClick={onOpenSearch} title="Search" aria-label="Search"
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpenSearch(); } }} />
          {/* ADDED 19 Aug 2026 — My Profile access on Home too, per
              the user's ask, alongside the existing Contacts shortcut. */}
          <User size={24} weight="bold" color={darkMode ? DARK.textPrimary : NEUTRAL.textPrimary} role="button" tabIndex={0} style={{ cursor: "pointer", padding: 10, margin: "-10px 0" }} onClick={() => setShowMyProfile(true)} title="My Profile" aria-label="My Profile"
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setShowMyProfile(true); } }} />
          {/* ADDED 19 Aug 2026 — canonical Settings location per Doc 1:
              "gear icon in the Top App Bar, canonically on Home." */}
          {/* CHANGED 26 Aug 2026 — real ask: chrome-level icons
              (search/settings/import/export) should be thick black
              lines, not too weighty — weight="bold" keeps this an
              outline icon (not a filled/solid one), just a heavier
              stroke, color darkened from grey to near-black. */}
          <SettingsIcon data-tour="settings-icon" size={24} weight="bold" color={darkMode ? DARK.textPrimary : NEUTRAL.textPrimary} role="button" tabIndex={0} style={{ cursor: "pointer", padding: 10, margin: "-10px 0" }} onClick={onOpenSettings} title="Settings" aria-label="Settings"
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpenSettings(); } }} />
          {onQuickExit && (
            <QuickExitButton onQuickExit={onQuickExit} color={darkMode ? DARK.textPrimary : NEUTRAL.textPrimary} tourId="quick-exit" />
          )}
        </div>
      </h1>
      {/* ADDED — real ask: "dashboard needs teal header bar under
          title" — every other module's own title sits on a filled
          colour banner; Home deliberately doesn't (a filled banner
          would fight with the greeting/summary content directly below
          it), so this is the same accent, as a bar rather than a full
          fill, giving Home a real colour identity of its own
          (homeColor) instead of reading as unstyled next to
          Healthcare/Medication/Contacts. */}
      <div style={{ height: 4, borderRadius: 999, background: homeColor, marginBottom: 16 }} />

      <NotificationPermissionNudge status={notifPermStatus} onStatusChange={setNotifPermStatus} />
      {/* ADDED 19 Aug 2026 — welcome text, the user's own wording as the
          basis: open, non-judgemental, genuinely useful tone. */}
      <div style={{ fontSize: TYPE.control.fontSize, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, lineHeight: 1.5, marginBottom: 20 }}>
        Welcome to your personal sexual health operating system. Log hookups, testing, clinic visits, medications, and more — all in one place, with clear summaries when you need them. No judgement here, just a useful record that's actually yours.
      </div>

      {/* ADDED 26 Aug 2026 — real ask: DoxyPEP 72h alert. Informational
          flagging only, same "this app doesn't make clinical decisions"
          boundary as exposureWindows.js — never blocks anything, just
          surfaces the window. Overdue uses the app's real Action-State
          red; still-counting-down uses a neutral informational tint,
          matching the C5 convention that red means "needs action now". */}
      {/* CHANGED — real ask: clicking through to the DoxyPEP section of
          Medication (reusing onNavigateToRecord, the exact same
          navigation prop the "Last test"/adherence rings below already
          use — no new navigation path), plus a dismiss option. X is the
          temporary, session-only dismiss (same "reappears on next real
          check" pattern as the due-meds/refill/testing/clinic-visit
          banners in App.jsx). "Don't warn me about this exposure" is
          the permanent option, deliberately scoped to just this one
          overdue window rather than reusing doxyPepAlertEnabled (that's
          the separate native-notification switch) — see
          AppPreferencesRepository's own comment on why only overdue
          gets this: still-counting-down is a short-lived countdown, not
          something worth permanently silencing. */}
      {activeSession && (
        <div data-tour="live-session" role="button" tabIndex={0} onClick={() => onNavigateToRecord("activity")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onNavigateToRecord("activity"); } }} style={{ marginBottom: 20, padding: 14, borderRadius: RADIUS.md, border: `1px solid ${encountersColor}`, background: darkMode ? DARK.surface : NEUTRAL.surface, cursor: "pointer" }}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
            <div>
              <div style={{ color: encountersColor, fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: 0.7 }}>Live session</div>
              <div style={{ marginTop: 3, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary, fontSize: 17, fontWeight: 800 }}>{activeSession.title || "Untitled session"}</div>
              <div style={{ marginTop: 4, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, fontSize: 12 }}>
                {activeSession.activityCount} activities · {activeSession.people} people · {activeSession.kinks} kinks
                {activeSession.loads ? ` · ${activeSession.loads} loads` : ""}
                {activeSession.fists ? ` · ${activeSession.fists} fists` : ""}
              </div>
            </div>
            <Activity size={24} color={encountersColor} />
          </div>
          <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
            <div role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); onQuickAddWithPrefill?.("activity", null, { sessionId: activeSession.id }); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); onQuickAddWithPrefill?.("activity", null, { sessionId: activeSession.id }); } }} style={{ flex: 1, padding: "9px 12px", borderRadius: RADIUS.sm, background: encountersColor, color: "#FFFFFF", textAlign: "center", fontSize: TYPE.control.fontSize, fontWeight: 800, cursor: "pointer" }}>+ Add activity</div>
            <div role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); onNavigateToRecord("activity"); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); onNavigateToRecord("activity"); } }} style={{ padding: "9px 12px", borderRadius: RADIUS.sm, border: `1px solid ${encountersColor}`, color: encountersColor, textAlign: "center", fontSize: TYPE.control.fontSize, fontWeight: 800, cursor: "pointer" }}>Open log</div>
            <div role="button" tabIndex={0} onClick={async (e) => { e.stopPropagation(); if (confirm("Cancel this session? Any encounters already logged will be kept but unlinked.")) { await SessionRepository.delete(activeSession.id); if (typeof window !== "undefined") window.dispatchEvent(new Event("shos-session-changed")); } }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); } }} style={{ padding: "9px 12px", borderRadius: RADIUS.sm, border: `1px solid ${actionRedColor}`, color: actionRedColor, textAlign: "center", fontSize: TYPE.control.fontSize, fontWeight: 800, cursor: "pointer" }}>Cancel</div>
          </div>
        </div>
      )}

      {/* ADDED 16 Nov 2026 — the tour's Live session step has to point at
          SOMETHING on a fresh install: the real card above only exists while
          a session is active, so the old spotlight landed on empty space.
          App passes demoSession only for that one tour step; this card is a
          clearly-labelled PREVIEW, creates no session, holds no real data,
          and is never shown when a real session is active. It carries the
          same data-tour anchor so the existing spotlight code finds it. */}
      {!activeSession && demoSession && (
        <div data-tour="live-session" aria-label="Example live session card" style={{ marginBottom: 20, padding: 14, borderRadius: RADIUS.md, border: `1px dashed ${encountersColor}`, background: darkMode ? DARK.surface : NEUTRAL.surface }}>
          <div style={{ color: encountersColor, fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: 0.7 }}>Example only · Live session</div>
          <div style={{ marginTop: 3, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary, fontSize: 17, fontWeight: 800 }}>Demo session</div>
          <div style={{ marginTop: 4, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, fontSize: 12 }}>0 activities · 0 people · 0 kinks</div>
          <div style={{ marginTop: 8, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, fontSize: 11 }}>A preview for the guide — a real session card appears here when one is running.</div>
        </div>
      )}

      {doxyBannerVisible && (
        <div role="status" aria-live="polite" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={() => onNavigateToRecord("medication", doxyStatus.medicationId)} style={{
          display: "flex", alignItems: "flex-start", gap: 10, padding: "12px 14px", borderRadius: 14, marginBottom: 16, cursor: "pointer",
          background: doxyStatus.overdue ? `${actionRedColor}18` : `${medsBlue}12`,
          border: `1px solid ${doxyStatus.overdue ? actionRedColor : medsBlue}`,
        }}>
          <Syringe size={18} color={doxyStatus.overdue ? actionRedColor : medsBlue} style={{ marginTop: 1 }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: TYPE.control.fontSize, fontWeight: 700, color: doxyStatus.overdue ? actionRedColor : (darkMode ? DARK.textPrimary : NEUTRAL.textPrimary) }}>
              {doxyStatus.overdue ? "DoxyPEP dose overdue" : "DoxyPEP dose due soon"}
            </div>
            <div style={{ fontSize: 12, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, marginTop: 1 }}>
              {doxyStatus.overdue
                ? `${formatDoxyPepOverdueDuration(doxyStatus.msOverdue)} past the ${DOXYPEP_WINDOW_HOURS}h window`
                : `${formatDoxyPepCountdown(doxyStatus.msRemaining)} remaining in the ${DOXYPEP_WINDOW_HOURS}h window`}
            </div>
            {/* Owner 19 Nov 2026: a direct "Log dose" action on the countdown
                banner. Reuses the SAME locked-out-aware write as the
                "Take DoxyPEP now" quick-add below (logMedicationDose), so a
                locked/nothing-due tap explains itself and a second tap is the
                deliberate override — no new write path. Only rendered when a
                DoxyPEP medication actually exists, so the button can never be
                a no-op. Stops propagation so it logs instead of navigating to
                the medication record (the rest of the card still navigates). */}
            {doxyMed && (
              <button type="button"
                onClick={(e) => { e.stopPropagation(); logMedicationDose(doxyMed); }}
                onKeyDown={(e) => { e.stopPropagation(); }}
                aria-label="Log a DoxyPEP dose"
                style={{ marginTop: 8, padding: "6px 12px", borderRadius: 999, border: `1px solid ${doxyStatus.overdue ? actionRedColor : medsBlue}`, background: doxyStatus.overdue ? actionRedColor : medsBlue, color: NEUTRAL.surface, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                Log dose
              </button>
            )}
            {doxyStatus.overdue && (
              <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={(e) => { e.stopPropagation(); dismissDoxyForever(); }} style={{ fontSize: 11, fontWeight: 600, color: doxyStatus.overdue ? actionRedColor : medsBlue, marginTop: 6, cursor: "pointer", textDecoration: "underline" }}>
                Don't warn me about this exposure again
              </div>
            )}
          </div>
          <X size={16} color={doxyStatus.overdue ? actionRedColor : medsBlue} style={{ cursor: "pointer", flexShrink: 0, marginTop: 1 }}
            onClick={(e) => { e.stopPropagation(); setDoxyTempDismissed(true); }} aria-label="Dismiss DoxyPEP banner" role="button" tabIndex={0}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); setDoxyTempDismissed(true); } }} />
        </div>
      )}

      {/* ADDED — real ask: "status at a glance" visual layer — see this
          file's own import comment for the full reasoning. Only shown
          once there's real data for at least one ring (same "not
          enough data" honesty as everywhere else in this app — no
          empty/zero rings on a fresh install). */}
      {(testingStats?.testCount > 0 || adherence != null || containerAdherence != null || (menstrualTrackingEnabled && ((cycleDaysSince != null && avgCycleLength != null) || contraSpanDays != null))) && (() => {
        // ADDED — the 4 ring elements built once, referenced by both
        // the mobile single-card layout and the desktop split-card
        // layout below, so the two can never drift out of sync with
        // each other (same props, same conditions, just arranged
        // differently).
        const testingRing = testingStats?.testCount > 0 && testingStats.daysSinceLast != null ? (
          <StatusRing key="testing"
            pct={(testingStats.daysSinceLast / BASHH_TESTING_INTERVAL_DAYS) * 100}
            color={testingStats.withinBashhInterval === false ? actionRedColor : healthcareColor}
            centerText={`${testingStats.daysSinceLast}d`}
            caption={testingStats.withinBashhInterval === false ? "Testing — overdue" : "Last test"}
            summary={`Your last test was ${testingStats.daysSinceLast} days ago.`}
            info={`Days since your last test, out of the ${BASHH_TESTING_INTERVAL_DAYS}-day routine retest interval (BASHH 2023).`}
            onClick={lastTest ? () => onNavigateToRecord("healthcare", lastTest.id, "testing") : undefined}
          />
        ) : null;
        {/* ADDED 9 Oct 2026 (t052) — "BASHH" is a bare acronym on the first
            screen the user ever sees, and this ring is the app holding them to a
            number. The ring's own `info` line is PERMANENTLY VISIBLE (Home's
            StatusRing renders it unconditionally), so the acronym is DEFINED on
            tap rather than spelled out there: a second permanent line beside
            every ring's explanation is the wall-of-text failure that
            JargonNote.jsx exists to avoid. The attribution stays on the visible
            line, because that is the part that gives the number its authority. */}
        {testingRing && (
          <JargonNote theme={darkMode ? DARK : NEUTRAL} noteKey="bashh" label="BASHH guidance" onOpen={onOpenGlossary} />
        )}
        // ADDED — real ask: this ring wasn't clickable at all, unlike
        // "Last test" right beside it. Adherence isn't tied to one
        // specific dose entry the way a test result is, so there's no
        // single record to open — goes to Medication itself instead,
        // same "go see the detail behind this number" intent as every
        // other tap target on this screen.
        const adherenceRing = adherence != null ? (
          <StatusRing key="adherence" pct={adherence} color={medsBlue} centerText={`${adherence}%`} caption="7-day adherence"
            summary="Logged doses compared with what was due this week."
            info="Doses actually logged vs. doses due, across every tracked medication, over the last 7 days."
            onClick={() => onNavigateToRecord("medication")} />
        ) : null;
        // The third of the trio. The owner's ask: 7-day adherence and last test
        // are both short-horizon, and neither says whether a whole supply is
        // being kept up with — which is the window that actually runs out.
        //
        // Same colour as its 7-day sibling on purpose: this is the same
        // underlying measure over a longer window, so two different colours
        // would imply two different meanings. The caption and the info text are
        // what distinguish them, and that is where the container cap is
        // explained - the same wording as the medication card, because a number
        // that is labelled two different ways in two places is the defect this
        // project keeps finding.
        const containerRing = containerAdherence != null ? (
          <StatusRing key="container" pct={containerAdherence} color={medsBlue} centerText={`${containerAdherence}%`} caption="This container"
            summary="Doses logged since each refill, capped at one supply."
            info="Average across your meds: doses logged vs. due since each one's own last refill, capped at one container's worth."
            onClick={() => onNavigateToRecord("medication")} />
        ) : null;
        const cycleRing = menstrualTrackingEnabled && cycleDaysSince != null && avgCycleLength != null ? (
          <StatusRing key="cycle"
            pct={(cycleDaysSince / avgCycleLength) * 100}
            color={cycleOverdue ? actionRedColor : menstrualColor}
            centerText={`${cycleDaysSince}d`}
            caption={cycleOverdue ? "Cycle — late" : "Cycle day"}
            summary="Days since your last logged period started."
            info="Days since your last logged period started, compared to your own average cycle length — not a fixed external benchmark."
            onClick={() => onNavigateToRecord("healthcare", lastPeriod.id, "menstrualHealth")}
          />
        ) : null;
        const contraRing = menstrualTrackingEnabled && contraSpanDays != null ? (
          <StatusRing key="contra"
            pct={(contraDaysSince / contraSpanDays) * 100}
            color={contraOverdue ? actionRedColor : medsBlue}
            centerText={contraOverdue ? "Due" : `${contraDaysUntilDue}d`}
            caption={contraOverdue ? "Contraception overdue" : "Contraception due"}
            summary="Progress through your method's own interval."
            info="How far you are through your current contraception method's own logged interval, from its last dose/application to its next one due."
            onClick={() => onNavigateToRecord("healthcare", contraceptionDue.id, "menstrualHealth")}
          />
        ) : null;
        // Keep the at-risk scale above the live count so the grey buffer is
        // always visible and explicitly represents remaining capacity.
        const totalAtRisk = encounterPostCount + encounterPreCount;
        const ringScale = Math.max(60, Math.ceil((totalAtRisk + 1) / 10) * 10);
        const postFrac = Math.min(encounterPostCount / ringScale, 1);
        const preFrac = Math.min(encounterPreCount / ringScale, 1);
        const ringSize = isDesktopWidth ? 96 : 64;
        const ringStroke = isDesktopWidth ? 8 : 6;
        const ringCenter = ringSize / 2;
        const ringRadius = (ringSize - ringStroke) / 2;
        const pointOnRing = degrees => {
          const radians = (degrees * Math.PI) / 180;
          return { x: ringCenter + ringRadius * Math.cos(radians), y: ringCenter + ringRadius * Math.sin(radians) };
        };
        // Clockwise, like the other three rings. SVG sweep-flag 1 draws
        // clockwise; starting at -90° puts the green pre-test segment at
        // 12 o'clock and pink continues from where it ends.
        const ringArc = (startDegrees, sweepDegrees) => {
          const start = pointOnRing(startDegrees);
          const end = pointOnRing(startDegrees + sweepDegrees);
          return `M${start.x} ${start.y} A${ringRadius} ${ringRadius} 0 ${sweepDegrees > 180 ? 1 : 0} 1 ${end.x} ${end.y}`;
        };
        const encounterRiskRing = (encounterPostCount > 0 || encounterPreCount > 0) ? (
          <div key="encounterRisk" style={{ ...statusTileStyle(encountersColor), display: "flex", flexDirection: "column", gap: 6, flex: isDesktopWidth ? "1 1 220px" : "1 1 0", maxWidth: isDesktopWidth ? 340 : "none", minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 8, minWidth: 0 }}>
              <div style={{ position: "relative", width: ringSize, height: ringSize, flexShrink: 0 }}>
                <svg width={ringSize} height={ringSize} viewBox={`0 0 ${ringSize} ${ringSize}`} role="img" aria-label={`At-risk encounters: ${totalAtRisk}, ${encounterPreCount} pre-test and ${encounterPostCount} post-test`}>
                  <circle cx={ringCenter} cy={ringCenter} r={ringRadius} fill="none" stroke={darkMode ? DARK.surfaceVariant : NEUTRAL.surfaceVariant} strokeWidth={ringStroke} />
                  {preFrac > 0 && <path d={ringArc(-90, preFrac * 360)} fill="none" stroke="#10b981" strokeWidth={ringStroke} strokeLinecap="round" />}
                  {postFrac > 0 && <path d={ringArc(-90 + preFrac * 360, postFrac * 360)} fill="none" stroke="#ec4899" strokeWidth={ringStroke} strokeLinecap="round" />}
                  <text x={ringCenter} y={ringCenter - 3} textAnchor="middle" fontSize={isDesktopWidth ? 20 : 16} fontWeight="700" fill={darkMode ? DARK.textPrimary : NEUTRAL.textPrimary}>{totalAtRisk}</text>
                  <text x={ringCenter} y={ringCenter + 13} textAnchor="middle" fontSize={isDesktopWidth ? 11 : 9} fontWeight="600">
                    <tspan fill="#10b981">{encounterPreCount}</tspan><tspan fill={darkMode ? DARK.textPrimary : NEUTRAL.textPrimary}>+</tspan><tspan fill="#ec4899">{encounterPostCount}</tspan>
                  </text>
                </svg>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, flex: 1, paddingTop: 1 }}>
                <span style={{ fontSize: isDesktopWidth ? 13 : 11, fontWeight: 700, color: encountersColor, lineHeight: 1.2, letterSpacing: "-0.005em" }}>At-Risk Encounters</span>
                <RingSummary text="Exposures too recent for your last test to clear, plus encounters since it." fontSize={isDesktopWidth ? 13 : 10}>
                  <button type="button" aria-label="At-risk encounter colors and counting" aria-expanded={showEncounterRiskInfo} onClick={() => setShowEncounterRiskInfo(value => !value)} style={{ display: "inline-flex", alignItems: "center", verticalAlign: "-2px", padding: 4, margin: "-4px 0 -4px 1px", border: 0, borderRadius: 999, background: "transparent", cursor: "pointer" }}><InfoIcon size={isDesktopWidth ? 13 : 10} color={darkMode ? DARK.textDisabled : NEUTRAL.textDisabled} /></button>
                </RingSummary>
              </div>
            </div>
            {/* The explanation sits OUTSIDE the ring/text row so it can use the
                whole tile width and flow under the ring, instead of being
                squeezed into the narrow column beside it. */}
            {showEncounterRiskInfo && <span style={{ fontSize: isDesktopWidth ? 12 : 8.5, color: descTextColor, lineHeight: 1.32 }}><span style={{ color: "#10b981", fontWeight: 700 }}>Pre-test ({encounterPreCount}, green)</span> means encounters still inside the window period for HIV, gonorrhoea or chlamydia — too soon for your last negative to clear them. HIV is skipped when PrEP coverage is adequate, and chlamydia when DoxyPEP was taken. Syphilis has a much longer window and is not part of this count. <span style={{ color: "#ec4899", fontWeight: 700 }}>Post-test ({encounterPostCount}, pink)</span> means encounters logged since that test.{encounterReference ? ` Counted against: ${encounterReference}.` : ""}</span>}
          </div>
        ) : null;
        const cardStyle = { display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 16, background: darkMode ? DARK.surface : NEUTRAL.surface, border: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border), borderRadius: RADIUS.md, padding: "24px 20px" };

        return (
          <>
            <div style={{ ...TYPE.sectionLabel, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, marginBottom: 6 }}>{tr("home.statusAtAGlance", "Status at a glance")}</div>
            <section aria-live="polite" aria-label={tr("home.statusAtAGlance", "Status at a glance")}>
            {isDesktopWidth ? (
              // FIXED 16 Sep 2026, later still — real report: "desktop
              // at a glance section still has lots of dead space left
              // and right. Split into two side by side cards maybe?"
              // The earlier justifyContent:center fix centered the
              // CONTENT but the single card itself still stretched to
              // whatever width the row happened to be, so its own
              // background/border kept reading as one big mostly-empty
              // box. Split into up to 2 real, independently-sized
              // cards instead — general health (Testing/Adherence) and
              // Menstrual & Contraception — each card's own width is
              // now dictated purely by its own ring content, not a
              // shared row, so 1 or 2 rings in a card reads as a
              // deliberately compact card, not a mostly-empty wide one.
              // Mobile is untouched below — the exact prior single-card
              // markup, byte-for-byte.
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 16, marginBottom: 24 }}>
      {(testingRing || adherenceRing || containerRing || encounterRiskRing) && (
        <div style={cardStyle}>{testingRing}{adherenceRing}{containerRing}{encounterRiskRing}</div>
      )}
                {(cycleRing || contraRing) && (
                  <div style={cardStyle}>{cycleRing}{contraRing}</div>
                )}
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8, background: darkMode ? DARK.surface : NEUTRAL.surface, border: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border), borderRadius: RADIUS.md, padding: "16px 8px", marginBottom: 24 }}>
                {adherenceRing}{containerRing}{testingRing}{encounterRiskRing}{cycleRing}{contraRing}
              </div>
            )}
            </section>
          </>);
      })()}

      <div style={{ ...TYPE.sectionLabel, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, marginBottom: 6 }}>{tr("home.recentActivity", "Recent activity")}</div>
      <div style={{ background: darkMode ? DARK.surface : NEUTRAL.surface, border: "1px solid " + (darkMode ? DARK.border : NEUTRAL.border), borderRadius: RADIUS.md, padding: "0 14px", marginBottom: 24 }}>
        {/* ADDED 26 Sep 2026 — this row's query has existed since the
            "Recent activity" list was first built (lastContact is set from
            ContactRepository further up this same effect) but was never
            rendered, so the state was dead code. Uses the real "contacts"
            tab key from App.jsx's TABS, which is what makes
            ContactsModule's own openRecordId prop fire and actually open the
            profile — a tab key that isn't in TABS would silently switch to
            nothing instead.
            Sorts by CREATED date, so this reads "newest contact added" and
            not "most recently seen" — deliberately not re-sorted to
            last-encounter, because the Last encounter row below already
            reports the most recent encounter and duplicating it here would be
            the kind of redundant entry point this list exists to avoid.
            CHANGED 18 Nov 2026 (owner, A2) — moved ABOVE Last encounter; the
            person is the more durable anchor than the single encounter. */}
        {/* FIXED 30 Sep 2026 (audit) — real leak. This row prints a contact's
            REAL NAME while Anonymise mode is on, and this module had no
            reference to the flag whatsoever (grep: 0 hits), so it was not an
            oversight in the masking expression — the whole feature was simply
            absent from the one screen a person sees first.

            That matters more here than anywhere else it could be wrong:
            Anonymise mode is the control you turn on right before handing the
            phone to someone, and Home is the app's landing surface. The Privacy
            screen's own scope line lists seven surfaces where masking applies
            and Home was not one of them, so the copy did not even claim to
            cover this.

            Uses the shared helper's ANONYMISED placeholder rather than a local
            one, which is the whole point of that module: the original bug was
            two hand-duplicated placeholders drifting apart, and a third local
            copy here would rebuild exactly that. */}
        <SummaryRow label={tr("home.newestContact", "Newest contact")} moduleColor={contactsColor} value={lastContact ? `${anonymise ? ANONYMISED : lastContact.name} · ${formatRelativeDate(lastContact.createdAt)}` : "None yet"} onClick={lastContact ? () => onNavigateToRecord("contacts", lastContact.id) : undefined} />
        {/* CHANGED 18 Nov 2026 (owner, A2) — Last encounter moved below
            Newest contact. No logic change: same record, same navigation. */}
        <SummaryRow label={tr("home.lastEncounter", "Last encounter")} moduleColor={encountersColor} value={lastEncounter ? `${lastEncounter.title || lastEncounter.encounterType || "Encounter"} · ${formatRelativeDate(lastEncounter.date)}` : "None yet"} onClick={lastEncounter ? () => onNavigateToRecord("activity", lastEncounter.id) : undefined} />
        {/* ADDED 18 Nov 2026 (owner, A2) — last DoxyPEP dose, above the
            general "Last medication dose" row. Uses doxyStatus.lastDoseAt,
            which getDoxyPepStatus() already returns on every branch (the
            newest non-voided dose log for the DoxyPEP medication), so this
            is the same value the 72h countdown/DoxyPEP banner derives from —
            one owner, no second repository read. "None yet" when no dose has
            ever been logged, matching the neighbouring rows. */}
        <SummaryRow label={tr("home.lastDoxyPepDose", "Last DoxyPEP dose")} moduleColor={medsBlue} value={doxyStatus.lastDoseAt ? formatDoseTime(doxyStatus.lastDoseAt) : "None yet"} onClick={() => onNavigateToRecord("medication", doxyStatus.medicationId)} />
        <SummaryRow label={tr("home.lastMedicationDose", "Last medication dose")} moduleColor={medsBlue} value={lastDose ? `${lastDose.name} · ${formatDoseTime(lastDose.date)}` : "None yet"} />
        <SummaryRow label={tr("home.lastTest", "Last test")} moduleColor={healthcareColor} value={lastTest ? `${lastTest.title || lastTest.testingFor.join("/") || "Test"} · ${formatRelativeDate(lastTest.date)}` : "None yet"} onClick={lastTest ? () => onNavigateToRecord("healthcare", lastTest.id, "testing") : undefined} />
        <SummaryRow label={tr("home.nextClinicVisit", "Next clinic visit")} moduleColor={healthcareColor} value={nextVisit ? `${(nextVisit.reasonForVisit || []).join("/") || nextVisit.title || "Visit"} · ${formatExactDate(nextVisit.date)}` : <>No future visit booked — BASHH advises 3/12 monthly testing <span style={{ display: "inline-flex", verticalAlign: "middle" }}><JargonNote theme={darkMode ? DARK : NEUTRAL} noteKey="bashh" label="BASHH guidance" onOpen={onOpenGlossary} /></span></>} onClick={nextVisit ? () => onNavigateToRecord("healthcare", nextVisit.id, "clinicVisits") : () => onQuickAdd("healthcare", "clinicVisits", { isFutureAppointment: true })} />
        {/* ADDED — real ask: Menstrual/Contraception real results on
            the dashboard, same "click opens the actual record" pattern
            as every row above — not a separate stats section, this
            list already IS the dashboard's "quick key stats." */}
        {menstrualTrackingEnabled && (
          <>
            {/* CHANGED 2 Sep 2026 — matches Menstrual's own dedicated
                colour (menstrualColor), same as the Cycle tab's own
                drop icon and the "Log period" button below — no
                longer borrowing ACTION.red, see designTokens.js. */}
            <SummaryRow label={tr("home.lastPeriod", "Last period")} moduleColor={menstrualColorText} value={lastPeriod ? `${formatRelativeDate(lastPeriod.startDate)}${lastPeriod.endDate ? "" : " (ongoing)"}` : "None logged"} onClick={lastPeriod ? () => onNavigateToRecord("healthcare", lastPeriod.id, "menstrualHealth") : undefined} />
            {/* CHANGED — real ask: contraception reads as a medication
                (something taken/administered on a schedule), not a
                Healthcare-generic fact — same medsBlue "Log
                medication"/"Last medication dose" already use above,
                so it groups visually with dose/refill data instead of
                blending into the green Healthcare rows around it. */}
            <SummaryRow label={tr("home.contraceptionDue", "Contraception due")} moduleColor={medsBlue} value={contraceptionDue ? `${contraceptionDue.method} · ${formatDueDate(contraceptionDue.nextDueDate)}` : "None due"} onClick={contraceptionDue ? () => onNavigateToRecord("healthcare", contraceptionDue.id, "menstrualHealth") : undefined} />
          </>
        )}
      </div>

      {/* CHANGED — real ask: Clinic Card + Timeline moved above Quick
          Add, was below it before. */}
      {/* CHANGED — real ask: bigger, black text, background colored to
          the module's own accent instead of plain white with colored
          text/icon. */}
      {/* CHANGED 26 Aug 2026 — real ask: these two shortcuts live on
          Home, not inside Healthcare, so they should carry Home's own
          teal accent rather than borrowing Healthcare's green. */}
      {/* CHANGED 15 Sep 2026 — real ask: on a wide (desktop) viewport
          Calendar was stranded alone on its own half-width row below
          Clinic Card/Episodes, with real empty space either side of
          it. CORRECTED same day: the first fix merged all 3 into one
          flex-wrap row keyed off a fixed `flex-basis` in px — a real
          mobile-width check then caught that this changed the
          already-correct mobile layout too (at a genuine 320-360px
          phone width, 2 buttons at that basis no longer fit one line
          the way the original `flex: 1`, no-minimum row always did,
          wrapping to 1-per-line instead of the intended, unaffected
          2-then-1). Real fix: branch on an actual measured viewport
          width (`useIsDesktopWidth()` above), not a guessed pixel
          threshold standing in for both "should this wrap" and "is
          this a small phone or a desktop" at once. Below 900px this
          renders the exact original 2-then-1 markup, byte-for-byte
          unchanged from before this whole round of changes — mobile
          is genuinely unaffected, not just "should still work."
          900px+ renders the merged one-row-of-3. */}
      {isDesktopWidth ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 20 }}>
          <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={() => setShowClinicCard(true)} style={{ flex: "1 1 260px", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "16px 12px", borderRadius: RADIUS.md, border: `1px solid ${homeColor}`, background: darkMode ? DARK.surface : `${homeColor}22`, cursor: "pointer" }}>
            <CreditCard size={20} color={homeColor} />
            <span style={{ fontSize: 15, fontWeight: 700, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary }}>{tr("home.clinicCard", "Clinic Card")}</span>
          </div>
          <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={() => setShowTimeline(true)} style={{ flex: "1 1 260px", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "16px 12px", borderRadius: RADIUS.md, border: `1px solid ${homeColor}`, background: darkMode ? DARK.surface : `${homeColor}22`, cursor: "pointer" }}>
            <Stack size={20} color={homeColor} />
            <span style={{ fontSize: 15, fontWeight: 700, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary }}>{tr("home.episodes", "Episodes")}</span>
          </div>
          {onOpenCalendar && (
            <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={onOpenCalendar} style={{ flex: "1 1 260px", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "16px 12px", borderRadius: RADIUS.md, border: `1px solid ${homeColor}`, background: darkMode ? DARK.surface : `${homeColor}22`, cursor: "pointer" }}>
              <Calendar size={20} color={homeColor} />
              <span style={{ fontSize: 15, fontWeight: 700, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary }}>{tr("home.calendar", "Calendar")}</span>
            </div>
          )}
        </div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
            <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={() => setShowClinicCard(true)} style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "16px 12px", borderRadius: RADIUS.md, border: `1px solid ${homeColor}`, background: darkMode ? DARK.surface : `${homeColor}22`, cursor: "pointer" }}>
              <CreditCard size={20} color={homeColor} />
              <span style={{ fontSize: 15, fontWeight: 700, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary }}>{tr("home.clinicCard", "Clinic Card")}</span>
            </div>
            <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={() => setShowTimeline(true)} style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "16px 12px", borderRadius: RADIUS.md, border: `1px solid ${homeColor}`, background: darkMode ? DARK.surface : `${homeColor}22`, cursor: "pointer" }}>
              <Stack size={20} color={homeColor} />
              <span style={{ fontSize: 15, fontWeight: 700, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary }}>{tr("home.episodes", "Episodes")}</span>
            </div>
          </div>
          {onOpenCalendar && (
            <div style={{ display: "flex", justifyContent: "center", marginBottom: 20 }}>
              <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={onOpenCalendar} style={{ width: "50%", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "16px 12px", borderRadius: RADIUS.md, border: `1px solid ${homeColor}`, background: darkMode ? DARK.surface : `${homeColor}22`, cursor: "pointer" }}>
                <Calendar size={20} color={homeColor} />
                <span style={{ fontSize: 15, fontWeight: 700, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary }}>{tr("home.calendar", "Calendar")}</span>
              </div>
            </div>
          )}
        </>
      )}

      <div style={{ ...TYPE.sectionLabel, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, marginBottom: 6 }}>{tr("home.quickAdd", "Quick add")}</div>
      {/* REORDERED 17 Nov 2026 to the owner's sequence: the two Encounter
          adds first, then Contacts in the SAME unnamed grouping (no extra
          heading), then a Medications subheading and its three dose
          shortcuts, then Healthcare. "Log dose" was removed — it merely
          navigated to the Medication dashboard and duplicated the real
          button there. */}
      <QuickAddGroup>
        {/* Pulse/Activity is the glyph the bottom nav and Global Search
            already use for Encounters everywhere else. */}
        <QuickAddButton icon={Activity} label="New encounter" color={encountersColor} onClick={() => onQuickAdd("activity")} size="compact" />
        <QuickAddButton icon={Stack} label="New session" color={encountersColor} onClick={async () => { const session = await SessionRepository.create({ title: "New session", status: "active" }); onQuickAddWithPrefill?.("activity", null, { sessionId: session.id }); }} size="compact" />
      </QuickAddGroup>
      {/* No heading — Contacts stays in the unnamed first grouping by the
          owner's instruction. */}
      <QuickAddGroup>
        <QuickAddButton icon={Users} label="New contact" color={contactsColor} onClick={() => onQuickAdd("contacts")} size="compact" />
      </QuickAddGroup>
      <div style={{ ...TYPE.sectionLabel, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, margin: "0 0 6px" }}>{tr("home.medications", "Medications")}</div>
      <QuickAddGroup>
        {/* BACKLOG 137b + 17 Nov 2026: direct dose writes now share the
            Medication module's lockout rule. A locked/nothing-due button is
            ghosted but still tappable so it can explain itself. */}
        {doxyMed && (
          <QuickAddButton icon={Syringe} label="Take DoxyPEP now" color={medsBlue} onClick={() => logMedicationDose(doxyMed)} size="compact" muted={doxyLocked} />
        )}
        {prepMed && (
          <QuickAddButton icon={Pill} label="Take PrEP now" color={medsBlue} onClick={() => logMedicationDose(prepMed)} size="compact" muted={prepLocked} />
        )}
        <QuickAddButton icon={ListChecks} label="Log all due routine meds" color={medsBlue} onClick={logAllDueDailyMeds} size="compact" muted={routineDueCount === 0} />
      </QuickAddGroup>
      <div style={{ ...TYPE.sectionLabel, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, margin: "0 0 6px" }}>{tr("home.healthcare", "Healthcare")}</div>
      <QuickAddGroup>
        <QuickAddButton icon={TestTube} label="Log test" color={healthcareColor} onClick={() => onQuickAdd("healthcare", "testing")} size="compact" />
        {/* CHANGED — real ask: Clinic Visit gets Stethoscope, Symptom
            gets Thermometer ("Bandage" isn't an icon this lucide-react
            version exports — build-verified before picking a
            substitute, not guessed at), and Vaccination gets Syringe —
            was all four sharing the same generic HeartPulse before.
            CHANGED again — these were hardcoded "#4A80F0" instead of
            reading healthcareColor like every sibling button on
            this same screen — a real gap, not deliberate, caught while
            doing the Healthcare recolor. */}
        {/* MOVED 5 Nov 2026 — owner-set order: "log test, symptom,
            clinic visit, routine retest, vaccination". Reads as the
            usual sequence of events (get tested, notice something,
            get seen, schedule the follow-up, get protected). */}
        <QuickAddButton icon={Thermometer} label="Log symptom" color={healthcareColor} onClick={() => onQuickAdd("healthcare", "symptomLog")} size="compact" />
        <QuickAddButton icon={Stethoscope} label="New clinic visit" color={healthcareColor} onClick={() => onQuickAdd("healthcare", "clinicVisits")} size="compact" />
        {/* ADDED 6 Oct 2026 (t082) - "Schedule routine retest", by the owner's
            choice of the two examples they gave (the vaccine one was declined as
            a label, since "first vaccine dose" is wrong for a booster).

            REVERSED 21 Oct 2026 (t128), at the owner's instruction: it used to
            NAVIGATE to the Testing list and write nothing, on the reasoning
            that a scheduled retest is a real record and a one-tap shortcut
            should not write one the user never saw. The owner's answer was
            that this is not what they do - "currently users will be using the
            new test form and inputting a future date" - so the button now
            opens the New test FORM, pre-filled, which is where a scheduled
            retest is actually made in this app.

            The pre-fill is the app's own rule rather than a guess: the core
            panel, and the date three months after the most recent COMPLETED
            NEGATIVE core-panel test (testingCalculations.js's own
            suggestedRoutineRetestDate, the same one the Testing screen
            suggests). It is a starting value, not a decision - the user can
            change the date, and the form says plainly what a future date
            means now that the app treats it as a scheduled test. */}
        <QuickAddButton
          icon={Calendar}
          label="Schedule routine retest"
          color={healthcareColor}
          onClick={() => onQuickAddWithPrefill("healthcare", "testing", {
            title: "Routine retest",
            testingFor: [...ROUTINE_RETEST_PANEL],
            ...(retestSuggestionDay ? { date: `${retestSuggestionDay}T12:00:00.000Z` } : {}),
          })}
          size="compact"
        />
        <QuickAddButton icon={Syringe} label="Log vaccination" color={healthcareColor} onClick={() => onQuickAdd("healthcare", "vaccinations")} size="compact" />
        {/* ADDED — real ask: shortcuts to Menstrual/Contraception,
            only when the feature is enabled — same gating as the
            SummaryRows above and the Healthcare sub-tab itself. */}
        {/* CHANGED — real ask: "menstrual icon is blood/single
            raindrop, in a red. Contraceptive is either condom, baby,
            upsidedown anchor or round pill." One combined button
            couldn't carry two distinct icons — split into its own
            period (red Drop) and contraception (round Pill, matching
            the user's own suggested option) shortcut, each landing on
            the right inner tab of the same module — see
            SHOS_MenstrualHealth_Prototype.jsx's own quickAddTarget
            handling for how "menstrualContraception" is distinguished
            from plain "menstrualHealth". */}
        {menstrualTrackingEnabled && <QuickAddButton icon={Drop} label="Log period" color={menstrualColor} onClick={() => onQuickAdd("healthcare", "menstrualHealth")} size="compact" />}
        {/* CHANGED 17 Sep 2026 — real report: "log contraception match
            period colour" (most visible in dark mode, where the two
            accents diverge more) — both are the same Menstrual &
            Contraception sub-tab, so they now share one accent
            instead of contraception borrowing Healthcare's own
            green. */}
        {menstrualTrackingEnabled && <QuickAddButton icon={Shield} label="Log contraception" color={menstrualColor} onClick={() => onQuickAdd("healthcare", "menstrualContraception")} size="compact" />}
      </QuickAddGroup>

      {/* ADDED 27 Sep 2026 - the sample-data disclosure. Placed FIRST, above
          every other banner, because it changes how a new user reads
          everything below it: the Status rings, the "Recent activity" rows and
          the test results are all currently somebody else's data, and that
          has to be stated before any of them are looked at, not after.

          Deliberately an offer rather than an automatic deletion - see the
          state setup above for why. Dismissible, because someone deliberately
          exploring the sample data should not be nagged on every visit, and
          the same action stays available in Developer Tools.

          No separate InfoIcon needed here, unlike the tap-to-reveal ones
          elsewhere in this app: the reassurance that clearing cannot touch the
          user's own records is stated in plain text right in the banner rather
          than hidden behind a tap, because a button labelled "clear" in an app
          holding someone's medical history should not require a second tap to
          learn what it will and will not delete.

          The copy deliberately does NOT list which kinds of record the sample
          data covers. An earlier draft enumerated all fourteen collection names,
          which was worse in two ways: it is a wall of registry jargon to read
          past on a first screen, and it collided with the smoke suite's `text=`
          locators - Home stays mounted behind the Settings overlay, so
          `text=Locations` began matching both the registry row and this banner
          and Playwright refused the click as a strict-mode violation. One
          number is the only part of that sentence anyone needs. */}
      {sampleData.total > 0 && !sampleDataHidden && (
        <div style={{ marginTop: 8, padding: "14px 16px", borderRadius: RADIUS.md, border: `1px solid ${homeColor}40`, background: darkMode ? DARK.surface : "#F0FDFA" }}>
          <div style={{ fontSize: TYPE.control.fontSize, fontWeight: 700, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary }}>
            This app starts with demo data
          </div>
          <div style={{ fontSize: 12, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, marginTop: 4, lineHeight: 1.45 }}>
            Everything you can see right now — {sampleData.total} records — is made-up example
            data, not yours. Clear it to start with a blank app, or keep it for now to look
            around first.
          </div>
          {sampleList ? (
            /* ADDED 20 Oct 2026 (t064) - the confirmation. It replaces the
               button row rather than sitting under it, so there is one
               thing to read and one thing to press. */
            <ClearSampleDataConfirm
              T={darkMode ? DARK : NEUTRAL}
              groups={sampleList.byCollection}
              total={sampleList.total}
              busy={clearingSample}
              onCancel={closeSampleClearConfirm}
              onConfirm={clearSample}
              margin="6px 0 0"
            />
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 10, flexWrap: "wrap" }}>
              <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openSampleClearConfirm(); } }} onClick={openSampleClearConfirm}
                aria-label="Clear the demo data"
                style={{ fontSize: 12, fontWeight: 600, color: homeColorText, cursor: clearingSample ? "default" : "pointer", opacity: clearingSample ? 0.6 : 1 }}>
                {clearingSample ? "Clearing…" : "Clear demo data"}
              </div>
              <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSampleDataHidden(true); } }} onClick={() => setSampleDataHidden(true)}
                style={{ fontSize: 12, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, cursor: "pointer" }}>
                Keep it for now
              </div>
            </div>
          )}
          <div style={{ fontSize: 11, color: darkMode ? DARK.textDisabled : NEUTRAL.textDisabled, marginTop: 8, lineHeight: 1.4 }}>
            Clearing removes only the example records. Anything you have added yourself is always
            kept — and you can do the same from Settings → Support → Developer tools.
          </div>
        </div>
      )}

      {/* 17 Nov 2026 — Restore demo data. Shown after a clear (a reversible
          snapshot exists) and only when the demo records are gone. */}
      {sampleData.total === 0 && hasSnapshot && !sampleDataHidden && (
        <div style={{ marginTop: 8, padding: "14px 16px", borderRadius: RADIUS.md, border: `1px solid ${homeColor}40`, background: darkMode ? DARK.surface : "#F0FDFA" }}>
          <div style={{ fontSize: TYPE.control.fontSize, fontWeight: 700, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary }}>
            Demo data was cleared
          </div>
          <div style={{ fontSize: 12, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, marginTop: 4, lineHeight: 1.45 }}>
            You can bring the example records back any time. Anything you have added since is kept.
          </div>
          {restoreError ? (
            <div role="alert" style={{ fontSize: 12, color: actionRedColor, marginTop: 8 }}>{restoreError}</div>
          ) : null}
          {snapshotInfo ? (
            <div role="status" style={{ fontSize: 12, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, marginTop: 8 }}>{snapshotInfo}</div>
          ) : null}
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 10, flexWrap: "wrap" }}>
            <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); restoreSample(); } }} onClick={restoreSample}
              aria-label="Restore demo data"
              style={{ fontSize: 12, fontWeight: 600, color: homeColorText, cursor: restoringSample ? "default" : "pointer", opacity: restoringSample ? 0.6 : 1 }}>
              {restoringSample ? "Restoring…" : "Restore demo data"}
            </div>
            <div role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSampleDataHidden(true); } }} onClick={() => setSampleDataHidden(true)}
              style={{ fontSize: 12, color: darkMode ? DARK.textSecondary : NEUTRAL.textSecondary, cursor: "pointer" }}>
              Keep it cleared
            </div>
          </div>
        </div>
      )}

      {/* ADDED 19 Aug 2026 — real ask: a backup reminder. No cloud
          sync by design (everything stays on-device) means a real
          backup is the only actual safety net — this makes it visible
          rather than silently relying on the user remembering. Tapping it
          opens Settings, same screen Export already lives in, rather
          than trying to export directly from Home. Kept as its own
          full-width row, deliberately NOT folded into the shortcuts
          row above — this is an alert, a different kind of thing from
          a navigation shortcut, and shouldn't visually blend in with
          them. */}
      {backupInfo.dueForReminder && (
        <div role="status" aria-live="polite" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); } }} onClick={onOpenSettings} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 8, padding: "12px 16px", borderRadius: RADIUS.md, border: `1px solid ${ACTION.amber}40`, background: darkMode ? DARK.surface : "#FFF7ED", cursor: "pointer" }}>
          <Database size={15} color={ACTION.gold} />
          <span style={{ fontSize: TYPE.control.fontSize, fontWeight: 600, color: ACTION.gold }}>
            {backupInfo.lastAt ? `No backup in ${backupInfo.daysSince} days — export one` : "You've never exported a backup — do it now"}
          </span>
        </div>
      )}

      {/* moved to top */}

      {/* ADDED — real ask: "scheduled auto-export" — a real, one-off
          confirmation that a backup was just written unattended,
          rather than a file silently appearing in Documents with no
          acknowledgement at all. Green/positive, distinct from the
          amber reminder banner above (which means the opposite: you
          need to act) — the two are mutually exclusive in practice
          anyway, since a successful auto-export just reset the same
          clock the reminder banner reads. */}
      {autoExportRan && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 8, padding: "12px 16px", borderRadius: RADIUS.md, border: `1px solid ${actionGreenColor}40`, background: darkMode ? DARK.surface : "#F0FDF9" }}>
          <Database size={15} color={actionGreenColor} />
          <span style={{ fontSize: TYPE.control.fontSize, fontWeight: 600, color: actionGreenColor }}>{tr("home.backedUpAutomatically", "Backed up automatically — saved to Documents")}</span>
        </div>
      )}

      {/* ADDED — real ask: "add a check for available updates / notify
          / auto download?" See updateCheckService.js's own comment for
          why this links straight to the real download rather than
          claiming a silent auto-install Android doesn't actually allow
          a sideloaded app to do to itself. Opens in the system browser
          (real <a> tag, target=_blank) so the OS's own download-then-
          tap-to-install flow takes over exactly like tapping the link
          manually would. */}
      {updateInfo.updateAvailable && (
        <a href={RELEASE_APK_URL} target="_blank" rel="noreferrer"
          style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 8, padding: "12px 16px", borderRadius: RADIUS.md, border: `1px solid ${homeColor}40`, background: darkMode ? DARK.surface : `${homeColor}10`, textDecoration: "none" }}>
          <Download size={15} color={homeColor} />
          <span style={{ fontSize: TYPE.control.fontSize, fontWeight: 600, color: homeColorText }}>Update available ({updateInfo.latestSha}) — tap to download</span>
        </a>
      )}

      {showMyProfile && (
        // REDIAGNOSED 2 Oct 2026 (real device). An earlier edit in this session
        // added overflowY and bottom padding HERE, on the theory that this bare
        // fixed wrapper was the cause. It was not, and that edit was reverted -
        // recorded because the wrong theory looked right for several steps.
        //
        // What is actually true, measured on the device:
        //  - MyProfileModule's OWN root is already position:fixed +
        //    overflowY:auto + 80px bottom padding, so it scrolls itself and
        //    already clears the nav bar. This wrapper only supplies zIndex.
        //  - A swipe moved the wrong thing because the DASHBOARD is still
        //    mounted underneath: window.scrollY was 695 while My Profile's own
        //    scrollTop was 0. The document is taller than the viewport because
        //    of the dashboard, so the page scrolls while the overlay does not.
        //  - The genuine defect is inside SHOS_MyProfile_Prototype.jsx: its root
        //    is a SCROLLING container that is also display:flex, which is the
        //    t060 defect. Fixed there, where the cause is.
        //
        // Left exactly as found.
        <div style={{ position: "fixed", inset: 0, paddingTop: "env(safe-area-inset-top)", zIndex: 200 }}>
          <MyProfileModule onClose={() => setShowMyProfile(false)} registerModuleBackHandler={registerModuleBackHandler} onOpenGlossary={onOpenGlossary} />
        </div>
      )}
      {showClinicCard && <ClinicCardScreen onClose={() => setShowClinicCard(false)} onNavigateToRecord={(tab, id, subTab) => { markClinicCardReturn?.(); onNavigateToRecord(tab, id, subTab); }} onQuickAddWithPrefill={onQuickAddWithPrefill} registerModuleBackHandler={registerModuleBackHandler} onOpenGlossary={onOpenGlossary} />}
      {showTimeline && (
        // FIXED — real bug: this wrapper had no overflowY, and
        // TimelineModule's own screens don't establish their own
        // scroll container either — a populated Episode (several
        // SectionCards, possibly the "Mark resolved" buttons near the
        // bottom) taller than the viewport was simply unreachable, no
        // way to scroll to it at all. Matches every other module's
        // overlay wrapper elsewhere in this file.
        <div style={{ position: "fixed", inset: 0, paddingTop: "env(safe-area-inset-top)", paddingBottom: "calc(80px + env(safe-area-inset-bottom))", zIndex: 200, overflowY: "auto" }}>
          <div style={{ width: "100%" }}>
            <TimelineModule onClose={() => setShowTimeline(false)} registerModuleBackHandler={registerModuleBackHandler} />
          </div>
        </div>
      )}
      {/* FIXED 17 Nov 2026 — the medication quick actions SET a flash but
          never rendered it: a dose write (or a refused, locked-out write)
          gave the user no feedback at all. Fixed above the bottom nav, well
          below overlays/tour z-indexes, and announced as a live status. */}
      {doseFlash && (
        <div role="status" aria-live="polite" style={{ position: "fixed", left: 16, right: 16, bottom: "calc(80px + env(safe-area-inset-bottom))", zIndex: 150, padding: "12px 16px", borderRadius: RADIUS.md, border: `1px solid ${actionGreenColor}80`, background: darkMode ? DARK.surface : NEUTRAL.surface, boxShadow: "0 8px 24px rgba(0,0,0,.25)", textAlign: "center", fontFamily: FONT_FAMILY, fontSize: TYPE.control.fontSize, fontWeight: 600, color: darkMode ? DARK.textPrimary : NEUTRAL.textPrimary }}>
          {doseFlash.message}
        </div>
      )}
      </div>
    </div>
  );
}

export default HomeScreen;
