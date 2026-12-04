// vaccinationReminderSync.js
//
// PLAIN-LANGUAGE PURPOSE
// -----------------------
// Real gap found auditing the full notification system (16 Sep 2026):
// every other real reminder type (Medication/DoxyPEP/Testing/Refill/
// Clinic-visit) already has its own *ReminderSync.js file — Vaccinations
// never got one at all, despite vaccinationRepository.js's own real
// `nextDue` field (already used for multi-dose courses like Hepatitis
// A/B) being exactly the kind of date this app's other reminder types
// already alert on. Deliberately simpler than Medication's own
// adaptive/fixed-timing + streak/adherence machinery, per the real ask
// that this doesn't need feature parity — a vaccination due-date has
// no "dose interval" or "streak" concept, just a single date not to
// miss. Same three-layer split and single-fixed-slot shape as
// testingReminderSync.js: one place reads real data and decides what
// to schedule, no separate calculation file needed for something this
// simple.
import { VaccinationRepository } from "../repositories/vaccinationRepository";
import { scheduleNotification, cancelNotification, NOTIFICATION_IDS, moduleSmallIconName, VACCINATION_ACTION_TYPE_ID } from "../storage/notificationService";
import { NotificationPreferencesRepository, isVaccinationSnoozed } from "../repositories/notificationPreferencesRepository";
import { ACCENTS } from "./designTokens";
import { soonestDueVaccination } from "./vaccinationCalculations";
import { AppPreferencesRepository } from "../repositories/appPreferencesRepository";
import { buildVaccinationSignature, shouldSuppressDeviceNotification, normaliseAcknowledgements } from "./reminderSuppression";
import { shouldAnnounceDue, markDueAnnounced, clearDueAnnounced } from "./dueNotificationOnce";

// nextDue is a plain "YYYY-MM-DD" calendar date (a <input type="date">
// value — see SHOS_Vaccinations_Prototype.jsx's own isOverdue(), which
// compares it as a plain string), not this app's fake-UTC full-datetime
// convention (dateInputHelpers.js) — there's no time-of-day recorded at
// all. Scheduling at a fixed 9am local on that date is an honest
// "sometime that day" reminder, not a claim of precision the underlying
// data doesn't actually have.
function nextDueAsDate(nextDue) {
  // Sliced to the first 10 characters deliberately. nextDue is a plain
  // "YYYY-MM-DD" calendar date, but real records - including this app's own
  // seed data until 25 Sep 2026 - can hold a full ISO string like
  // "2026-10-16T10:00:00.000Z", and appending "T09:00:00" to one of those
  // silently yields an Invalid Date rather than throwing, so a reminder
  // would just quietly never schedule. Taking the date part handles both
  // shapes and can't itself become invalid.
  const day = String(nextDue).slice(0, 10);
  return new Date(`${day}T09:00:00`);
}

// CHANGED 26 Sep 2026 — the soonest-due selection now lives in
// vaccinationCalculations.js, which derives the date from the per-dose
// series. It used to read the top-level v.nextDue here, but
// migrateLegacyVaccinationFields() deletes that field when it moves the
// value into doses[].nextDue - so this filter matched nothing and every
// vaccine reminder silently stopped firing.
//
// The helper returns { vaccination, nextDue } rather than the bare record,
// so a caller cannot accidentally read a date off an object that no longer
// has one.

// Pure "is a vaccination due right now" read, shared by
// syncVaccinationReminders (decides whether to schedule) and App.jsx's
// in-app due-state banner — same shape as every other reminder type's
// own getXDueState().
export async function getVaccinationDueState() {
  const soonest = soonestDueVaccination(await VaccinationRepository.getAll());
  if (!soonest) return { due: false };
  const dueDate = nextDueAsDate(soonest.nextDue);
  if (isVaccinationSnoozed(await NotificationPreferencesRepository.getPreferences())) {
    return { due: false, vaccination: soonest.vaccination, dueDate };
  }
  return { due: dueDate <= new Date(), vaccination: soonest.vaccination, dueDate };
}

export async function syncVaccinationReminders() {
  const prefs = await NotificationPreferencesRepository.getPreferences();
  if (!prefs.vaccinationReminderEnabled) {
    await cancelNotification(NOTIFICATION_IDS.vaccinationReminder);
    clearDueAnnounced("vaccination");
    return { scheduled: false };
  }
  // A snooze owns the same notification id until its own alarm fires. The
  // next 60s sync must not cancel or overwrite it (refill already does this).
  if (isVaccinationSnoozed(prefs)) return { scheduled: false, snoozed: true };

  const soonest = soonestDueVaccination(await VaccinationRepository.getAll());
  if (!soonest) {
    await cancelNotification(NOTIFICATION_IDS.vaccinationReminder);
    clearDueAnnounced("vaccination");
    return { scheduled: false };
  }

  const dueDate = nextDueAsDate(soonest.nextDue);
  // Already past due by the time this ran — schedule a few seconds
  // out, same "already due" pattern medicationReminderSync/
  // refillReminderSync use, rather than a future timestamp that's
  // actually in the past.
  const at = dueDate <= new Date() ? new Date(Date.now() + 3000) : dueDate;

  // ADDED 29 Sep 2026 (Phase 3 / A3). Same real bug as refill, same cause: `at`
  // is 3 seconds out whenever the dose is already due, and this runs on the
  // 60s poll, so an overdue vaccination re-armed the notification endlessly
  // while the banner said it was dealt with. The signature carries the due
  // DATE as well as the id, so acknowledging this dose does not silence the
  // booster six months out - which is the bug the vaccination signature
  // originally shipped with.
  // The shape passed here MUST be the one the banner passes, or the two
  // fingerprints differ and the comparison can never match - silently, and
  // looking exactly like "the user acknowledged but we ignored it". The banner
  // is handed `getVaccinationDueState()`'s `{ due, vaccination, dueDate }`;
  // `soonest` is `{ vaccination, nextDue }`, so dueDate is rebuilt from the same
  // `nextDueAsDate` call the banner uses, and `due` is the same comparison the
  // banner's own state would have made.
  //
  // `due` is load-bearing, not decoration. buildVaccinationSignature requires
  // it, because a booster due in six months still has an id and a dueDate and
  // would otherwise produce a fingerprint - and the banner would show for six
  // months early. Omitting it here is worse than it looks: suppression would
  // simply never fire, which reads as "the acknowledgement is being ignored"
  // rather than as a bug in a signature.
  const appPrefs = await AppPreferencesRepository.getPreferences();
  const acknowledged = normaliseAcknowledgements(
    (await AppPreferencesRepository.getPreferences()).acknowledgedReminders
  );
  const signature = buildVaccinationSignature({
    due: dueDate <= new Date(),
    vaccination: soonest.vaccination,
    dueDate,
  });
  if (shouldSuppressDeviceNotification(
    signature,
    acknowledged, appPrefs.reminderSuppressionEnabled !== false
  )) {
    await cancelNotification(NOTIFICATION_IDS.vaccinationReminder);
    clearDueAnnounced("vaccination");
    return { scheduled: false, acknowledged: true };
  }

  // Overdue vaccinations schedule at now+3s on every 60s poll, mount and
  // delivery. Without this guard the phone buzzed continuously while the
  // dose was still outstanding — the same bug meds and refill already fixed.
  if (!shouldAnnounceDue("vaccination", signature)) {
    return { scheduled: false, alreadyAnnounced: true };
  }

  await scheduleNotification({
    id: NOTIFICATION_IDS.vaccinationReminder,
    title: "Vaccination due",
    body: `${soonest.vaccination.vaccine || soonest.vaccination.title || "Vaccine dose"} — next dose due`,
    at,
    actionTypeId: VACCINATION_ACTION_TYPE_ID,
    kind: "Vaccination reminder",
    smallIcon: moduleSmallIconName("healthcare"),
    iconColor: ACCENTS.healthcare,
  });
  markDueAnnounced("vaccination", signature);
  return { scheduled: true, dueDate };
}

// ADDED — real ask: parity with Testing/Clinic-visit's own snooze
// action. No "done" action here for the same reason those two have
// none — logging a real vaccination dose needs a real form (vaccine/
// site/date), not a single tap; App.jsx's due-state banner instead
// offers a "View" shortcut into that real record.
export async function handleSnoozeVaccination() {
  await NotificationPreferencesRepository.update({ vaccinationSnoozedUntil: new Date(Date.now() + 30 * 60000).toISOString() });
  await scheduleNotification({
    id: NOTIFICATION_IDS.vaccinationReminder,
    title: "Vaccination due",
    body: "Reminder snoozed",
    at: new Date(Date.now() + 30 * 60000),
    actionTypeId: VACCINATION_ACTION_TYPE_ID,
    kind: "Vaccination reminder",
    smallIcon: moduleSmallIconName("healthcare"),
    iconColor: ACCENTS.healthcare,
  });
  return { minutes: 30 };
}
