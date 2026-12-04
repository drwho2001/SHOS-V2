// clinicVisitReminderSync.js
//
// PLAIN-LANGUAGE PURPOSE
// -----------------------
// Real ask: "setup reminder for clinic visit - IE actual booked
// appointment, 24 & 2h in advance (or custom)." A Clinic Visit with
// isFutureAppointment on IS the "actually booked" concept — this
// doesn't invent a new one. Same three-layer split as every other
// sync file this session: this is the one place that reads real data
// (the soonest upcoming booked visit) and decides what to schedule.
//
// TWO FIXED REMINDER SLOTS, not an arbitrary list: notificationPreferencesRepository.js
// holds exactly two independently toggleable/editable offsets (default
// 24h and 2h, matching the user's own named example exactly). That
// keeps each one mapped to its own fixed notification id — no need to
// schedule a variable number of native notifications per visit.
//
// ONLY THE SOONEST upcoming booked visit is tracked. Realistically
// there's one appointment actually on the calendar at a time; if more
// than one is booked, whichever is soonest is the one actually worth a
// countdown right now — the same "earliest" reasoning
// medicationReminderSync already uses for its own "upcoming" case.
import { ClinicVisitsRepository } from "../repositories/clinicVisitsRepository";
import { LocationsRepository } from "../repositories/locationsRepository";
import { TestingRepository } from "../repositories/testingRepository";
import { scheduleNotification, cancelNotification, NOTIFICATION_IDS, moduleSmallIconName, CLINIC_VISIT_ACTION_TYPE_ID } from "../storage/notificationService";
import { NotificationPreferencesRepository, isClinicVisitSnoozed } from "../repositories/notificationPreferencesRepository";
import { ACCENTS } from "./designTokens";
import { realTimestampFromStored, storedDayKey, localDayKey, calendarDaysBetween, formatClock12 } from "./dateInputHelpers";
import { AppPreferencesRepository } from "../repositories/appPreferencesRepository";
import { buildClinicVisitSignature, shouldSuppressDeviceNotification, normaliseAcknowledgements } from "./reminderSuppression";
import { partitionVisitsByUrgency } from "./clinicVisitShape";
import { sendWidgetUpdate } from "./widgetBridgeUpdate";
import { getWidgetBridge } from "./widgetBridge";
import { redactedWidgetLine } from "./widgetPrivacy";


/**
 * Every visit that is booked and still in the future, soonest first.
 *
 * ADDED 6 Oct 2026 so the Appointments widget can report an HONEST count.
 * `getSoonestBookedVisit()` returns one visit or null, and the widget derived
 * `count = visit ? 1 : 0` from that - so a user with three appointments booked
 * was told "1 upcoming". That is a small thing to be wrong about, but it is
 * exactly the kind of quiet inaccuracy that makes a glanceable widget lose the
 * user's trust, and the whole point of this round is that "1 upcoming" was not
 * enough to trust in the first place.
 */
export async function getUpcomingBookedVisits() {
  const nowMs = Date.now();
  const booked = (await ClinicVisitsRepository.getAll())
    .filter((v) => !v.isArchived && v.isFutureAppointment && v.date && realTimestampFromStored(v.date) > nowMs);
  return booked.sort((a, b) => realTimestampFromStored(a.date) - realTimestampFromStored(b.date));
}

export async function getSoonestBookedVisit() {
  const booked = await getUpcomingBookedVisits();
  if (booked.length === 0) return null;
  return booked[0];
}

async function syncOneSlot({ visit, enabled, hoursBefore, notificationId, label }) {
  if (!enabled || !visit) {
    await cancelNotification(notificationId);
    return { scheduled: false };
  }
  // realTimestampFromStored, not a plain new Date(visit.date): the
  // visit's date is this app's stored fake-UTC string (see
  // dateInputHelpers.js) — diffing it the plain way against a real
  // Date would shift this reminder's offset by up to an hour (BST/GMT).
  const reminderAt = new Date(realTimestampFromStored(visit.date) - hoursBefore * 3600000);
  if (reminderAt <= new Date()) {
    // Already inside this reminder's own window (or past it) by the
    // time this ran — nothing to schedule for a time already in the
    // past, same reasoning every other sync file here uses.
    await cancelNotification(notificationId);
    return { scheduled: false };
  }
  await scheduleNotification({
    id: notificationId,
    title: "Upcoming clinic appointment",
    body: `${visit.title || "Appointment"} — ${label}`,
    at: reminderAt,
    actionTypeId: CLINIC_VISIT_ACTION_TYPE_ID,
    kind: "Clinic appointment",
    smallIcon: moduleSmallIconName("healthcare"),
    iconColor: ACCENTS.healthcare,
  });
  return { scheduled: true, reminderAt };
}

export async function syncClinicVisitReminders() {
  const prefs = await NotificationPreferencesRepository.getPreferences();
  // Both slots own their notification ids until the snooze alarm fires; a
  // later sync must not cancel or overwrite them.
  if (isClinicVisitSnoozed(prefs)) return { scheduled: false, snoozed: true };
  const visit = await getSoonestBookedVisit();

  // ADDED 29 Sep 2026 (Phase 3 / A3) - device-silence, previously wired only for
  // medications. Same honest scope as testing: syncOneSlot already cancels once
  // it is inside the window, so there is no repeat to suppress here. This makes
  // the banner's promise hold on all four kinds, and covers a genuine
  // gap - there are TWO slots (A and B) each with their own notification id, so
  // a partial implementation would have left one of them buzzing after the user
  // said stop. Both are cancelled.
  const appPrefs = await AppPreferencesRepository.getPreferences();
  const acknowledged = normaliseAcknowledgements(
    (await AppPreferencesRepository.getPreferences()).acknowledgedReminders
  );
  if (shouldSuppressDeviceNotification(
    buildClinicVisitSignature(await getClinicVisitDueState()), // returns { due, visit }
    acknowledged, appPrefs.reminderSuppressionEnabled !== false
  )) {
    await cancelNotification(NOTIFICATION_IDS.clinicVisitReminderA);
    await cancelNotification(NOTIFICATION_IDS.clinicVisitReminderB);
    return { scheduled: false, acknowledged: true };
  }

  const resultA = await syncOneSlot({
    visit,
    enabled: prefs.clinicVisitReminderAEnabled,
    hoursBefore: prefs.clinicVisitReminderAHours,
    notificationId: NOTIFICATION_IDS.clinicVisitReminderA,
    label: `in ${prefs.clinicVisitReminderAHours}h`,
  });
  const resultB = await syncOneSlot({
    visit,
    enabled: prefs.clinicVisitReminderBEnabled,
    hoursBefore: prefs.clinicVisitReminderBHours,
    notificationId: NOTIFICATION_IDS.clinicVisitReminderB,
    label: `in ${prefs.clinicVisitReminderBHours}h`,
  });
  await updateClinicCardWidget(visit);
  return { visit, resultA, resultB };
}

/**
 * ADDED 5 Oct 2026 (t059) - the pre-formatted one-line wording a Redacted Clinic
 * Card widget shows, mirroring doxyPepRedactedLine().
 *
 * Deliberately says NOTHING identifying: no appointment title, no clinic, no date,
 * no location. The test COUNT survives because the Redacted rule allows category
 * presence plus a coarse count - "3 tests" names nobody - and because "is a clinic
 * appointment coming at all" is the entire question a glance at this widget asks.
 * A count of zero still reads as an answer rather than as a broken widget, which is
 * what a bare "Clinic card" would have looked like.
 */
export function clinicCardRedactedLine(tests) {
  const n = Number(tests);
  if (!Number.isFinite(n) || n <= 0) return "Clinic card - nothing due";
  return `Clinic card - ${n} test${n > 1 ? "s" : ""} booked`;
}

/**
 * The clinic's place, for the widget's location row and its Maps link.
 *
 * ADDED 21 Oct 2026, on the owner's instruction: the widget should launch
 * Maps when the location is tapped, "but ideally includes postcode,
 * address/#". The Maps tap itself already existed (the provider opens a
 * `geo:` intent with the location string), but it could only search for
 * whatever free text the visit carried - a clinic's name - so it could not
 * find the place. The visit now LINKS to a Locations record, and that record
 * carries the address and the postcode.
 *
 * PURE, and takes the locations as an argument, so it can be tested without a
 * repository: the fallback rule - a visit with no linked place keeps its own
 * free text - is the part worth pinning down, and it is the part a copy of
 * this function in a test file would not prove.
 *
 * @param {{location?: string, locationId?: string}|undefined} visit
 * @param {{id: string, name?: string, address?: string, postcode?: string}[]} locations
 * @returns {{name: string, address: string, postcode: string}}
 */
export function placeForVisit(visit, locations) {
  const fallbackName = visit?.location || "";
  const linked = (visit?.locationId ? locations || [] : []).find(
    (l) => l.id === visit.locationId
  );
  if (!linked) {
    return { name: fallbackName, address: "", postcode: "" };
  }
  return {
    name: linked.name || fallbackName,
    address: linked.address || "",
    postcode: linked.postcode || "",
  };
}

/**
 * The names of the tests linked to a visit, for the widget's "Tests:" row.
 *
 * ADDED 21 Oct 2026: the row used to carry a COUNT ("Tests: 3"), and the
 * owner asked for "tests/procedures planned for that appt" - the names are
 * the useful part. A count says there are three; the names say three of
 * what.
 *
 * PURE for the same reason as placeForVisit above: the fallback (a linked id
 * with no matching test) is the part a copied implementation would get wrong.
 *
 * @param {{linkedTestIds?: string[]}|undefined} visit
 * @param {{id: string, title?: string}[]} tests
 * @returns {string} the names, comma separated
 */
export function testNamesForVisit(visit, tests) {
  const ids = visit?.linkedTestIds || [];
  return ids
    .map((id) => (tests || []).find((t) => t.id === id)?.title)
    .filter(Boolean)
    .join(", ");
}

export async function updateClinicCardWidget(visit) {  try {
    // Self-sufficient, and NULL-SAFE - see updateAppointmentWidget above.
    //
    // FIXED 4 Oct 2026, and this was the cause of the launcher showing
    // "Can't load widget" for this widget alone while the other nine rendered.
    // Two independent paths reached it:
    //   1. `visit.linkedTestIds` was dereferenced with no null guard, so when
    //      there was no upcoming visit this threw, the surrounding catch
    //      swallowed it, and no RemoteViews was ever pushed. A host with no
    //      RemoteViews is exactly what "Can't load widget" means.
    //   2. syncClinicVisitReminders returns early when the reminder is
    //      acknowledged or suppressed, BEFORE reaching the widget push - so a
    //      suppressed reminder left this widget permanently unpushed.
    // (1) is fixed here. (2) is fixed by decoupling: syncAllWidgets calls this
    // directly, so the widget no longer depends on the reminder path at all.
    if (visit === undefined) visit = await getSoonestBookedVisit();
    const bridge = await getWidgetBridge();
    if (bridge && bridge.plugin.updateClinicCard) {
      const tests = visit?.linkedTestIds?.length || 0;
      // ADDED 21 Oct 2026 - no tests means the row is ABSENT, not a row that says
    // "None". The owner read "Tests: None" as a wrong fact, and it was: the
    // appointment simply has no tests linked, so the card should say nothing
    // about tests. An empty string is what the provider hides the row on.
    //
    // The row now carries the NAMES of the linked tests rather than a count
    // ("Tests: 3" -> "Tests: HIV, Syphilis"), because the owner asked for
    // "tests/procedures planned for that appt" and the names are the part that
    // says what. The COUNT is still sent, as `count`, because it is the one
    // number that survives a Redacted tier.
    const testRecords = tests > 0 ? await TestingRepository.getAll() : [];
    const testsStr = tests > 0 ? testNamesForVisit(visit, testRecords) : "";
      const docType = visit?.visitType || "";
      const clinicNum = visit?.clinicNumber || "";
      const nhsNum = visit?.nhsNumber || "";

      // THE CLINIC'S PLACE, resolved from the Locations registry.
      //
      // ADDED 21 Oct 2026. The visit's own `location` string is a clinic's
      // NAME ("Conifer"), and that is all it was: the app had nowhere formal
      // to put a clinic's address, so the widget's Maps tap could only search
      // for a name. A visit that links to a Locations record now carries that
      // record's address and postcode, and the Maps link searches for the
      // full address instead of the name.
      const locations = visit?.locationId ? await LocationsRepository.getAll() : [];
      const place = placeForVisit(visit, locations);

      // WHY THE PROCEDURES, on the owner's instruction ("in bigger card could
      // include tests/procedures planned for that appt"). The visit's
      // `reasonForVisit` is the clinic's own list of what the appointment is
      // for ("PrEP review", "Routine screening") - the closest thing the app
      // has to "procedures planned". It is health data, so it is a Full-tier
      // field only: it is not in ALLOWED_AT_REDACTED, and the provider hides
      // the row at a Redacted tier.
      const reason = (visit?.reasonForVisit || []).join(", ");

      // CHANGED 2 Oct 2026 - routed through sendWidgetUpdate. This widget
      // discloses more than any other: a location, a test count and a date.
      //
      // nhsNum is still sent and is still discarded by the bridge, which is
      // deliberate and load-bearing rather than an oversight - see
      // widgetPlaintextSink.test.js, which fails if it is ever written.
      await sendWidgetUpdate(bridge, "clinicCard", "updateClinicCard", {
        title: visit?.title || "No upcoming appointment",
        date: visit?.date
          ? new Date(realTimestampFromStored(visit.date)).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })
          : "",
        location: place.name,
        // The address and the postcode, as SEPARATE fields rather than one
        // composed string: the provider composes what the card shows, and it
        // shows less of it on the narrow card than on the wide one. The Maps
        // link wants all of it either way.
        locationAddress: place.address,
        locationPostcode: place.postcode,
        // The clinic's own list of what the appointment is for. Full tier only.
        reason,
        // ADDED 6 Oct 2026 - the time of day as its OWN field rather than appended
        // to `date`. The Clinic Card widget shows the date on its summary page and
        // the time on its appointment page, so neither has to parse the other's
        // string, and the owner asked for the time specifically.
        //
        // Formatted HERE rather than provider-side on purpose: a stored visit date
        // is a deliberate fake-UTC local wall-clock string (see dateInputHelpers.js),
        // so formatting it in Java would put the timezone interpretation in the one
        // file that has no business owning it.
        //
        // TWELVE HOURS, on the owner's instruction (21 Oct 2026: "12h time
        // 4.00pm not 16:00"). `toLocaleTimeString` with no `hour12` follows the
        // DEVICE locale, and this phone is 24-hour, so the card said 16:00
        // while the Next Dose card said 4:00am. formatClock12 is the same
        // format the Next Dose widget's Java uses, so the two agree.
        visitTime: visit?.date
          ? formatClock12(new Date(realTimestampFromStored(visit.date)))
          : "",
        tests: testsStr,
        docType,
        clinicNum,
        nhsNum,
        // category/count are all that survive a Redacted tier. A test count is
        // allowed deliberately: "3 tests" identifies nobody, and it is the one
        // number worth having without handing over the rest.
        category: "Clinic card",
        count: tests,
      },
      // CHANGED 5 Oct 2026 (t059) - the fifth argument is the pre-formatted
      // Redacted line. Supplied HERE rather than inside the payload because this
      // file is the only place that knows what a Clinic Card widget means;
      // widgetBridgeUpdate deliberately knows nothing about what any widget
      // displays.
      //
      // It exists at all because filtering alone was not enough, and that is the
      // lesson recorded from DoxyPEP: with only a filtered payload the provider
      // fell back to its own placeholder. Safe, but a widget that says nothing
      // about what it is for is worse than useless. A test COUNT is allowed under
      // the Redacted rule - "3 tests" identifies nobody - and it is the one number
      // worth having here, since "is a clinic visit coming" is the entire question
      // a glance at this widget is asking.
      clinicCardRedactedLine(tests)
    );
    }
  } catch (e) {
    console.warn("ClinicCard widget update skipped:", e);
  }
}

// ADDED — real ask: in-app due-state awareness, same as Medication's
// own due-meds banner. "Due" here means we're inside EITHER reminder
// slot's own window (reminderAt has passed) for the soonest booked
// visit, and the visit itself hasn't happened yet — a plain future
// booking with neither slot's window reached yet is not "due".
export async function getClinicVisitDueState() {
  const prefs = await NotificationPreferencesRepository.getPreferences();
  const visit = await getSoonestBookedVisit();
  if (!visit) return { due: false };
  const nowMs = Date.now();
  const slots = [
    { enabled: prefs.clinicVisitReminderAEnabled, hoursBefore: prefs.clinicVisitReminderAHours },
    { enabled: prefs.clinicVisitReminderBEnabled, hoursBefore: prefs.clinicVisitReminderBHours },
  ];
  const due = slots.some(
    (s) => s.enabled && realTimestampFromStored(visit.date) - s.hoursBefore * 3600000 <= nowMs
  );
  // FIXED — real bug: "Snooze 30 min" only ever rescheduled the native
  // notification — nothing here checked it, so the in-app banner never
  // actually dismissed. See notificationPreferencesRepository.js's own
  // isClinicVisitSnoozed() comment.
  if (due && isClinicVisitSnoozed(prefs)) return { due: false, visit };
  return { due, visit };
}

// ADDED — real ask: parity with Medication/DoxyPEP's own notification
// action buttons. Both fixed reminder slots share one snooze action
// rather than needing to know which specific slot fired — see this
// file's own NOTIFICATION_IDS comment: both are for the same underlying
// booked visit, so snoozing re-arms both 30 minutes out with the same
// "reminder snoozed" body, no orphaned slot either way.
export async function handleSnoozeClinicVisit() {
  const visit = await getSoonestBookedVisit();
  const body = visit ? `${visit.title || "Appointment"} — reminder snoozed` : "Reminder snoozed";
  const at = new Date(Date.now() + 30 * 60000);
  // FIXED — real bug: this used to only reschedule the native
  // notification — see this file's own getClinicVisitDueState() comment.
  await NotificationPreferencesRepository.update({ clinicVisitSnoozedUntil: at.toISOString() });
  await scheduleNotification({
    id: NOTIFICATION_IDS.clinicVisitReminderA,
    title: "Upcoming clinic appointment",
    body,
    at,
    actionTypeId: CLINIC_VISIT_ACTION_TYPE_ID,
    kind: "Clinic appointment",
    smallIcon: moduleSmallIconName("healthcare"),
    iconColor: ACCENTS.healthcare,
  });
  await scheduleNotification({
    id: NOTIFICATION_IDS.clinicVisitReminderB,
    title: "Upcoming clinic appointment",
    body,
    at,
    actionTypeId: CLINIC_VISIT_ACTION_TYPE_ID,
    kind: "Clinic appointment",
    smallIcon: moduleSmallIconName("healthcare"),
    iconColor: ACCENTS.healthcare,
  });
  return { minutes: 30 };
}

/**
 * ADDED 5 Oct 2026 (t059 follow-on) - the Redacted line for the Appointments
 * widget, the sibling of clinicCardRedactedLine below.
 *
 * ALLOWED_AT_REDACTED permits category + count. The appointment's own TITLE is
 * dropped: titles are free text typed by the user and routinely contain the
 * clinic's specialty, which identifies the visit far more than a count does.
 */
/**
 * The Redacted line for the Appointments widget.
 *
 * CHANGED 6 Oct 2026, from the owner's report that "Appointments - 1 upcoming"
 * gave them no confidence the widget was worth having. A bare count answers "is
 * anything on" without answering "do I need to do anything about it", and a
 * glanceable widget that only answers the first question is one nobody glances
 * at.
 *
 * The fix is a RELATIVE day bucket on the soonest booked visit, which stays
 * inside the Redacted rule: elapsed time rather than absolute time, the same
 * distinction already made for the medication and DoxyPEP countdowns in
 * widgetPrivacy.js. "in 3 days" is true only right now and reveals no routine;
 * "Tue 14 Oct at 09:30" is a fact about the user's calendar and reveals the
 * clinic, the specialty and the hour they are usually there.
 *
 * It is deliberately a BUCKET, not an exact figure. "in 3 days" carries the
 * reassurance without being the kind of precise number that adds identifying
 * information back.
 *
 * `nextDate` is the visit's STORED (fake-UTC) date, and the day maths goes
 * through storedDayKey + localDayKey + calendarDaysBetween rather than elapsed
 * milliseconds - this repo has been bitten by dividing a span by 86400000 across
 * a DST boundary, and it is the recorded rule for exactly this shape.
 */
