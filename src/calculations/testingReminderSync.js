// formatStoredDate / formatDayKey are the year-bearing forms and stay for the
// notification copy and the Redacted-line vocabulary; the *NoYear siblings were
// added 18 Oct 2026 for the widget payload, which is the one surface where 77dp
// makes the year the first thing that has to go.
import {
  isDayKeyDue,
  formatDayKey,
  formatStoredDate,
  formatDayKeyNoYear,
  formatStoredDateNoYear,
} from "./dateInputHelpers";
// testingReminderSync.js
//
// PLAIN-LANGUAGE PURPOSE
// -----------------------
// The glue between testingCalculations.js's suggestedRoutineRetestDate()
// (already real, already shown on the Testing edit/detail screens as a
// purely informational "routine retest suggested around..." note) and
// notificationService.js's native scheduling — same split doxyPepSync.js/
// medicationReminderSync.js already established: the calculation stays
// pure, this file is the one place that reads real data and decides
// what to do about it. Call syncTestingReminder() on app load (Home) or
// any time a test is saved (Testing) to keep the scheduled reminder
// current.
//
// Deliberately reuses suggestedRoutineRetestDate() rather than a
// separate calculation — that function already gets this right (a
// uniform 3-month interval, matching standard PrEP monitoring's
// quarterly HIV testing rather than an outdated longer HIV-specific
// window; only suggests a retest after a real Negative result, not a
// Positive one, which needs treatment/follow-up instead, not a
// routine retest reminder) — one source of truth for "when's my next
// test due", not two that could quietly drift apart.
import { TestingRepository } from "../repositories/testingRepository";
import { isCompletedTestRecord, suggestedRoutineRetestDate } from "./testingCalculations";
import { ResultsRegistry } from "../registries/resultsRegistry";
import { scheduleNotification, cancelNotification, NOTIFICATION_IDS, moduleSmallIconName, TESTING_ACTION_TYPE_ID } from "../storage/notificationService";
import { NotificationPreferencesRepository, isTestingSnoozed } from "../repositories/notificationPreferencesRepository";
import { ACCENTS } from "./designTokens";
import { AppPreferencesRepository } from "../repositories/appPreferencesRepository";
import { buildTestingSignature, shouldSuppressDeviceNotification, normaliseAcknowledgements } from "./reminderSuppression";
import { sendWidgetUpdate } from "./widgetBridgeUpdate";
import { getWidgetBridge } from "./widgetBridge";
import { redactedWidgetLine } from "./widgetPrivacy";


// Pure "is a retest due right now" read, shared by syncTestingReminder
// (decides whether to schedule) and App.jsx's in-app due-state banner.
// Same suggestedRoutineRetestDate() source of truth as the schedule
// path below — no separate concept to drift out of sync.
export async function getTestingDueState() {
  const tests = (await TestingRepository.getAll()).filter((t) => isCompletedTestRecord(t) && t.date && new Date(t.date) <= new Date());
  if (tests.length === 0) return { due: false };
  const mostRecent = [...tests].sort((a, b) => new Date(b.date) - new Date(a.date))[0];
  const resultNameById = new Map((await ResultsRegistry.getAll()).map((r) => [r.id, r.name]));
  const suggested = suggestedRoutineRetestDate(mostRecent, resultNameById);
  if (!suggested) return { due: false };
  // FIXED 30 Sep 2026 (t037). `suggested` is a "YYYY-MM-DD" day key meaning the
  // USER'S OWN calendar day, but `new Date(dayKey)` parses it as UTC midnight.
  // Comparing that to a real `new Date()` made the retest due from 00:00 UTC,
  // not from local midnight: in Sydney the reminder fired 11 hours early, in
  // New York 5 hours late. Compared as DAY KEYS instead, so it becomes due on
  // the user's own day.
  const dueDate = new Date(suggested);
  if (isTestingSnoozed(await NotificationPreferencesRepository.getPreferences())) return { due: false, dueDate };
  return { due: isDayKeyDue(suggested), dueDate };
}

export async function syncTestingReminder() {
  // ADDED — real ask: unified notifications on/off switchboard.
  const prefs = await NotificationPreferencesRepository.getPreferences();
  if (!prefs.testingReminderEnabled) {
    await cancelNotification(NOTIFICATION_IDS.testingReminder);
    return { scheduled: false };
  }
  // Snooze owns the same notification id until its own alarm fires. The next
  // sync must not cancel or overwrite that alarm.
  if (isTestingSnoozed(prefs)) return { scheduled: false, snoozed: true };
  // Same "real tests only, not scheduled-but-not-yet-happened ones"
  // filter used elsewhere in this app (e.g. getTestingFrequencyStats).
  const tests = (await TestingRepository.getAll()).filter((t) => isCompletedTestRecord(t) && t.date && new Date(t.date) <= new Date());
  if (tests.length === 0) {
    await cancelNotification(NOTIFICATION_IDS.testingReminder);
    return { scheduled: false };
  }

  const mostRecent = [...tests].sort((a, b) => new Date(b.date) - new Date(a.date))[0];
  const resultNameById = new Map((await ResultsRegistry.getAll()).map((r) => [r.id, r.name]));
  const suggested = suggestedRoutineRetestDate(mostRecent, resultNameById);
  if (!suggested) {
    // No suggestion for the most recent test — a Positive result
    // (needs treatment/follow-up, not a routine retest reminder) or no
    // recorded result at all yet.
    await cancelNotification(NOTIFICATION_IDS.testingReminder);
    return { scheduled: false };
  }

  const dueDate = new Date(suggested);
  if (dueDate <= new Date()) {
    // Already past the suggested date by the time this ran — nothing
    // to schedule for a deadline already in the past, same reasoning
    // doxyPepSync.js uses for its own overdue case.
    await cancelNotification(NOTIFICATION_IDS.testingReminder);
    return { scheduled: false, overdue: true };
  }

  // ADDED 29 Sep 2026 (Phase 3 / A3) - device-silence, previously wired only for
  // medications.
  //
  // HONEST SCOPE, because the two look identical and are not. For refill and
  // vaccination this fixes a live bug: those schedule `at: now + 3s` and so
  // re-armed on every poll. This function does NOT - it cancels once the
  // suggested date has passed, so there is no repeat to suppress. What this
  // buys is consistency and a guard: the banner's promise now holds on all four
  // kinds, and if the scheduling path below is ever changed to re-arm (which is
  // the natural "make overdue things nag louder" change) this is already
  // correct instead of silently re-introducing the bug.
  const appPrefs = await AppPreferencesRepository.getPreferences();
  const acknowledged = normaliseAcknowledgements(
    (await AppPreferencesRepository.getPreferences()).acknowledgedReminders
  );
  if (shouldSuppressDeviceNotification(
    buildTestingSignature(await getTestingDueState()), // returns { due, dueDate }
    acknowledged, appPrefs.reminderSuppressionEnabled !== false
  )) {
    await cancelNotification(NOTIFICATION_IDS.testingReminder);
    await updateTestWidget();
    return { scheduled: false, acknowledged: true };
  }

  // Re-scheduling under the same fixed id naturally replaces whatever
  // was previously pending — logging a newer test just moves the due
  // date forward, it doesn't stack a second reminder.
  await scheduleNotification({
    id: NOTIFICATION_IDS.testingReminder,
    title: "Testing due",
    body: "Routine retest suggested around now — 3 months after your last negative test.",
    at: dueDate,
    actionTypeId: TESTING_ACTION_TYPE_ID,
    kind: "Testing reminder",
    smallIcon: moduleSmallIconName("healthcare"),
    iconColor: ACCENTS.healthcare,
  });
  await updateTestWidget();
  return { scheduled: true, dueDate };
}

export async function updateTestWidget() {
  try {
    const bridge = await getWidgetBridge();
    if (bridge && bridge.plugin.updateTest) {
      const { TestingRepository } = await import("../repositories/testingRepository");
      const { ResultsRegistry } = await import("../registries/resultsRegistry");
      const { suggestedRoutineRetestDate } = await import("./testingCalculations");

      const tests = (await TestingRepository.getAll()).filter((t) => isCompletedTestRecord(t) && t.date && new Date(t.date) <= new Date());
      if (tests.length > 0) {
        const mostRecent = [...tests].sort((a, b) => new Date(b.date) - new Date(a.date))[0];
        const resultNameById = new Map((await ResultsRegistry.getAll()).map((r) => [r.id, r.name]));
        const suggested = suggestedRoutineRetestDate(mostRecent, resultNameById);
        // FIXED 1 Oct 2026 (t063, found on a real device) - this used to pass
        // `mostRecent.date` STRAIGHT THROUGH to the native widget, so the TextView
        // rendered the raw fake-UTC storage value, e.g.
        // "2026-09-14T10:00:00.000Z". It is a stored wall-clock string with a
        // deliberate lie in the trailing Z, not something a person should ever
        // read. formatStoredDate reads it in the UTC frame, which is the frame
        // these values are stored in, so it prints the day the user actually
        // logged rather than shifting it either side of UTC.
        const lastTest = formatStoredDate(mostRecent.date);
        const retestDue = suggested
          // FIXED 30 Sep 2026 (t037) - formatted in the UTC frame because
          // `suggested` is a DAY KEY, which is a UTC-anchored calendar day by
          // definition. Formatted in local time it shows the WRONG DAY east of
          // UTC: "2026-12-01" is 1 Dec 01:00 in Sydney and prints as 2 December.
          ? formatDayKey(suggested, { weekday: true })
          : "—";

        // ADDED 18 Oct 2026 - THE YEAR IS DROPPED for this widget.
        //
        // `lastTest` and `retestDue` above are kept, not deleted: inside the app
        // the year is load-bearing, because "Dec 2026" is how a person tells next
        // year's retest from this one. On a widget it is not the same question.
        // The content box of a 2-cell widget is 77dp, and "14 Sep 2026" measured
        // about 40% wider than "14 Sep" - wide enough to be the difference between
        // fitting and truncating, which is the entire defect being fixed.
        //
        // What makes dropping it honest here rather than lossy: BOTH dates on this
        // widget are relative to the thing the widget exists to answer (when is
        // my next test), so the app is always one tap away and the year is
        // recoverable there. A date whose year actually matters - an appointment
        // months out - keeps it; see formatStoredDateNoYear's own note.
        //
        // The Redacted line is built from the year-bearing form on purpose: it is
        // the tier that must not disclose a date at all, and it says "logged" or
        // "none" regardless.
        const lastTestCompact = formatStoredDateNoYear(mostRecent.date);
        const retestDueCompact = suggested ? formatDayKeyNoYear(suggested) : "—";

        // CHANGED 2 Oct 2026 - routed through sendWidgetUpdate. lastTest is a
        // date and retestDue is a date, so both are dropped at a Redacted tier
// and the widget falls back to category + state.
        await sendWidgetUpdate(bridge, "lastTest", "updateTest", {
          lastTest: lastTestCompact,
          retestDue: retestDueCompact,
          // ADDED 21 Oct 2026 - is the next test the ROUTINE one? The card says
          // when it is due; the owner was right that it should also say what
          // kind of test it is, because a routine retest and an extra test
          // for treatment are not the same thing to act on.
          //
          // The answer is the app's own routine-retest suggestion, so it is
          // true exactly when that suggestion produced the date. A boolean,
          // so it drops at a Redacted tier with everything else that is not
          // on that tier's allowlist.
          routine: Boolean(suggested),
          category: "Testing",
          state: lastTest ? "logged" : "none",
        },
          lastTestRedactedLine(lastTest));
      } else {
        await sendWidgetUpdate(bridge, "lastTest", "updateTest", {
          lastTest: "No tests logged",
          retestDue: "-",
          routine: false,
          category: "Testing",
          state: "none",
        },
        lastTestRedactedLine(null));
      }
    }
  } catch (e) {
    console.warn("Test widget update skipped:", e);
  }
}

// ADDED — real ask: parity with Medication/DoxyPEP's own notification
// action buttons. No "done" action here — see this file's own
// notificationService.js action-type comment for why (logging a real
// test needs a real result form, not a single tap); App.jsx's due-state
// banner instead offers a "Log a test" shortcut into that real form.
export async function handleSnoozeTesting() {
  // FIXED — real bug: this used to only reschedule the native
  // notification — see this file's own getTestingDueState() comment.
  await NotificationPreferencesRepository.update({ testingSnoozedUntil: new Date(Date.now() + 30 * 60000).toISOString() });
  await scheduleNotification({
    id: NOTIFICATION_IDS.testingReminder,
    title: "Testing due",
    body: "Reminder snoozed",
    at: new Date(Date.now() + 30 * 60000),
    actionTypeId: TESTING_ACTION_TYPE_ID,
    kind: "Testing reminder",
    smallIcon: moduleSmallIconName("healthcare"),
    iconColor: ACCENTS.healthcare,
  });
  return { minutes: 30 };
}

/**
 * ADDED 5 Oct 2026 (t059 follow-on) - the Redacted line for the Last Test widget.
 *
 * ALLOWED_AT_REDACTED permits category + state for this widget, so the line says
 * whether a test is on file and nothing else. The test's own NAME and both dates
 * are dropped deliberately: a test date is a fact about when the user was sexually
 * active, which is the most identifying thing this widget could show.
 */
export function lastTestRedactedLine(lastTest) {
  return redactedWidgetLine("Testing", lastTest ? "test logged" : "none logged");
}
