// cycleWidgetSync.js
//
// ADDED 4 Oct 2026 - the Cycle widget's pusher, moved out of a React module.
//
// WHY IT MOVED. updateCycleWidget lived inside
// SHOS_MenstrualHealth_Prototype.jsx, which meant the central syncAllWidgets could
// not import it - a widget inside a .jsx module cannot be reached from
// src/calculations without dragging the whole component tree in behind it. So the
// Cycle widget was pushed from exactly one place: the create handler. Edit it,
// delete it, or change a preference and the widget kept whatever it last showed.
// That is the same coupling that left Last Test showing "No tests logged" while the
// dashboard showed a test from a week earlier.
//
// The body is moved verbatim. The logic it depends on was already extracted into
// menstrualCalculations.js on 29 Sep precisely because it was untestable while it
// lived inline behind a plugin bridge in a large JSX file; this move finishes that
// job rather than starting a new one. All three defects documented at the call site
// (elapsed-millisecond cycleDay, a predicted date with no timeZone, and an
// unguarded avgLength) came from there and are unchanged.
//
// CHANGED 3 Dec 2026 (owner decision, widget design audit). The old early
// `if (cycleDay === null) return;` was removed: with no bridge call, Java never
// reached the tier check, so a Redacted line from an earlier push survived a
// switch to Full or Off and the tile kept reading "Tracking - Menstrual" while
// every other data widget was blank. A pusher with no data must still push an
// EMPTY payload - the provider decides how to render it, and Off is handled by
// sendWidgetUpdate before it crosses the bridge.
//
// The same change makes the widget honour menstrualTrackingEnabled. The toggle
// defaults to false, but demo cycle rows are seeded unconditionally; reading them
// regardless showed a demo-derived "Cycle Day 2 / Menstrual" on a default install
// with tracking off. When tracking is off - or there is no usable cycle - the
// payload is day:0 with no phase/date/flow, which renders the explicit empty
// state at Full and "Tracking - no data" at Redacted.

import { registerPlugin } from "@capacitor/core";
import { sendWidgetUpdate } from "./widgetBridgeUpdate";
import { getWidgetBridge } from "./widgetBridge";
import {
  getCycleDay,
  getCyclePhase,
  getNextPeriodDayKey,
  formatDayKeyForDisplay,
  getDaysUntilNextPeriod,
} from "./menstrualCalculations";
import { redactedWidgetLine } from "./widgetPrivacy";

// Copied from the other four sync files rather than shared. Each one has its own
// copy of this, which is not ideal - it is why the thenable-proxy bug below had to
// be fixed in six places and then had to be fixed twice more. Consolidating it is
// a real cleanup but a separate change from fixing the three device bugs, and this
// file could not exist at all without one.

export async function updateCycleWidget() {
  try {
    const bridge = await getWidgetBridge();
    if (bridge && bridge.plugin.updateCycle) {
      const { AppPreferencesRepository } = await import(
        "../repositories/appPreferencesRepository"
      );
      // Owned by the same toggle that gates the Healthcare tab. Reading it here
      // keeps a demo-seeded cycle from appearing on a default install where the
      // owner has never turned menstrual tracking on.
      const prefs = await AppPreferencesRepository.getPreferences();
      let day = 0;
      let phase = null;
      let nextPeriodText = null;
      let flow = null;
      if (prefs.menstrualTrackingEnabled) {
        const { MenstrualCycleRepository } = await import(
          "../repositories/menstrualCycleRepository"
        );
        const cycles = await MenstrualCycleRepository.getAll();
        const activeCycles = cycles
          .filter((c) => !c.isArchived)
          .sort((a, b) => new Date(b.startDate || 0) - new Date(a.startDate || 0));
        if (activeCycles.length > 0) {
          const latest = activeCycles[0];
          const avgLength = await MenstrualCycleRepository.getAverageCycleLengthDays();
          const cycleDay = getCycleDay(latest.startDate);
          if (cycleDay !== null && cycleDay !== undefined) {
            day = cycleDay;
            phase = getCyclePhase(cycleDay);
            const nextPeriodKey = getNextPeriodDayKey(latest.startDate, avgLength);
            const nextPeriod = formatDayKeyForDisplay(nextPeriodKey);
            const daysUntil = getDaysUntilNextPeriod(latest.startDate, avgLength);
            // Label the prediction as an estimate in the widget text, so the
            // user is not told a date is certain when it is a projection from
            // past cycles. "est." is short enough to fit the card.
            flow = latest.flow || "";
            nextPeriodText = nextPeriod
              ? (daysUntil === null
                  ? nextPeriod + " (est.)"
                  : daysUntil === 0
                    ? nextPeriod + " (est. today)"
                    : daysUntil > 0
                      ? nextPeriod + " (est. in " + daysUntil + "d)"
                      : nextPeriod + " (est. " + Math.abs(daysUntil) + "d ago)")
              : null;
          }
        }
      }
      // ALWAYS push, including the empty case. The old early return left the
      // last Redacted line on screen through a Full/Off tier change. Routing
      // through sendWidgetUpdate also means Off sends only {tier:"off"} and
      // never puts an empty phase into widget storage.
      await sendWidgetUpdate(bridge, "cycle", "updateCycle", {
        day,
        phase,
        nextPeriod: nextPeriodText || null,
        flow: flow || null,
        category: "Tracking",
        state: phase,
      },
        cycleRedactedLine(phase));
    }
  } catch (e) {
    console.warn("Cycle widget update skipped:", e);
  }
}


export default updateCycleWidget;

/**
 * ADDED 5 Oct 2026 (t059 follow-on) - the Redacted line for the Cycle widget.
 *
 * ALLOWED_AT_REDACTED permits category + state, so the line keeps the cycle PHASE
 * and drops the day number, the next-period date and the length of the current
 * cycle. The phase is the one coarse fact that still answers "is anything worth
 * acting on"; the rest is a window into the user's cycle.
 */
export function cycleRedactedLine(phase) {
  return redactedWidgetLine("Tracking", phase || "no data");
}
