// medicationReminderSync.js
//
// PLAIN-LANGUAGE PURPOSE
// -----------------------
// Real ask, 26 Aug 2026: custom medication reminder notifications,
// styled on TakeYourPills/Medisafe's own Take/Snooze/Skip pattern
// (confirmed via their real store listings, not guessed) — "Take
// all", "Skip until tomorrow", "Remind in 30 min". Same three-layer
// split as doxyPepSync.js: pure calculation lives in
// medicationCalculations.js, generic scheduling lives in
// notificationService.js, this file is the one place that reads real
// data and decides what to actually schedule.
//
// SCOPE: originally daily-pattern medications only, per the user's
// explicit "base it on daily meds" (26 Aug 2026) — PRN was excluded
// because it has no fixed due time to remind about at all, which still
// holds. Custom-interval (every-N-days) medications were excluded then
// as a scope cut, not a limitation — medicationCalculations.js's own
// isDoseLockedOut()/lockoutEndsAt() already computed a real interval
// for them via effectiveDoseIntervalHours() the whole time, this file
// just never asked. EXTENDED 10 Sep 2026, a real live-audit finding:
// the seed data has an actual every-14-days medication (Testosterone),
// which was silently getting zero reminder coverage — now included on
// exactly the same Take/Skip/Snooze machinery as daily meds, no new
// code paths needed since the calculation layer already treated both
// uniformly.
import { MedicationRepository } from "../repositories/medicationRepository";
import { MedicationPreferencesRepository, isSkippedToday, isDoseSnoozed } from "../repositories/medicationPreferencesRepository";
import { LogRepository } from "../repositories/logRepository";
import { lockoutEndsAt, getNextNotificationTime, latestLogOfType } from "./medicationCalculations";
import { scheduleNotification, cancelNotification, registerNotificationActionTypes, NOTIFICATION_IDS, MEDICATION_ACTION_TYPE_ID, moduleSmallIconName } from "../storage/notificationService";
import { ACCENTS } from "./designTokens";
import { nowAsStoredDateTime } from "./dateInputHelpers";
import { sendWidgetUpdate } from "./widgetBridgeUpdate";
import { getWidgetBridge } from "./widgetBridge";
import { redactedWidgetLine } from "./widgetPrivacy";
import { buildMedsSignature, shouldSuppressDeviceNotification, normaliseAcknowledgements } from "./reminderSuppression";
import { shouldAnnounceDue, markDueAnnounced, clearDueAnnounced } from "./dueNotificationOnce";


// ADDED 3 Sep 2026 — exported (was module-private) — real ask: "clear
// notification awareness" needs an in-app "medication due" banner
// (App.jsx), reading the exact same due/upcoming state the real
// reminder notifications are scheduled from, so the two can never
// disagree with each other.
export async function getDailyMedsState() {
  const meds = (await MedicationRepository.getAll()).filter((m) =>
    !m.isArchived && (m.usagePattern === "daily" || (m.usagePattern === "custom" && m.scheduleIntervalDays))
  );
  const prefs = await MedicationPreferencesRepository.getPreferences();

  const due = [];
  const upcoming = [];
  for (const med of meds) {
    if (isSkippedToday(prefs, med.id)) continue;
    // FIXED — real bug: "Snooze 30 min" rescheduled the native
    // notification but never checked here, so the in-app banner
    // re-showed the exact same medication as due a moment later. Same
    // check as isSkippedToday above, just a shorter horizon.
    if (isDoseSnoozed(prefs, med.id)) continue;
    const logs = await LogRepository.getForMedication(med.id);
    const lastDose = latestLogOfType({ logs }, "dose");
    const unlockAt = lastDose ? getNextNotificationTime(med, lastDose.date, prefs.reminderTimingMode) : null;
    if (!lastDose || !unlockAt || unlockAt <= new Date()) {
      // ADDED 28 Sep 2026 (Phase 3) - `_dueSince` identifies WHICH due
      // instance this is, which is what lets a reminder acknowledgement mean
      // "stop telling me about this dose" rather than "stop telling me about
      // this medication, forever".
      //
      // Without it a signature could only be built from the medication id, and
      // a once-daily medication acknowledged as due this morning would still
      // produce the identical signature tomorrow morning - so the user would
      // never be reminded of tomorrow's dose. Every dose has to be a distinct
      // instance, and the last-dose timestamp is what makes it one.
      //
      // A SPREAD, not a mutation: these are the repository's own objects and
      // adding a field to them in place would leak into anything else holding
      // the same reference. Every existing caller is unaffected - the record
      // still has id, name and every other field it had.
      //
      // Null when the medication has never been dosed, in which case there is
      // no occurrence to distinguish and the id alone stands. Deliberate: see
      // buildMedsSignature's own comment.
      due.push({ ...med, _dueSince: lastDose ? lastDose.date : null });
    } else {
      upcoming.push({ med, unlockAt });
    }
  }
  // SORTED BY WHEN EACH DOSE UNLOCKS, so the first entry is the soonest.
  //
  // CHANGED 21 Oct 2026. This array was in the REPOSITORY'S order, and
  // `upcoming[0]` - the medication the widget counts down to, and the one it
  // names - was therefore whichever medication the repository happened to list
  // first, not the one whose dose comes next. The card could count down to
  // the wrong medication's time. Sorting here fixes the countdown and the
  // name list with one rule, and the reminder scheduler and the in-app banner
  // read the same state and do not care about its order.
  return { due, upcoming: upcoming.sort((a, b) => a.unlockAt - b.unlockAt) };
}

export async function syncMedicationReminders() {
  const prefs = await MedicationPreferencesRepository.getPreferences();
  if (!prefs.doseRemindersEnabled) {
    await cancelNotification(NOTIFICATION_IDS.medicationReminder);
    return { scheduled: false };
  }

  await registerNotificationActionTypes();

  const { due, upcoming } = await getDailyMedsState();

  // ADDED 28 Sep 2026 (Phase 3) — a "don't remind me about this" that covered
  // the device has to actually withdraw the notification, not just hide the
  // banner. Scoped by the due-content fingerprint, so it is only ever the
  // CURRENT instance that is silenced: take the dose, or wait for the next
  // one, and the signature changes and scheduling resumes normally. A blanket
  // "user said don't remind me about PrEP" flag would have been a medication
  // app quietly deciding a dose doesn't matter, which is exactly the line this
  // project never crosses.
  const { AppPreferencesRepository } = await import("../repositories/appPreferencesRepository");
  const appPrefs = await AppPreferencesRepository.getPreferences();
  const acknowledged = normaliseAcknowledgements(appPrefs.acknowledgedReminders);
  if (shouldSuppressDeviceNotification(buildMedsSignature(due), acknowledged, appPrefs.reminderSuppressionEnabled !== false)) {
    await cancelNotification(NOTIFICATION_IDS.medicationReminder);
    clearDueAnnounced("meds");
    await updateRefillWidget();
    return { scheduled: false, acknowledged: true };
  }

  // A due instance is announced ONCE per app process. checkDueMeds runs on
  // mount, on every reminder delivery, on visibility resume and on the 60s
  // poll; without this guard a delivered reminder re-armed itself at +3s and
  // the phone (and paired watch) buzzed continuously while the app was open.
  if (due.length === 0) clearDueAnnounced("meds");

  if (due.length > 0) {
    const signature = buildMedsSignature(due);
    if (!shouldAnnounceDue("meds", signature)) {
      await updateRefillWidget();
      return { scheduled: false, alreadyAnnounced: true };
    }
    // Already due right now — schedule for a few seconds out (Capacitor
    // needs a future time; "immediately" isn't a valid schedule).
    const names = due.map((m) => m.name).join(", ");
    await scheduleNotification({
      id: NOTIFICATION_IDS.medicationReminder,
      title: "Medication due",
      body: `${names} — due now`,
      at: new Date(Date.now() + 3000),
      actionTypeId: MEDICATION_ACTION_TYPE_ID,
      kind: "Medication reminder",
      smallIcon: moduleSmallIconName("medication"),
      iconColor: ACCENTS.medication,
      // NOTE: @capacitor/local-notifications has no `url` field — this is
      // ignored on native. The real cold-start handoff is in
      // MainActivity.onCreate(), which tags the "Take all" action intent with
      // this same URI so App.jsx's getLaunchUrl() handler sees it. Kept here
      // as the documented contract and for any platform that does honour it.
      url: "com.shos.app://medication/take-all",
    });
    markDueAnnounced("meds", signature);
    await updateRefillWidget();
    return { scheduled: true, due };
  }

  if (upcoming.length > 0) {
    const earliest = upcoming.reduce((a, b) => (a.unlockAt < b.unlockAt ? a : b));
    await scheduleNotification({
      id: NOTIFICATION_IDS.medicationReminder,
      title: "Medication due soon",
      body: `${earliest.med.name} — due at ${new Date(earliest.unlockAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`,
      at: earliest.unlockAt,
      actionTypeId: MEDICATION_ACTION_TYPE_ID,
      kind: "Medication reminder",
      smallIcon: moduleSmallIconName("medication"),
      iconColor: ACCENTS.medication,
      url: "com.shos.app://medication/take-all",
    });
    await updateRefillWidget();
    return { scheduled: true, upcoming: earliest };
  }

  // No daily meds at all — nothing to schedule, and nothing stale
  // should be left pending either.
  await cancelNotification(NOTIFICATION_IDS.medicationReminder);
  await updateRefillWidget();
  return { scheduled: false };
}

export async function updateRefillWidget() {
  try {
    // FIXED 30 Sep 2026 (audit) — this had THREE stacked defects and the
    // combination was completely silent.
    //
    //   const { getRefillDueMedications } = await import("./medicationCalculations");
    //   ...
    //   const refillDue = getRefillDueMedications(meds, prefs);
    //
    // 1. WRONG MODULE. medicationCalculations.js does not export
    //    getRefillDueMedications at all — it lives in ./refillReminderSync,
    //    which is where every other caller in the codebase already imports it
    //    from (App.jsx, and refillReminderSync's own internal uses).
    // 2. NOT AWAITED. The real function is async and loads its own data.
    // 3. WRONG ARITY. It takes no arguments at all, so `meds` and `prefs` were
    //    both passed to a function that ignores them.
    //
    // The TypeError from (1) was thrown on line 181 and swallowed by the
    // catch at the bottom of this function — so everything AFTER it never ran,
    // including `bridge.plugin.updateNextDose` a few lines below. That means the
    // next-dose widget, which CLAUDE.md records as "wired, masked by default",
    // has still never once displayed anything: the wiring shipped, the comment
    // described it as working, and the only proof was that the code existed.
    //
    // This is the third recorded instance in this repo of a fix being recorded
    // as shipped on the strength of the code being present rather than having
    // been run. The difference here is that it is also the third instance of
    // that stale claim being acted on.
    const { getRefillDueMedications } = await import("./refillReminderSync");

    // Awaited, and called with no arguments — the real signature. `meds` and
    // `prefs` are gone entirely rather than left passed-and-ignored, because
    // two of the three repositories they needed were imported solely for a
    // call that never happened.
    const { getRefillWidgetSummary } = await import("./refillReminderSync");
    const { count, nextRefill, nextRefillDue, headline } = await getRefillWidgetSummary();

      const bridge = await getWidgetBridge();
  if (bridge && bridge.plugin.updateRefill) {
        // CHANGED 2 Oct 2026 - routed through sendWidgetUpdate so the stored
        // tier actually applies. Before this, the "Redacted" option in Settings
        // changed nothing at all for this widget.
        //
        // `headline` is the card's one-word answer - "Soon" or "None" - and it
        // is computed from the same stock projection as the lines beside it.
        //
        // `nextRefillDue` is the medication that needs reordering NOW, which the
        // card shows BRIGHT while the rest of the medications are dim. This
        // file and refillReminderSync.js BOTH push the Refills widget - the
        // duplication is documented in both - so a field added to one has to be
        // added to the other, or the widget shows whichever the last pusher
        // sent.
        await sendWidgetUpdate(bridge, "refillDue", "updateRefill", { count, nextRefill, nextRefillDue, headline },
          refillRedactedLine(count));
        }

    // The next-dose widget had a provider, a layout, a manifest receiver and a
    // bridge method, and no caller anywhere in src/ - so it has never once
    // displayed anything. Wired here because this function already runs on
    // every medication-state recompute.
    //
      // Masked by default was the owner's explicit decision on 29 Sep, and it is
      // now REVERSED - see widgetPrivacy.js for why the owner changed it. This
      // comment is kept rather than deleted because "the setting that decides
      // this lives in Settings, not here" is the part worth preserving: a
      // hardcoded `medName: ""` in this file is exactly what made the tier
      // inert, since no preference could ever reach it.
      if (bridge && bridge.plugin.updateNextDose) {
        const state = await getDailyMedsState();
        const next = state.upcoming[0];
        const nextUnlock = next?.unlockAt;
        // EVERY medication in the soonest slot, not just the first.
        //
        // ADDED 7 Oct 2026, from the owner reporting that only Sertraline ever
        // appeared while they also take Vitamin D and PrEP. Cause: this took
        // state.upcoming[0] and discarded the rest.
        //
        // The rule it restores is the owner's, and it is an invariant rather than
        // a preference: "if a next dose is scheduled / going to be alerted /
        // notification fired, then it should definitely appear on next dose
        // widget." Anything that raises a reminder must be visible here.
        //
        // Worth being explicit about why this could not diverge: both the widget
        // and the reminder scheduler read the SAME getDailyMedsState(), so there
        // was never any risk of the two disagreeing about WHICH medications
        // qualify. The defect was purely that one of them displayed the first
        // entry and dropped the others.
        //
        // EVERY MEDICATION WITH A DOSE PENDING, BY NAME, on the owner's
        // instruction (21 Oct 2026): "next dose, if space list all meds not
        // just +2".
        //
        // The card used to name the soonest medication and COUNT the rest
        // ("Sertraline +2"). That was a space-saving compromise, and it cost
        // the thing that mattered: a count says how many medications are
        // pending and not WHICH ones, and the owner's own rule is that
        // anything which will alert must be visible on this widget.
        //
        // The names are in TIME ORDER - getDailyMedsState now sorts the
        // upcoming doses by when they unlock - and the doses already due come
        // first, because a dose that is due now is more urgent than any
        // future one.
        //
        // What this gives up: the number of doses each medication still has.
        // "Sertraline +2" said there were two more; "Sertraline" does not. The
        // line is autosized between 14sp and 11sp, so three names fit at the
        // width the card has; a fourth is where the space runs out.
        //
        // The names are TRIMMED, because a medication whose name was typed
        // with a trailing space came out as "Sertraline, PrEP , Vitamin D" -
        // the space came with the name, and the card is the wrong place to
        // discover it.
        const medLabel = [
          ...state.due.map((m) => (m.name || "").trim()),
          ...state.upcoming.map((u) => (u.med?.name || "").trim()),
        ]
          .filter(Boolean)
          .join(", ");
        // The countdown TARGET, as EPOCH MILLISECONDS.
        //
        // FIXED 20 Oct 2026, found on the device: this was `nextUnlock || null`,
        // and `unlockAt` is a Date - so the value crossed the bridge as an ISO
        // STRING. On the native side `call.getLong("countdownAt", 0L)` cannot
        // parse a string, so it returned its 0 default, and the provider's
        // countdown branch never ran.
        //
        // The consequence was that the Next Dose widget's RING and its live
        // COUNTDOWN have never once rendered. It looked fine: the provider's
        // "due now" branch sets a full ring without needing a target at all, so
        // the ring appeared whenever a dose was already due, and the defect only
        // showed in the SCHEDULED state - where the card showed a time with no
        // ring around it, exactly as the device screenshot shows.
        //
        // This is the repo's own rule about a value crossing a bridge: it must
        // have ONE type, and the test must take that type from the real
        // producer. The producer is getNextNotificationTime(), which returns a
        // Date; the consumer wants epoch millis. So the conversion happens HERE,
        // once, and everything downstream - the payload AND the Redacted line -
        // reads the same number.
        const now = Date.now();
        const countdownAt = nextUnlock ? nextUnlock.getTime() : 0;
        await sendWidgetUpdate(bridge, "nextDose", "updateNextDose", {
          // CHANGED - was `medName: ""`, hardcoded, which is why no setting could
          // ever reveal the name. The owner now wants it: this is the widget you
          // look at to know whether to take something, and a blank label made it
          // useless. It is still a tier decision, not a hardcoded one.
          medName: medLabel,
          nextDoseTime: state.due.length
            ? (state.due.length > 1 ? `${state.due.length} due now` : "Dose due now")
            : nextUnlock
              ? `Next at ${new Date(nextUnlock).toTimeString().slice(0, 5)}`
              : "",
          // category/state are what survive a Redacted tier, so the widget shows
          // "Medication - due now" instead of going blank and looking broken.
          category: "Medication",
          state: state.due.length ? "due now" : "scheduled",
          // CHANGED 2 Oct 2026 - routed through sendWidgetUpdate so the Redacted
          // and Off tiers in Settings now reach this widget at all.
          // The EPOCH, not the Date - see the note above.
          countdownAt,
          // The count of DUE medications, deliberately separate from medName.
          //
          // A Redacted tier shows none of this - the redacted line below carries
          // only category and coarse state - so a number that names how many
          // things are outstanding must never be smuggled through the Redacted
          // allowlist. ALLOWED_AT_REDACTED permits category, count and coarse
          // state, but a count of someone's medications is not a count of records
          // in the same sense, and forwarding it would let the provider render a
          // medication count while the tier says it is hiding medication detail.
          // The provider ignores unknown fields, so this is a Full-tier value.
          dueCount: state.due.length,
          upcomingCount: state.upcoming.length,
        },
          // ADDED 7 Oct 2026 - the Redacted line now reflects that more than one
          // medication is in play, so a user with three tracked meds is not shown
          // a card that implies only the first exists. Count only: the rule allows
          // a coarse count precisely because "3 medications" names nobody.
          //
          // The SAME epoch the payload carries, not the Date: one type for one
          // value, so the line and the widget can never disagree about which
          // instant they are describing.
          nextDoseRedactedLine(countdownAt, now, state.due.length + state.upcoming.length));
      }
  } catch (e) {
    // CHANGED 30 Sep 2026 (audit) — this catch is the reason the bug above was
    // invisible for so long, and the reason is worth recording. Its comment
    // said "Widget bridge not available (web) — ignore", so a TypeError thrown
    // three lines earlier by a bad import was logged at `debug` level, which is
    // below the threshold anyone looks at, and then execution fell through to
    // the end of the function - skipping everything below, including the
    // next-dose widget update. The catch is still correct (web genuinely has no
    // bridge, and throwing would break the web build), so the fix is to make the
    // failure VISIBLE rather than to remove the safety net.
    //
    // Deliberately console.warn and not console.error: the web case really is
    // expected and should not look like a defect, but warn is visible by default
    // where debug was not, so a real error stops being indistinguishable from a
    // missing bridge.
    console.warn("Widget update skipped:", e);
  }
}

// Handlers for the three real actions — called from the app-level
// notification action listener (App.jsx, a genuine cross-cutting
// concern since a notification tap can happen regardless of which
// screen is currently open, same reasoning as the hardware back
// button living there).
// CHANGED 3 Sep 2026 — real ask: "clear notification awareness" — now
// returns what actually happened (which medications, or the snooze
// length) instead of nothing, so a caller (App.jsx's in-app due-meds
// banner, or its notification-action listener) can show a real,
// specific confirmation — "Vitamin D3 logged", not just a silent
// state change with no visible acknowledgment anywhere.
export async function handleTakeAll() {
  const { due } = await getDailyMedsState();
  const names = due.map((m) => m.name);
  await cancelNotification(NOTIFICATION_IDS.medicationReminder);
  // nowAsStoredDateTime(), not new Date().toISOString() — real bug
  // found auditing notification gaps: this stored a genuine real-UTC
  // timestamp while every other dose-logging path in this app (the
  // manual "Log dose" button, fixed earlier this session) stores this
  // app's own fake-UTC convention (see dateInputHelpers.js). A dose
  // logged by tapping Take here would display up to 1h off during BST,
  // and would feed WRONG into isDoseLockedOut/lockoutEndsAt's own
  // realTimestampFromStored() call (medicationCalculations.js), which
  // assumes every stored dose date follows the fake-UTC convention.
  const timestamp = nowAsStoredDateTime();
  for (const m of due) await LogRepository.create({ medicationId: m.id, type: "dose", delta: -m.unitsPerDose, date: timestamp });
  await syncMedicationReminders();
  return { medications: names };
}

export async function handleSkipToday() {
  const { due } = await getDailyMedsState();
  const names = due.map((m) => m.name);
  for (const m of due) await MedicationPreferencesRepository.skipUntilTomorrow(m.id);
  syncMedicationReminders();
  return { medications: names };
}

export async function handleSnooze() {
  const prefs = await MedicationPreferencesRepository.getPreferences();
  // FIXED — real bug found live: this only ever rescheduled the
  // native notification — nothing persisted a "snoozed until" fact
  // the way handleSkipToday's own skipUntilTomorrow() call above
  // does, so the in-app banner's next due-check (getDailyMedsState())
  // found the exact same medications still due and never actually
  // dismissed. Same "snooze applies to whatever's currently showing
  // on the banner" shape as handleSkipToday.
  const { due } = await getDailyMedsState();
  for (const m of due) await MedicationPreferencesRepository.snoozeDose(m.id, prefs.snoozeMinutes);
  scheduleNotification({
    id: NOTIFICATION_IDS.medicationReminder,
    title: "Medication due",
    body: "Reminder snoozed",
    at: new Date(Date.now() + prefs.snoozeMinutes * 60000),
    actionTypeId: MEDICATION_ACTION_TYPE_ID,
    kind: "Medication reminder",
      smallIcon: moduleSmallIconName("medication"),
      iconColor: ACCENTS.medication,
  });
  return { minutes: prefs.snoozeMinutes };
}

/**
 * ADDED 5 Oct 2026 (t059 follow-on) - the Redacted line for the Next Dose widget.
 *
 * The medication NAME is the most disclosing field on any of the ten widgets, and
 * this widget DEFAULTS to Full precisely because the owner chose to see it. At a
 * Redacted tier the name goes and the COUNTDOWN stays: per ALLOWED_AT_REDACTED,
 * countdownAt is allowed, because elapsed time discloses strictly less than the
 * wall-clock time it replaces.
 */
export function nextDoseRedactedLine(countdownAt, now = Date.now(), medCount = 1) {
  // FIXED 6 Oct 2026, from the owner's phone: this widget read "Medication - in
  // 497595h 0m". `countdownAt` is the ABSOLUTE instant the dose unlocks
  // (`unlockAt`, passed straight through as `countdownAt`), so dividing it by
  // 60000 has been printing HOURS SINCE 1970 rather than hours remaining, for
  // every user, at every dose, for as long as this line has existed.
  //
  // It is a one-character class of mistake and it was invisible for a month
  // because the number is plausible-looking: it is an integer, it is formatted
  // like every other countdown in the app, and only its magnitude is wrong. The
  // sibling function in doxyPepSync.js already subtracted Date.now() and read
  // correctly, which is why only this widget showed it - see its own
  // doxyPepRedactedLine() for the working shape.
  //
  // `now` is a PARAMETER, not a bare Date.now(), so a test can pin the clock.
  // The suite's other clock tests already record why: a margin makes a test pass
  // that would fail for the wrong reason, and a pinned clock makes the answer
  // the same at 04:48 as at 11:15.
// > 1, else null. The count is inlined into each literal below rather than
    // built into a `count` variable and interpolated: the redaction guard checks
    // the WORDS in each literal, and `${count}` hides words behind an expression it
    // cannot follow. The first version did exactly that and its own guard rejected
    // the shipped line, which is the trap this repo documents repeatedly - a guard
    // that reads code it cannot resolve.
    const n = Number.isFinite(Number(medCount)) && Number(medCount) > 1 ? Number(medCount) : null;
    const target = Number(countdownAt);
    if (!Number.isFinite(target) || target <= 0) {
      return redactedWidgetLine("Medication", n ? `none due - ${n} meds` : "none due");
    }
    const remainingMs = target - Number(now);
    if (remainingMs <= 0) {
      return redactedWidgetLine("Medication", n ? `due now - ${n} meds` : "due now");
    }

  // Days, not hours, past 24h. "in 960h" is the same kind of unreadable as the
  // bug above: a number too large to be useful at a glance is functionally
  // indistinguishable from no information at all, which is the state this widget
  // was in. A next dose more than a day away is also the scheduled, non-urgent
  // case, so a coarse bucket is the honest reading of it as well as the legible one.
const mins = Math.floor(remainingMs / 60000);
    const days = Math.floor(mins / (60 * 24));
    if (mins >= 60 * 24) {
      return redactedWidgetLine("Medication", n ? `in ${days}d - ${n} meds` : `in ${days}d`);
    }
    const hours = Math.floor(mins / 60);
    if (hours > 0) {
      return redactedWidgetLine(
        "Medication",
        n ? `in ${hours}h ${mins % 60}m - ${n} meds` : `in ${hours}h ${mins % 60}m`,
      );
    }
    return redactedWidgetLine("Medication", n ? `in ${mins}m - ${n} meds` : `in ${mins}m`);
  }

/**
 * ADDED 5 Oct 2026 (t059 follow-on) - the Redacted line for the Refills widget.
 *
 * Lives HERE rather than in refillReminderSync.js because this is the file that
 * actually pushes it: one pusher sends BOTH refillDue and nextDose, so the call
 * was in this file while the builder had been written beside the other reminder
 * logic. Same shape as updateClinicCardWidget's own note about deriving values at
 * the point of use.
 *
 * ALLOWED_AT_REDACTED permits category + count, so the line carries how many
 * medications are low and drops the medication NAME - which is the field that
 * discloses, since a named medication on a home screen states what the user takes.
 */
export function refillRedactedLine(count) {
  const n = Number(count);
  return redactedWidgetLine("Refills", Number.isFinite(n) && n > 0 ? `${n} due` : "all stocked");
}
